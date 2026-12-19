import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAuthRuntime } from '../../src/auth/runtime.js';
import { loadConfig } from '../../src/config/env.js';
import { closePool, createPool } from '../../src/db/pool.js';
import { bootstrapAnonymousCsrf, setCookieHeaders, withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('report reliability', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('returns 503 without leaking details when the database is unavailable', async () => {
    const live = await createReadingsContext();
    const agent = request.agent(live.app);
    const anonymous = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', anonymous).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const login = await withCsrf(agent, 'post', '/api/auth/login', anonymous).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const sessionCookie = setCookieHeaders(login)
      .find((value) => value.startsWith('sweety.sid='))
      ?.split(';')[0];
    expect(sessionCookie).toBeDefined();

    const unavailablePool = createPool({
      connectionString: 'postgresql://sweety_test:local-test-only@127.0.0.1:1/sweety_unavailable',
      connectionTimeoutMillis: 300,
    });
    const unavailableApp = createApp({
      auth: createAuthRuntime({ pool: unavailablePool, config: loadConfig() }),
    });

    try {
      const response = await request(unavailableApp)
        .get('/api/reports/daily?date=2026-03-20')
        .set('Cookie', sessionCookie ?? '');
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(response.body)).not.toMatch(/ECONNREFUSED|glucose_readings|sql/i);
    } finally {
      await closePool(unavailablePool);
    }
  });
});
