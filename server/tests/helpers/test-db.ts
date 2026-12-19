import { loadConfig } from '../../src/config/env.js';
import { migrateDatabase } from '../../src/db/migrate.js';
import { closePool, createPool, withClient, type DatabasePool } from '../../src/db/pool.js';
import { assertConnectedTestDatabase, assertTestDatabaseConfig } from '../../src/db/test-safety.js';

let pool: DatabasePool | undefined;

export function getTestDatabaseUrl(): string {
  const config = loadConfig();
  return assertTestDatabaseConfig({
    nodeEnv: process.env.NODE_ENV,
    testExecution: process.env.SWEETY_TEST_EXECUTION,
    testDatabaseUrl: config.testDatabaseUrl,
    developmentDatabaseUrl: config.databaseUrl,
  });
}

export async function getTestPool(): Promise<DatabasePool> {
  if (pool) {
    return pool;
  }

  const testDatabaseUrl = getTestDatabaseUrl();
  pool = createPool({ connectionString: testDatabaseUrl, max: 4 });

  await withClient(pool, async (client) => {
    await assertConnectedTestDatabase(client, testDatabaseUrl);
  });

  await migrateDatabase(pool);
  return pool;
}

export async function resetTestData(): Promise<void> {
  const testPool = await getTestPool();
  const testDatabaseUrl = getTestDatabaseUrl();

  await withClient(testPool, async (client) => {
    await assertConnectedTestDatabase(client, testDatabaseUrl);
    await client.query('DELETE FROM sessions');
    await client.query('DELETE FROM glucose_readings');
    await client.query('DELETE FROM users');
  });
}

export async function closeTestPool(): Promise<void> {
  if (!pool) {
    return;
  }

  try {
    await resetTestData();
  } finally {
    await closePool(pool);
    pool = undefined;
  }
}

export async function insertUser(email: string, name = 'Test Patient'): Promise<string> {
  const testPool = await getTestPool();
  const result = await testPool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [name, email, 'test-fixture-hash'],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error('User fixture insert did not return an id.');
  }
  return id;
}

export function pgErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}
