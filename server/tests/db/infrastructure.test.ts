import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { migrateDatabase } from '../../src/db/migrate.js';
import { closePool, createPool, withClient, type DatabasePool } from '../../src/db/pool.js';
import { checkDatabaseReady } from '../../src/db/ready.js';
import { assertConnectedTestDatabase } from '../../src/db/test-safety.js';
import { closeTestPool, getTestDatabaseUrl, getTestPool } from '../helpers/test-db.js';

const PROBE_DATABASE_PATTERN = /^sweety_probe_[0-9]+_[0-9]+$/;
let probeSequence = 0;

function connectionStringForDatabase(connectionString: string, database: string): string {
  const parsed = new URL(connectionString);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

async function withReachableProbeDatabase(
  setup: (pool: DatabasePool) => Promise<void>,
  assertions: (pool: DatabasePool) => Promise<void>,
): Promise<void> {
  const testDatabaseUrl = getTestDatabaseUrl();
  probeSequence += 1;
  const probeDatabase = `sweety_probe_${process.pid}_${probeSequence}`;
  if (!PROBE_DATABASE_PATTERN.test(probeDatabase)) {
    throw new Error('Probe database name is invalid.');
  }

  const adminPool = createPool({ connectionString: testDatabaseUrl, max: 1 });
  let probePool: DatabasePool | undefined;

  try {
    await withClient(adminPool, async (client) => {
      await assertConnectedTestDatabase(client, testDatabaseUrl);
    });
    await adminPool.query(`CREATE DATABASE ${probeDatabase}`);

    const probeDatabaseUrl = connectionStringForDatabase(testDatabaseUrl, probeDatabase);
    probePool = createPool({ connectionString: probeDatabaseUrl, max: 1 });
    await withClient(probePool, async (client) => {
      await assertConnectedTestDatabase(client, probeDatabaseUrl);
    });

    await setup(probePool);
    await assertions(probePool);
  } finally {
    if (probePool) {
      await closePool(probePool);
    }
    await adminPool.query(`DROP DATABASE IF EXISTS ${probeDatabase} WITH (FORCE)`);
    await closePool(adminPool);
  }
}

async function expectSafeUnreadiness(pool: DatabasePool): Promise<void> {
  const health = await request(
    createApp({
      checkReadiness: () => checkDatabaseReady(pool),
    }),
  ).get('/api/health');
  const ready = await request(
    createApp({
      checkReadiness: () => checkDatabaseReady(pool),
    }),
  ).get('/api/ready');

  expect(health.status).toBe(200);
  expect(health.body).toEqual({ status: 'ok' });
  expect(ready.status).toBe(503);
  expect(ready.body).toEqual({
    error: {
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is not ready.',
    },
  });
  expect(JSON.stringify(ready.body)).not.toMatch(/postgres|password|schema_migrations|sql/i);
}

describe('database infrastructure', () => {
  afterAll(async () => {
    await closeTestPool();
  });

  it('opens a pooled connection to the isolated test database', async () => {
    const pool = await getTestPool();
    const result = await pool.query<{ ok: number }>('SELECT 1 AS ok');
    expect(result.rows[0]?.ok).toBe(1);
  });

  it('reports readiness when the database and required schema are available', async () => {
    const pool = await getTestPool();
    const response = await request(
      createApp({
        checkReadiness: () => checkDatabaseReady(pool),
      }),
    ).get('/api/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });

  it('does not report an uninitialized reachable database as ready', async () => {
    await withReachableProbeDatabase(
      async () => undefined,
      async (pool) => {
        await expectSafeUnreadiness(pool);
      },
    );
  });

  it('does not report an incompletely migrated reachable database as ready', async () => {
    await withReachableProbeDatabase(
      async (pool) => {
        await migrateDatabase(pool);
        await pool.query('DROP TABLE users CASCADE');
      },
      async (pool) => {
        await expectSafeUnreadiness(pool);
      },
    );
  });

  it('returns a safe 503 when the database is temporarily unavailable', async () => {
    const pool = createPool({
      connectionString: 'postgresql://sweety_test:local-test-only@127.0.0.1:1/sweety_unavailable',
      connectionTimeoutMillis: 500,
    });

    try {
      const health = await request(
        createApp({
          checkReadiness: () => checkDatabaseReady(pool, 500),
        }),
      ).get('/api/health');
      const ready = await request(
        createApp({
          checkReadiness: () => checkDatabaseReady(pool, 500),
        }),
      ).get('/api/ready');

      expect(health.status).toBe(200);
      expect(ready.status).toBe(503);
      expect(ready.body).toEqual({
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'The service is not ready.',
        },
      });
      expect(JSON.stringify(ready.body)).not.toMatch(/ECONNREFUSED|password|sweety_unavailable/i);
    } finally {
      await closePool(pool);
    }
  });

  it('closes a pool without leaving it usable', async () => {
    const pool = createPool({ connectionString: getTestDatabaseUrl(), max: 1 });
    await pool.query('SELECT 1');
    await closePool(pool);
    await expect(pool.query('SELECT 1')).rejects.toThrow();
  });
});
