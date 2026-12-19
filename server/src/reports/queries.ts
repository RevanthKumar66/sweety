import type { DatabasePool } from '../db/pool.js';
import { parseCount, parseNumeric } from '../db/types.js';
import { listOwnedReadings, type ReadingRecord } from '../readings/queries.js';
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

export async function loadRangeReport(
  pool: DatabasePool,
  userId: string,
  from: string,
  to: string,
): Promise<RangeReport> {
  const result = await pool.query<AggregateRow>(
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
  const row = result.rows[0];
  if (!row) {
    return { from, to, ...emptyStatistics() };
  }

  const count = parseCount(row.count);
  if (count === 0) {
    return { from, to, ...emptyStatistics() };
  }

  if (row.highest === null || row.lowest === null || row.average === null) {
    throw new Error('Non-empty report aggregate returned null statistics.');
  }

  return {
    from,
    to,
    count,
    highest: row.highest,
    lowest: row.lowest,
    average: formatStoredAverage(parseNumeric(row.average)),
  };
}
