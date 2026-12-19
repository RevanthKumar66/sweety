import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/auth/crypto.js';
import {
  bootstrapAnonymousCsrf,
  createAuthTestContext,
  setCookieHeaders,
  withCsrf,
} from '../helpers/auth-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

async function registerPatient(
  agent: ReturnType<typeof request.agent>,
  email = 'asha@example.com',
): Promise<void> {
  const csrfToken = await bootstrapAnonymousCsrf(agent);
  const response = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
    name: 'Asha',
    email,
    password: 'correct horse',
  });
  expect(response.status).toBe(201);
}

describe('login and sessions', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('logs in with normalized email, sets a protected cookie, and stores only a verifier hash', async () => {
    const { agent, pool } = await createAuthTestContext();
    await registerPatient(agent);
    const csrfToken = await bootstrapAnonymousCsrf(agent);

    const response = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: ' ASHA@example.com ',
      password: 'correct horse',
    });

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: expect.any(String),
      name: 'Asha',
      email: 'asha@example.com',
    });
    expect(response.body.csrfToken).toEqual(expect.any(String));
    expect(JSON.stringify(response.body)).not.toMatch(/password|hash|verifier|correct horse/i);
    expect(response.headers['cache-control']).toBe('no-store');

    const setCookie = setCookieHeaders(response).find((value) => value.startsWith('sweety.sid='));
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\//);
    expect(setCookie).not.toMatch(/Secure/i);

    const cookieValue = setCookie?.split(';')[0]?.slice('sweety.sid='.length) ?? '';
    const [sessionId, verifier] = cookieValue.split('.');
    const stored = await pool.query<{ id: string; verifier_hash: string }>(
      'SELECT id, verifier_hash FROM sessions',
    );
    expect(stored.rowCount).toBe(1);
    expect(stored.rows[0]?.id).toBe(sessionId);
    expect(stored.rows[0]?.verifier_hash).toBe(sha256Hex(verifier ?? ''));
    expect(stored.rows[0]?.verifier_hash).not.toBe(verifier);
    expect(JSON.stringify(stored.rows)).not.toContain(cookieValue);
  });

  it('returns the same invalid-credentials response for unknown email and wrong password', async () => {
    const { agent, pool } = await createAuthTestContext();
    await registerPatient(agent);
    const csrfToken = await bootstrapAnonymousCsrf(agent);

    const unknown = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'missing@example.com',
      password: 'correct horse',
    });
    const wrong = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'wrong password',
    });

    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
    expect(unknown.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    });
    expect((await pool.query('SELECT id FROM sessions')).rowCount).toBe(0);
  });

  it('restores a valid session and rejects missing, malformed, forged, and expired cookies', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { agent, pool, app } = await createAuthTestContext({
      now: () => current.value,
    });
    await registerPatient(agent);
    const csrfToken = await bootstrapAnonymousCsrf(agent);
    const login = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(login.status).toBe(200);

    const restored = await agent.get('/api/auth/me');
    expect(restored.status).toBe(200);
    expect(restored.body.user.email).toBe('asha@example.com');
    expect(restored.body.csrfToken).toBe(login.body.csrfToken);
    expect(JSON.stringify(restored.body)).not.toMatch(/password|hash|verifier/i);
    expect(restored.headers['cache-control']).toBe('no-store');

    const missing = await request(app).get('/api/auth/me');
    const malformed = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'sweety.sid=not-a-session');
    const forged = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'sweety.sid=abcdefghijklmnopqrstuv.abcdefghijklmnopqrstuvwxyz123456');

    expect(missing.status).toBe(401);
    expect(malformed.status).toBe(401);
    expect(forged.status).toBe(401);

    await pool.query(`UPDATE sessions SET expires_at = $1`, ['2026-03-20T09:00:00.000Z']);
    const expired = await agent.get('/api/auth/me');
    expect(expired.status).toBe(401);
    expect(expired.body.error.message).toBe('Your session has expired. Sign in again.');
    expect((await pool.query('SELECT id FROM sessions')).rowCount).toBe(0);
  });

  it('creates a fresh session at login and does not reuse a presented session', async () => {
    const { agent, pool, app } = await createAuthTestContext();
    await registerPatient(agent);
    let csrfToken = await bootstrapAnonymousCsrf(agent);
    const first = await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const firstCookie = setCookieHeaders(first).find((value) => value.startsWith('sweety.sid='));
    const firstId = (await pool.query<{ id: string }>('SELECT id FROM sessions')).rows[0]?.id;

    const secondAgent = request.agent(app);
    csrfToken = await bootstrapAnonymousCsrf(secondAgent);
    const second = await withCsrf(secondAgent, 'post', '/api/auth/login', csrfToken)
      .set('Cookie', firstCookie?.split(';')[0] ?? '')
      .send({
        email: 'asha@example.com',
        password: 'correct horse',
      });
    const secondCookie = setCookieHeaders(second).find((value) => value.startsWith('sweety.sid='));
    const remaining = await pool.query<{ id: string }>('SELECT id FROM sessions');

    expect(second.status).toBe(200);
    expect(secondCookie).not.toBe(firstCookie);
    expect(remaining.rowCount).toBe(1);
    expect(remaining.rows[0]?.id).not.toBe(firstId);

    const reused = await request(app)
      .get('/api/auth/me')
      .set('Cookie', firstCookie?.split(';')[0] ?? '');
    expect(reused.status).toBe(401);
  });

  it('cleans up only expired sessions and ignores a client-supplied user id', async () => {
    const { agent, pool, app } = await createAuthTestContext();
    await registerPatient(agent, 'asha@example.com');
    await registerPatient(request.agent(app), 'other@example.com');

    const csrfToken = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/login', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const other = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
      'other@example.com',
    ]);
    await pool.query(
      `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
       VALUES ($1, $2, $3, $4, now() - interval '1 hour')`,
      ['expiredsessionid01', other.rows[0]?.id, 'a'.repeat(64), 'csrf-expired'],
    );

    const me = await agent.get('/api/auth/me').query({ userId: other.rows[0]?.id });
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('asha@example.com');

    const loginAgent = request.agent(app);
    const loginCsrf = await bootstrapAnonymousCsrf(loginAgent);
    await withCsrf(loginAgent, 'post', '/api/auth/login', loginCsrf).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });

    const remaining = await pool.query<{ id: string }>('SELECT id FROM sessions');
    expect(remaining.rows.map((row) => row.id)).not.toContain('expiredsessionid01');
    expect(remaining.rowCount).toBeGreaterThanOrEqual(1);
  });
});
