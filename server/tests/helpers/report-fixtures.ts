import type { DatabasePool } from '../../src/db/pool.js';

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'] as const;

export async function insertReadingFixture(
  pool: DatabasePool,
  userId: string,
  readingDate: string,
  timeSlot: (typeof SLOTS)[number],
  glucoseMgDl: number,
): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [userId, readingDate, timeSlot, glucoseMgDl],
  );
  const id = result.rows[0]?.id;
  if (!id) {
    throw new Error('Reading fixture insert did not return an id.');
  }
  return id;
}

export async function insertReadingsOnDate(
  pool: DatabasePool,
  userId: string,
  readingDate: string,
  values: number[],
): Promise<void> {
  for (const [index, glucoseMgDl] of values.entries()) {
    const slot = SLOTS[index];
    if (!slot) {
      throw new Error('A date fixture cannot exceed four readings.');
    }
    await insertReadingFixture(pool, userId, readingDate, slot, glucoseMgDl);
  }
}
