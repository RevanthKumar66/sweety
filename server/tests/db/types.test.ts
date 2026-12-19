import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseCount, parseNumeric } from '../../src/db/types.js';
import { closeTestPool, getTestPool, insertUser, resetTestData } from '../helpers/test-db.js';

describe('database type handling', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('preserves bigint identifiers as strings beyond the safe integer range', async () => {
    const pool = await getTestPool();
    const result = await pool.query<{ id: string }>('SELECT $1::bigint AS id', [
      '9007199254740993',
    ]);

    expect(result.rows[0]?.id).toBe('9007199254740993');
    expect(typeof result.rows[0]?.id).toBe('string');
  });

  it('returns calendar dates as YYYY-MM-DD strings', async () => {
    const userId = await insertUser('dates@example.com');
    const pool = await getTestPool();
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4)`,
      [userId, '2026-03-01', 'morning_fasting', 110],
    );

    const result = await pool.query<{ reading_date: string }>(
      'SELECT reading_date FROM glucose_readings WHERE user_id = $1',
      [userId],
    );

    expect(result.rows[0]?.reading_date).toBe('2026-03-01');
    expect(typeof result.rows[0]?.reading_date).toBe('string');
  });

  it('returns timestamp metadata as strings and converts report numerics explicitly', async () => {
    const userId = await insertUser('stamps@example.com');
    const pool = await getTestPool();
    const result = await pool.query<{ created_at: string }>(
      'SELECT created_at FROM users WHERE id = $1',
      [userId],
    );

    expect(typeof result.rows[0]?.created_at).toBe('string');
    expect(parseCount('4')).toBe(4);
    expect(parseNumeric('126.0')).toBe('126.0');
  });
});
