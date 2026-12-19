import type { DatabaseClient, DatabasePool } from '../db/pool.js';
import { parseCount } from '../db/types.js';
import { SLOT_ORDER_SQL, type TimeSlot } from './slots.js';

export interface ReadingRecord {
  id: string;
  readingDate: string;
  timeSlot: TimeSlot;
  glucoseMgDl: number;
}

interface ReadingRow {
  id: string;
  reading_date: string;
  time_slot: TimeSlot;
  glucose_mg_dl: number;
}

type Queryable = Pick<DatabasePool, 'query'> | Pick<DatabaseClient, 'query'>;

function toReading(row: ReadingRow): ReadingRecord {
  return {
    id: row.id,
    readingDate: row.reading_date,
    timeSlot: row.time_slot,
    glucoseMgDl: row.glucose_mg_dl,
  };
}

const READING_COLUMNS = 'id, reading_date, time_slot, glucose_mg_dl';

export async function insertReading(
  db: Queryable,
  userId: string,
  readingDate: string,
  timeSlot: TimeSlot,
  glucoseMgDl: number,
): Promise<ReadingRecord> {
  const result = await db.query<ReadingRow>(
    `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
     VALUES ($1, $2, $3, $4)
     RETURNING ${READING_COLUMNS}`,
    [userId, readingDate, timeSlot, glucoseMgDl],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error('Reading insert did not return a row.');
  }
  return toReading(row);
}

export async function findOwnedReading(
  db: Queryable,
  userId: string,
  readingId: string,
): Promise<ReadingRecord | undefined> {
  const result = await db.query<ReadingRow>(
    `SELECT ${READING_COLUMNS}
     FROM glucose_readings
     WHERE id = $1 AND user_id = $2`,
    [readingId, userId],
  );
  const row = result.rows[0];
  return row ? toReading(row) : undefined;
}

export async function updateOwnedReading(
  db: Queryable,
  userId: string,
  readingId: string,
  readingDate: string,
  timeSlot: TimeSlot,
  glucoseMgDl: number,
): Promise<ReadingRecord | undefined> {
  const result = await db.query<ReadingRow>(
    `UPDATE glucose_readings
     SET reading_date = $3,
         time_slot = $4,
         glucose_mg_dl = $5,
         updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING ${READING_COLUMNS}`,
    [readingId, userId, readingDate, timeSlot, glucoseMgDl],
  );
  const row = result.rows[0];
  return row ? toReading(row) : undefined;
}

export async function deleteOwnedReading(
  db: Queryable,
  userId: string,
  readingId: string,
): Promise<boolean> {
  const result = await db.query(
    `DELETE FROM glucose_readings
     WHERE id = $1 AND user_id = $2`,
    [readingId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function countOwnedReadingsOnDate(
  db: Queryable,
  userId: string,
  readingDate: string,
): Promise<number> {
  const result = await db.query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM glucose_readings
     WHERE user_id = $1 AND reading_date = $2`,
    [userId, readingDate],
  );
  return parseCount(result.rows[0]?.count ?? '0');
}

export interface ListFilters {
  userId: string;
  from?: string;
  to?: string;
  timeSlot?: TimeSlot;
  limit: number;
  offset: number;
}

function filterSql(): string {
  return `user_id = $1
    AND ($2::date IS NULL OR reading_date >= $2)
    AND ($3::date IS NULL OR reading_date <= $3)
    AND ($4::text IS NULL OR time_slot = $4)`;
}

export async function countOwnedReadings(
  db: Queryable,
  filters: Omit<ListFilters, 'limit' | 'offset'>,
): Promise<number> {
  const result = await db.query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM glucose_readings
     WHERE ${filterSql()}`,
    [filters.userId, filters.from ?? null, filters.to ?? null, filters.timeSlot ?? null],
  );
  return parseCount(result.rows[0]?.count ?? '0');
}

export async function listOwnedReadings(
  db: Queryable,
  filters: ListFilters,
): Promise<ReadingRecord[]> {
  const result = await db.query<ReadingRow>(
    `SELECT ${READING_COLUMNS}
     FROM glucose_readings
     WHERE ${filterSql()}
     ORDER BY reading_date DESC, ${SLOT_ORDER_SQL} ASC, id DESC
     LIMIT $5 OFFSET $6`,
    [
      filters.userId,
      filters.from ?? null,
      filters.to ?? null,
      filters.timeSlot ?? null,
      filters.limit,
      filters.offset,
    ],
  );
  return result.rows.map(toReading);
}
