import bcrypt from 'bcrypt';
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

describe('registration', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('registers a patient, stores a bcrypt hash, and does not create a session', async () => {
    const { agent, pool } = await createAuthTestContext();
    const csrfToken = await bootstrapAnonymousCsrf(agent);

    const response = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: '  Asha  ',
      email: ' Asha@Example.com ',
      password: 'correct horse',
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: { id: expect.any(String), name: 'Asha', email: 'asha@example.com' },
    });
    expect(response.body.user.id).toMatch(/^[0-9]+$/);
    expect(JSON.stringify(response.body)).not.toMatch(/password|hash|correct horse/i);
    expect(setCookieHeaders(response).join(';')).not.toMatch(/sweety\.sid=/);

    const stored = await pool.query<{ password_hash: string; email: string }>(
      'SELECT password_hash, email FROM users WHERE email = $1',
      ['asha@example.com'],
    );
    expect(stored.rows[0]?.email).toBe('asha@example.com');
    expect(stored.rows[0]?.password_hash).not.toBe('correct horse');
    expect(stored.rows[0]?.password_hash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare('correct horse', stored.rows[0]?.password_hash ?? '')).toBe(true);

    const sessions = await pool.query('SELECT id FROM sessions');
    expect(sessions.rowCount).toBe(0);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('rejects missing and invalid registration fields', async () => {
    const { agent, pool } = await createAuthTestContext();
    const csrfToken = await bootstrapAnonymousCsrf(agent);

    const missingName = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const missingEmail = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      password: 'correct horse',
    });
    const missingPassword = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
    });
    const invalidEmail = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'not-an-email',
      password: 'correct horse',
    });
    const longName = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'A'.repeat(101),
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const shortPassword = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'short',
    });

    expect(missingName.status).toBe(400);
    expect(missingEmail.status).toBe(400);
    expect(missingPassword.status).toBe(400);
    expect(invalidEmail.body.error.fields.email).toBe('Enter a valid email address.');
    expect(longName.body.error.fields.name).toBe('Name must be between 1 and 100 characters.');
    expect(shortPassword.body.error.fields.password).toBe(
      'Password must be at least 8 characters.',
    );
    expect((await pool.query('SELECT id FROM users')).rowCount).toBe(0);
  });

  it('accepts password boundaries and rejects passwords over 72 UTF-8 bytes', async () => {
    const { agent } = await createAuthTestContext();
    const csrfToken = await bootstrapAnonymousCsrf(agent);
    const seventyTwoBytes = 'a'.repeat(72);
    const oversizedUtf8 = `${'é'.repeat(36)}aa`;

    const minPassword = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'min@example.com',
      password: '12345678',
    });
    const maxPassword = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'max@example.com',
      password: seventyTwoBytes,
    });
    const tooLong = await withCsrf(agent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'long@example.com',
      password: oversizedUtf8,
    });

    expect(Buffer.byteLength(oversizedUtf8, 'utf8')).toBeGreaterThan(72);
    expect(minPassword.status).toBe(201);
    expect(maxPassword.status).toBe(201);
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.fields.password).toBe('Password must be at most 72 UTF-8 bytes.');
  });

  it('rejects a duplicate normalized email, including concurrent attempts', async () => {
    const { app, pool } = await createAuthTestContext();
    const firstAgent = request.agent(app);
    const csrfToken = await bootstrapAnonymousCsrf(firstAgent);
    const created = await withCsrf(firstAgent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    expect(created.status).toBe(201);

    const duplicate = await withCsrf(firstAgent, 'post', '/api/auth/register', csrfToken).send({
      name: 'Asha Two',
      email: ' ASHA@example.com ',
      password: 'correct horse',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');

    const secondAgent = request.agent(app);
    const thirdAgent = request.agent(app);
    const secondToken = await bootstrapAnonymousCsrf(secondAgent);
    const thirdToken = await bootstrapAnonymousCsrf(thirdAgent);
    const [left, right] = await Promise.all([
      withCsrf(secondAgent, 'post', '/api/auth/register', secondToken).send({
        name: 'Race One',
        email: 'race@example.com',
        password: 'correct horse',
      }),
      withCsrf(thirdAgent, 'post', '/api/auth/register', thirdToken).send({
        name: 'Race Two',
        email: 'race@example.com',
        password: 'correct horse',
      }),
    ]);

    const statuses = [left.status, right.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(
      (await pool.query('SELECT id FROM users WHERE email = $1', ['race@example.com'])).rowCount,
    ).toBe(1);
  });

  it('rejects registration without a trusted origin or CSRF token', async () => {
    const { agent } = await createAuthTestContext();
    await bootstrapAnonymousCsrf(agent);

    const missing = await agent
      .post('/api/auth/register')
      .set('Origin', TEST_ORIGIN)
      .send({ name: 'Asha', email: 'asha@example.com', password: 'correct horse' });
    const crossOrigin = await agent
      .post('/api/auth/register')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', 'v1.1.abc')
      .send({ name: 'Asha', email: 'asha@example.com', password: 'correct horse' });

    expect(missing.status).toBe(403);
    expect(crossOrigin.status).toBe(403);
    expect(missing.body.error.code).toBe('CSRF_FAILED');
  });
});
