import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeTestPool,
  getTestPool,
  insertUser,
  pgErrorCode,
  resetTestData,
} from '../helpers/test-db.js';

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'] as const;

async function insertReading(
  userId: string,
  readingDate: string,
  timeSlot: string,
  glucose: number | null,
): Promise<string> {
  const pool = await getTestPool();
  const result = await pool.query<{ id: string }>(
    `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [userId, readingDate, timeSlot, glucose],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error('Reading fixture insert did not return an id.');
  }
  return id;
}

describe('glucose reading constraints', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('persists a valid reading and accepts the inclusive glucose bounds', async () => {
    const userId = await insertUser('reader@example.com');
    const lowId = await insertReading(userId, '2026-03-01', 'morning_fasting', 40);
    const highId = await insertReading(userId, '2026-03-01', 'after_dinner', 600);
    const pool = await getTestPool();
    const result = await pool.query<{ glucose_mg_dl: number }>(
      'SELECT glucose_mg_dl FROM glucose_readings WHERE id = ANY($1::bigint[]) ORDER BY glucose_mg_dl',
      [[lowId, highId]],
    );

    expect(result.rows.map((row) => row.glucose_mg_dl)).toEqual([40, 600]);
  });

  it('rejects null, out-of-range, invalid-slot, and missing-user readings', async () => {
    const userId = await insertUser('reader@example.com');
    const pool = await getTestPool();

    await expect(insertReading(userId, '2026-03-01', 'morning_fasting', null)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23502',
    );
    await expect(insertReading(userId, '2026-03-01', 'morning_fasting', 39)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23514',
    );
    await expect(insertReading(userId, '2026-03-01', 'morning_fasting', 601)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23514',
    );
    await expect(insertReading(userId, '2026-03-01', 'brunch', 110)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23514',
    );
    await expect(insertReading('999999', '2026-03-01', 'morning_fasting', 110)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23503',
    );
    expect(pool).toBeDefined();
  });

  it('rejects a duplicate user, date, and slot while allowing other dates and users', async () => {
    const firstUser = await insertUser('one@example.com');
    const secondUser = await insertUser('two@example.com');

    await insertReading(firstUser, '2026-03-01', 'after_lunch', 120);
    await expect(insertReading(firstUser, '2026-03-01', 'after_lunch', 130)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23505',
    );

    await insertReading(firstUser, '2026-03-02', 'after_lunch', 121);
    await insertReading(secondUser, '2026-03-01', 'after_lunch', 122);
  });

  it('accepts four valid slots and rejects a fifth duplicate or invalid slot', async () => {
    const userId = await insertUser('four@example.com');
    for (const slot of SLOTS) {
      await insertReading(userId, '2026-03-01', slot, 110);
    }

    const pool = await getTestPool();
    const count = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM glucose_readings
       WHERE user_id = $1 AND reading_date = $2`,
      [userId, '2026-03-01'],
    );
    expect(count.rows[0]?.count).toBe('4');

    await expect(insertReading(userId, '2026-03-01', 'after_lunch', 140)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23505',
    );
    await expect(insertReading(userId, '2026-03-01', 'midnight', 140)).rejects.toSatisfy(
      (error: unknown) => pgErrorCode(error) === '23514',
    );
  });

  it('allows an unchanged update and rejects an update into an occupied slot', async () => {
    const userId = await insertUser('edit@example.com');
    const morningId = await insertReading(userId, '2026-03-01', 'morning_fasting', 101);
    await insertReading(userId, '2026-03-01', 'after_lunch', 140);
    const pool = await getTestPool();

    const unchanged = await pool.query(
      `UPDATE glucose_readings
       SET reading_date = $1, time_slot = $2, glucose_mg_dl = $3, updated_at = now()
       WHERE id = $4`,
      ['2026-03-01', 'morning_fasting', 101, morningId],
    );
    expect(unchanged.rowCount).toBe(1);

    await expect(
      pool.query(
        `UPDATE glucose_readings
         SET time_slot = $1, updated_at = now()
         WHERE id = $2`,
        ['after_lunch', morningId],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23505');
  });
});
