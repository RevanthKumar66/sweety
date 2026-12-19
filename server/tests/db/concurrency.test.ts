import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPool, closePool } from '../../src/db/pool.js';
import {
  closeTestPool,
  getTestDatabaseUrl,
  getTestPool,
  insertUser,
  pgErrorCode,
  resetTestData,
} from '../helpers/test-db.js';

describe('reading concurrency', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('allows only one concurrent insert for the same user, date, and slot', async () => {
    const userId = await insertUser('race@example.com');
    const url = getTestDatabaseUrl();
    const first = createPool({ connectionString: url, max: 1 });
    const second = createPool({ connectionString: url, max: 1 });

    try {
      const insert = (pool: typeof first, glucose: number) =>
        pool.query(
          `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
           VALUES ($1, $2, $3, $4)`,
          [userId, '2026-03-01', 'after_breakfast', glucose],
        );

      const results = await Promise.allSettled([insert(first, 111), insert(second, 112)]);
      const fulfilled = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(pgErrorCode((rejected[0] as PromiseRejectedResult).reason)).toBe('23505');

      const pool = await getTestPool();
      const stored = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count
         FROM glucose_readings
         WHERE user_id = $1 AND reading_date = $2 AND time_slot = $3`,
        [userId, '2026-03-01', 'after_breakfast'],
      );
      expect(stored.rows[0]?.count).toBe('1');
    } finally {
      await closePool(first);
      await closePool(second);
    }
  });

  it('allows only one concurrent update into the same destination slot', async () => {
    const userId = await insertUser('race-update@example.com');
    const pool = await getTestPool();
    const firstReading = await pool.query<{ id: string }>(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [userId, '2026-03-01', 'morning_fasting', 100],
    );
    const secondReading = await pool.query<{ id: string }>(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [userId, '2026-03-02', 'morning_fasting', 105],
    );

    const url = getTestDatabaseUrl();
    const first = createPool({ connectionString: url, max: 1 });
    const second = createPool({ connectionString: url, max: 1 });

    try {
      const move = (clientPool: typeof first, id: string) =>
        clientPool.query(
          `UPDATE glucose_readings
           SET reading_date = $1, time_slot = $2, updated_at = now()
           WHERE id = $3`,
          ['2026-03-03', 'after_dinner', id],
        );

      const results = await Promise.allSettled([
        move(first, firstReading.rows[0]!.id),
        move(second, secondReading.rows[0]!.id),
      ]);
      const fulfilled = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(pgErrorCode((rejected[0] as PromiseRejectedResult).reason)).toBe('23505');
    } finally {
      await closePool(first);
      await closePool(second);
    }
  });
});
