import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAuthRuntime } from '../../src/auth/runtime.js';
import { AttemptLimiter } from '../../src/auth/rate-limit.js';
import { loadConfig } from '../../src/config/env.js';
import { closePool, createPool } from '../../src/db/pool.js';
import {
  bootstrapAnonymousCsrf,
  createAuthTestContext,
  setCookieHeaders,
  withCsrf,
} from '../helpers/auth-app.js';
import { closeTestPool, getTestPool, resetTestData } from '../helpers/test-db.js';

describe('throttling and reliability', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('rate-limits repeated failed logins and later allows attempts after the window', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { agent } = await createAuthTestContext({
      now: () => current.value,
      maxFailedLogins: 2,
      maxFailedLoginIps: 2,
      windowMs: 60_000,
    });
    const csrf = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const fail = () =>
      withCsrf(agent, 'post', '/api/auth/login', csrf).send({
        email: 'asha@example.com',
        password: 'wrong password',
      });

    expect((await fail()).status).toBe(401);
    expect((await fail()).status).toBe(401);
    const limited = await fail();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(limited.headers['retry-after']).toBeDefined();

    current.value = new Date('2026-03-20T10:02:00.000Z');
    const recovered = await fail();
    expect(recovered.status).toBe(401);
  });

  it('isolates login limits by account and keeps limiter storage bounded', async () => {
    const limiter = new AttemptLimiter(2, 60_000, 2, () => Date.now());
    limiter.consume('a');
    limiter.consume('b');
    limiter.consume('c');
    expect(limiter.size()).toBeLessThanOrEqual(2);

    const { agent } = await createAuthTestContext({ maxFailedLogins: 1, maxFailedLoginIps: 10 });
    const csrf = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Mira',
      email: 'mira@example.com',
      password: 'correct horse',
    });

    await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });
    const ashaLimited = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });
    const miraAllowed = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'mira@example.com',
      password: 'wrong password',
    });

    expect(ashaLimited.status).toBe(429);
    expect(miraAllowed.status).toBe(401);
  });

  it('does not let concurrent invalid logins bypass the attempt limit', async () => {
    const { app } = await createAuthTestContext({
      maxFailedLogins: 2,
      maxFailedLoginIps: 2,
    });
    const setup = request.agent(app);
    const csrf = await bootstrapAnonymousCsrf(setup);
    await withCsrf(setup, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const attempts = await Promise.all(
      Array.from({ length: 6 }, () => {
        const agent = request.agent(app);
        return bootstrapAnonymousCsrf(agent).then((token) =>
          withCsrf(agent, 'post', '/api/auth/login', token).send({
            email: 'asha@example.com',
            password: 'wrong password',
          }),
        );
      }),
    );

    const statuses = attempts.map((response) => response.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(2);
    expect(statuses.filter((status) => status === 429)).toHaveLength(4);
  });

  it('does not clear an unrelated source limit after a successful login', async () => {
    const { agent } = await createAuthTestContext({
      maxFailedLogins: 5,
      maxFailedLoginIps: 2,
    });
    const csrf = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Mira',
      email: 'mira@example.com',
      password: 'correct horse',
    });

    await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });
    await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });

    const miraBlocked = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'mira@example.com',
      password: 'correct horse',
    });
    expect(miraBlocked.status).toBe(429);
  });

  it('does not count a successful login as a failed source attempt', async () => {
    const { agent } = await createAuthTestContext({
      maxFailedLogins: 5,
      maxFailedLoginIps: 1,
    });
    const csrf = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const login = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(login.status).toBe(200);

    const logout = await withCsrf(agent, 'post', '/api/auth/logout', login.body.csrfToken).send();
    expect(logout.status).toBe(204);

    const recoveredCsrf = await bootstrapAnonymousCsrf(agent);
    const failed = await withCsrf(agent, 'post', '/api/auth/login', recoveredCsrf).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });
    expect(failed.status).toBe(401);
  });

  it('returns 503 when the database is unavailable during login or session lookup', async () => {
    const pool = createPool({
      connectionString: 'postgresql://sweety_test:local-test-only@127.0.0.1:1/sweety_unavailable',
      connectionTimeoutMillis: 300,
    });
    const config = loadConfig();
    const app = createApp({
      auth: createAuthRuntime({ pool, config }),
    });
    const agent = request.agent(app);

    try {
      const csrf = await bootstrapAnonymousCsrf(agent);
      const login = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
        email: 'asha@example.com',
        password: 'correct horse',
      });
      const me = await agent
        .get('/api/auth/me')
        .set('Cookie', 'sweety.sid=abcdefghijklmnopqrstuv.abcdefghijklmnopqrstuvwxyz123456');

      expect(login.status).toBe(503);
      expect(login.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(login.body)).not.toMatch(/ECONNREFUSED|password|sweety_unavailable/i);
      expect(me.status).toBe(503);
    } finally {
      await closePool(pool);
    }
  });

  it('does not set a session cookie when session persistence fails', async () => {
    const { agent, pool } = await createAuthTestContext();
    const csrf = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const originalPool = pool.query.bind(pool);
    const poolSpy = vi.spyOn(pool, 'query').mockImplementation(((
      sql: unknown,
      params?: unknown,
    ) => {
      if (typeof sql === 'string' && sql.includes('INSERT INTO sessions')) {
        return Promise.reject(new Error('simulated session insert failure'));
      }
      return originalPool(sql as never, params as never);
    }) as typeof pool.query);
    const originalClient = pg.Client.prototype.query;
    const clientSpy = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
      this: pg.Client,
      ...args: unknown[]
    ) {
      if (typeof args[0] === 'string' && args[0].includes('INSERT INTO sessions')) {
        return Promise.reject(new Error('simulated session insert failure'));
      }
      return (originalClient as (...values: unknown[]) => unknown).apply(this, args);
    } as typeof pg.Client.prototype.query);
    const spy = {
      mockRestore() {
        poolSpy.mockRestore();
        clientSpy.mockRestore();
      },
    };

    try {
      const login = await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
        email: 'asha@example.com',
        password: 'correct horse',
      });
      expect(login.status).toBe(500);
      expect(setCookieHeaders(login).join(';')).not.toMatch(/sweety\.sid=[A-Za-z0-9]/);
      expect(
        (await getTestPool().then((testPool) => testPool.query('SELECT id FROM sessions')))
          .rowCount,
      ).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('uses production cookie names and the Secure flag only when configured', async () => {
    const { sessionCookieName, preauthCookieName } = await import('../../src/auth/cookies.js');
    const development = loadConfig({ NODE_ENV: 'development' });
    const production = loadConfig({
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://sweety.example',
      SESSION_COOKIE_SECURE: 'true',
      CSRF_SECRET: 'production-csrf-secret-value-32chars',
      BCRYPT_COST: '12',
    });

    expect(sessionCookieName(development)).toBe('sweety.sid');
    expect(preauthCookieName(development)).toBe('sweety.csrf');
    expect(development.sessionCookieSecure).toBe(false);
    expect(sessionCookieName(production)).toBe('__Host-sweety.sid');
    expect(production.sessionCookieSecure).toBe(true);
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://sweety.example',
        SESSION_COOKIE_SECURE: 'false',
        CSRF_SECRET: 'production-csrf-secret-value-32chars',
      }),
    ).toThrow('SESSION_COOKIE_SECURE must be true in production.');
  });
});
