import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  bootstrapAnonymousCsrf,
  createAuthTestContext,
  TEST_ORIGIN,
  setCookieHeaders,
  withCsrf,
} from '../helpers/auth-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('csrf and logout', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('bootstraps anonymous CSRF without caching the token publicly', async () => {
    const { agent } = await createAuthTestContext();
    const response = await agent.get('/api/auth/csrf');

    expect(response.status).toBe(200);
    expect(response.body.csrfToken).toMatch(/^v1\./);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(setCookieHeaders(response).join(';')).toMatch(/sweety\.csrf=/);
    expect(setCookieHeaders(response).join(';')).toMatch(/HttpOnly/i);
  });

  it('rejects a token from another browser context and rotates CSRF after login', async () => {
    const { app, agent } = await createAuthTestContext();
    const csrfToken = await bootstrapAnonymousCsrf(agent);
    const other = request.agent(app);
    await bootstrapAnonymousCsrf(other);

    const stolen = await withCsrf(other, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(stolen.status).toBe(403);

    const registered = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(registered.status).toBe(201);

    const login = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(login.status).toBe(200);
    expect(login.body.csrfToken).not.toBe(csrfToken);

    const anonymousOnLogout = await agent
      .post('/api/auth/logout')
      .set('Origin', TEST_ORIGIN)
      .set('X-CSRF-Token', csrfToken);
    expect(anonymousOnLogout.status).toBe(403);

    const anonymous = request.agent(app);
    await bootstrapAnonymousCsrf(anonymous);
    const loginWithSessionToken = await withCsrf(
      anonymous,
      'post',
      '/api/auth/login',
      login.body.csrfToken,
    ).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(loginWithSessionToken.status).toBe(403);

    const untrusted = await agent
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', csrfToken)
      .send({
        email: 'asha@example.com',
        password: 'correct horse',
      });
    expect(untrusted.status).toBe(403);

    const authenticatedBootstrap = await agent.get('/api/auth/csrf');
    expect(authenticatedBootstrap.body.csrfToken).toBe(login.body.csrfToken);
  });

  it('logs out, revokes the server session, and leaves unrelated sessions intact', async () => {
    const { app, pool } = await createAuthTestContext();
    const first = request.agent(app);
    const second = request.agent(app);

    for (const [agent, email] of [
      [first, 'asha@example.com'],
      [second, 'mira@example.com'],
    ] as const) {
      const csrf = await bootstrapAnonymousCsrf(agent);
      await withCsrf(agent, 'post', '/api/auth/register', csrf).send({
        name: 'Patient',
        email,
        password: 'correct horse',
      });
      await withCsrf(agent, 'post', '/api/auth/login', csrf).send({
        email,
        password: 'correct horse',
      });
    }

    const firstMe = await first.get('/api/auth/me');
    const firstCookie = (await first.get('/api/auth/me')).headers['set-cookie'];
    void firstCookie;
    const logout = await first
      .post('/api/auth/logout')
      .set('Origin', TEST_ORIGIN)
      .set('X-CSRF-Token', firstMe.body.csrfToken);

    expect(logout.status).toBe(204);
    expect(logout.headers['cache-control']).toBe('no-store');
    expect(setCookieHeaders(logout).join(';')).toMatch(/sweety\.sid=;/);

    const reused = await first.get('/api/auth/me');
    const repeated = await first
      .post('/api/auth/logout')
      .set('Origin', TEST_ORIGIN)
      .set('X-CSRF-Token', firstMe.body.csrfToken);
    const otherStillValid = await second.get('/api/auth/me');

    expect(reused.status).toBe(401);
    expect(repeated.status).toBe(401);
    expect(otherStillValid.status).toBe(200);
    expect((await pool.query('SELECT id FROM sessions')).rowCount).toBe(1);
  });

  it('rejects expired, tampered, and cross-context CSRF tokens', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { agent } = await createAuthTestContext({ now: () => current.value });
    const csrfToken = await bootstrapAnonymousCsrf(agent);
    const tampered = `${csrfToken.slice(0, -1)}${csrfToken.endsWith('a') ? 'b' : 'a'}`;

    const tamperedResponse = await withCsrf(agent, 'post', '/api/auth/register', tampered).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(tamperedResponse.status).toBe(403);

    current.value = new Date('2026-03-20T12:01:00.000Z');
    const expiredResponse = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(expiredResponse.status).toBe(403);
  });

  it('recovers an expired session through a fresh anonymous CSRF bootstrap', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { agent, pool } = await createAuthTestContext({ now: () => current.value });
    const csrfToken = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const login = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(login.status).toBe(200);

    await pool.query(`UPDATE sessions SET expires_at = $1`, ['2026-03-20T09:00:00.000Z']);
    const expiredMe = await agent.get('/api/auth/me');
    expect(expiredMe.status).toBe(401);
    expect(expiredMe.headers['cache-control']).toBe('no-store');

    const recovered = await agent.get('/api/auth/csrf');
    expect(recovered.status).toBe(200);
    expect(recovered.body.csrfToken).toMatch(/^v1\./);
    expect(recovered.body.csrfToken).not.toBe(login.body.csrfToken);
    expect(recovered.headers['cache-control']).toBe('no-store');

    const relogin = await withCsrf(agent, 'post', '/api/auth/login', recovered.body.csrfToken).send(
      {
        email: 'asha@example.com',
        password: 'correct horse',
      },
    );
    expect(relogin.status).toBe(200);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(Object.keys(me.body).sort()).toEqual(['csrfToken', 'user']);
    expect(Object.keys(me.body.user).sort()).toEqual(['email', 'id', 'name']);
    expect(me.headers['cache-control']).toBe('no-store');
  });
});
