import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeTestPool,
  getTestPool,
  insertUser,
  pgErrorCode,
  resetTestData,
} from '../helpers/test-db.js';

describe('session persistence', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('stores a valid session fixture and its expiration metadata', async () => {
    const userId = await insertUser('session@example.com');
    const pool = await getTestPool();
    await pool.query(
      `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      ['session-1', userId, 'verifier-hash-1', 'csrf-1', '2026-12-26T00:00:00.000Z'],
    );

    const result = await pool.query<{
      id: string;
      expires_at: string;
      created_at: string;
    }>('SELECT id, expires_at, created_at FROM sessions WHERE id = $1', ['session-1']);

    expect(result.rows[0]?.id).toBe('session-1');
    expect(result.rows[0]?.expires_at).toMatch(/2026-12-26/);
    expect(result.rows[0]?.created_at).toBeTruthy();
  });

  it('enforces required fields, verifier uniqueness, and user references', async () => {
    const userId = await insertUser('session@example.com');
    const pool = await getTestPool();

    await pool.query(
      `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '7 days')`,
      ['session-1', userId, 'verifier-hash-1', 'csrf-1'],
    );

    await expect(
      pool.query(
        `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '7 days')`,
        ['session-2', userId, null, 'csrf-2'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23502');

    await expect(
      pool.query(
        `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '7 days')`,
        ['session-3', userId, 'verifier-hash-1', 'csrf-3'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23505');

    await expect(
      pool.query(
        `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '7 days')`,
        ['session-4', '999999', 'verifier-hash-4', 'csrf-4'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23503');
  });

  it('cascades session and reading deletion when a user row is removed', async () => {
    const userId = await insertUser('cascade@example.com');
    const pool = await getTestPool();
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4)`,
      [userId, '2026-03-01', 'morning_fasting', 110],
    );
    await pool.query(
      `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '7 days')`,
      ['session-cascade', userId, 'verifier-cascade', 'csrf-cascade'],
    );

    await pool.query('DELETE FROM users WHERE id = $1', [userId]);

    const readings = await pool.query('SELECT id FROM glucose_readings WHERE user_id = $1', [
      userId,
    ]);
    const sessions = await pool.query('SELECT id FROM sessions WHERE user_id = $1', [userId]);
    expect(readings.rowCount).toBe(0);
    expect(sessions.rowCount).toBe(0);
  });
});
