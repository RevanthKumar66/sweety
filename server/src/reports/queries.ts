import { withRepeatableRead, type DatabasePool } from '../db/pool.js';
import { parseCount, parseNumeric } from '../db/types.js';
import { listOwnedReadings, type ReadingRecord } from '../readings/queries.js';
import { SLOT_ORDER_SQL } from '../readings/slots.js';
import {
  emptyStatistics,
  formatStoredAverage,
  statisticsFromGlucoseValues,
  type ReportStatistics,
} from './stats.js';

export interface DailyReport extends ReportStatistics {
  date: string;
  items: ReadingRecord[];
}

export interface RangeReport extends ReportStatistics {
  from: string;
  to: string;
  items: ReadingRecord[];
}

interface AggregateRow {
  count: string;
  highest: number | null;
  lowest: number | null;
  average: string | null;
}

export async function loadDailyReport(
  pool: DatabasePool,
  userId: string,
  date: string,
): Promise<DailyReport> {
  const items = await listOwnedReadings(pool, {
    userId,
    from: date,
    to: date,
    limit: 4,
    offset: 0,
  });
  return {
    date,
    items,
    ...statisticsFromGlucoseValues(items.map((item) => item.glucoseMgDl)),
  };
}

async function loadRangeItems(
  db: Pick<DatabasePool, 'query'>,
  userId: string,
  from: string,
  to: string,
): Promise<ReadingRecord[]> {
  const result = await db.query<{
    id: string;
    reading_date: string;
    time_slot: ReadingRecord['timeSlot'];
    glucose_mg_dl: number;
  }>(
    `SELECT id, reading_date, time_slot, glucose_mg_dl
     FROM glucose_readings
     WHERE user_id = $1
       AND reading_date >= $2::date
       AND reading_date <= $3::date
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC, id ASC`,
    [userId, from, to],
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    readingDate: row.reading_date,
    timeSlot: row.time_slot,
    glucoseMgDl: row.glucose_mg_dl,
  }));
}

export async function loadRangeReport(
  pool: DatabasePool,
  userId: string,
  from: string,
  to: string,
): Promise<RangeReport> {
  // One repeatable-read snapshot keeps the statistics and the chart readings consistent.
  return withRepeatableRead(pool, async (client) => {
    const result = await client.query<AggregateRow>(
      `SELECT
         COUNT(*)::text AS count,
         MAX(glucose_mg_dl) AS highest,
         MIN(glucose_mg_dl) AS lowest,
         ROUND(AVG(glucose_mg_dl)::numeric, 1)::text AS average
       FROM glucose_readings
       WHERE user_id = $1
         AND reading_date >= $2::date
         AND reading_date <= $3::date`,
      [userId, from, to],
    );
    const items = await loadRangeItems(client, userId, from, to);
    const row = result.rows[0];
    if (!row) {
      return { from, to, items, ...emptyStatistics() };
    }

    const count = parseCount(row.count);
    if (count === 0) {
      return { from, to, items, ...emptyStatistics() };
    }

    if (row.highest === null || row.lowest === null || row.average === null) {
      throw new Error('Non-empty report aggregate returned null statistics.');
    }

    return {
      from,
      to,
      items,
      count,
      highest: row.highest,
      lowest: row.lowest,
      average: formatStoredAverage(parseNumeric(row.average)),
    };
  });
}
