import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  bootstrapAnonymousCsrf,
  createAuthTestContext,
  setCookieHeaders,
  TEST_ORIGIN,
  withCsrf,
} from '../helpers/auth-app.js';
import { closeTestPool, getTestPool, resetTestData } from '../helpers/test-db.js';

const CURRENT = 'correct horse';
const NEXT = 'new battery staple';

async function registerAndLogin(
  agent: ReturnType<typeof request.agent>,
  email = 'asha@example.com',
) {
  const anonymous = await bootstrapAnonymousCsrf(agent);
  await withCsrf(agent, 'post', '/api/auth/register', anonymous).send({
    name: 'Asha',
    email,
    password: CURRENT,
  });
  const login = await withCsrf(agent, 'post', '/api/auth/login', anonymous).send({
    email,
    password: CURRENT,
  });
  expect(login.status).toBe(200);
  return login.body.csrfToken as string;
}

async function loginWith(app: Parameters<typeof request>[0], email: string, password: string) {
  const agent = request.agent(app);
  const csrf = await bootstrapAnonymousCsrf(agent);
  return withCsrf(agent, 'post', '/api/auth/login', csrf).send({ email, password });
}

describe('password change', { timeout: 30_000 }, () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('changes the password, revokes every session, and clears the cookie', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);
    const second = request.agent(context.app);
    const secondCsrfAnonymous = await bootstrapAnonymousCsrf(second);
    const secondLogin = await withCsrf(second, 'post', '/api/auth/login', secondCsrfAnonymous).send(
      {
        email: 'asha@example.com',
        password: CURRENT,
      },
    );
    expect(secondLogin.status).toBe(200);

    const other = request.agent(context.app);
    await registerAndLogin(other, 'mira@example.com');

    const changed = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: CURRENT,
      newPassword: NEXT,
    });
    expect(changed.status).toBe(204);
    expect(setCookieHeaders(changed).join(';')).toMatch(/sweety\.sid=;/);

    expect((await context.agent.get('/api/auth/me')).status).toBe(401);
    expect((await second.get('/api/auth/me')).status).toBe(401);
    expect((await other.get('/api/auth/me')).status).toBe(200);

    const pool = await getTestPool();
    const sessions = await pool.query<{ email: string }>(
      `SELECT u.email FROM sessions s JOIN users u ON u.id = s.user_id`,
    );
    expect(sessions.rows.map((row) => row.email)).toEqual(['mira@example.com']);

    expect((await loginWith(context.app, 'asha@example.com', CURRENT)).status).toBe(401);
    expect((await loginWith(context.app, 'asha@example.com', NEXT)).status).toBe(200);

    const stored = await pool.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      ['asha@example.com'],
    );
    expect(stored.rows[0]?.password_hash).toMatch(/^\$2[aby]\$/);
    expect(stored.rows[0]?.password_hash).not.toContain(NEXT);
  });

  it('rejects an incorrect current password and keeps the session', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);

    const response = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: 'wrong password',
      newPassword: NEXT,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
    expect(response.body.error.fields.currentPassword).toBe('Current password is incorrect.');
    expect((await context.agent.get('/api/auth/me')).status).toBe(200);
    expect((await loginWith(context.app, 'asha@example.com', CURRENT)).status).toBe(200);
  });

  it('applies the existing password rules to the new password', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);

    const missing = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: '',
      newPassword: '',
    });
    expect(missing.status).toBe(400);
    expect(missing.body.error.fields.currentPassword).toBe('Current password is required.');
    expect(missing.body.error.fields.newPassword).toBe('New password is required.');

    const short = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: CURRENT,
      newPassword: 'short',
    });
    expect(short.status).toBe(400);
    expect(short.body.error.fields.newPassword).toBe('Password must be at least 8 characters.');

    const long = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: CURRENT,
      newPassword: 'a'.repeat(73),
    });
    expect(long.status).toBe(400);
    expect(long.body.error.fields.newPassword).toBe('Password must be at most 72 UTF-8 bytes.');
  });

  it('requires authentication, the session CSRF token, and a trusted origin', async () => {
    const context = await createAuthTestContext();
    const anonymous = request.agent(context.app);
    const anonymousCsrf = await bootstrapAnonymousCsrf(anonymous);
    const unauthenticated = await withCsrf(
      anonymous,
      'post',
      '/api/auth/password',
      anonymousCsrf,
    ).send({ currentPassword: CURRENT, newPassword: NEXT });
    expect(unauthenticated.status).toBe(401);

    const csrf = await registerAndLogin(context.agent);
    const missingToken = await context.agent
      .post('/api/auth/password')
      .set('Origin', TEST_ORIGIN)
      .send({ currentPassword: CURRENT, newPassword: NEXT });
    expect(missingToken.status).toBe(403);

    const foreignOrigin = await context.agent
      .post('/api/auth/password')
      .set('Origin', 'https://attacker.example')
      .set('X-CSRF-Token', csrf)
      .send({ currentPassword: CURRENT, newPassword: NEXT });
    expect(foreignOrigin.status).toBe(403);

    expect((await loginWith(context.app, 'asha@example.com', CURRENT)).status).toBe(200);
  });

  it('limits repeated incorrect current-password attempts', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
        currentPassword: 'wrong password',
        newPassword: NEXT,
      });
      expect(response.status).toBe(400);
    }

    const limited = await withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
      currentPassword: CURRENT,
      newPassword: NEXT,
    });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect((await loginWith(context.app, 'asha@example.com', CURRENT)).status).toBe(200);
  });

  it('allows only one of two concurrent changes that use the same current password', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);

    const [first, second] = await Promise.all([
      withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
        currentPassword: CURRENT,
        newPassword: 'first replacement',
      }),
      withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
        currentPassword: CURRENT,
        newPassword: 'second replacement',
      }),
    ]);

    expect([first.status, second.status].sort()).toEqual([204, 401]);
    const firstLogin = await loginWith(context.app, 'asha@example.com', 'first replacement');
    const secondLogin = await loginWith(context.app, 'asha@example.com', 'second replacement');
    expect([firstLogin.status, secondLogin.status].sort()).toEqual([200, 401]);
  });

  it('does not leave a session created by the old password when login races a change', async () => {
    const context = await createAuthTestContext();
    const csrf = await registerAndLogin(context.agent);
    const loginAgent = request.agent(context.app);
    const loginCsrf = await bootstrapAnonymousCsrf(loginAgent);

    const [change, login] = await Promise.all([
      withCsrf(context.agent, 'post', '/api/auth/password', csrf).send({
        currentPassword: CURRENT,
        newPassword: NEXT,
      }),
      withCsrf(loginAgent, 'post', '/api/auth/login', loginCsrf).send({
        email: 'asha@example.com',
        password: CURRENT,
      }),
    ]);

    expect(change.status).toBe(204);
    if (login.status === 200) {
      expect((await loginAgent.get('/api/auth/me')).status).toBe(401);
    } else {
      expect(login.status).toBe(401);
    }

    const pool = await getTestPool();
    const sessions = await pool.query(
      `SELECT s.id FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = $1`,
      ['asha@example.com'],
    );
    expect(sessions.rowCount).toBe(0);
    expect((await loginWith(context.app, 'asha@example.com', CURRENT)).status).toBe(401);
  });
});
