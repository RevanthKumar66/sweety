import type { DatabasePool } from './pool.js';
import { withClient } from './pool.js';

export const REQUIRED_MIGRATION_ID = '001_create_sweety_schema';

export type ReadinessStatus = 'ready' | 'unavailable' | 'unconfigured';

export interface ReadinessResult {
  status: ReadinessStatus;
}

export async function checkDatabaseReady(
  pool: DatabasePool,
  timeoutMs = 2_000,
): Promise<ReadinessResult> {
  try {
    await withClient(pool, async (client) => {
      await client.query('BEGIN');
      try {
        const boundedTimeoutMs = Number.isInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : 2_000;
        await client.query('SELECT set_config($1, $2, true)', [
          'statement_timeout',
          String(boundedTimeoutMs),
        ]);
        const result = await client.query<{ ready: boolean }>(
          `SELECT
             EXISTS (SELECT 1 FROM schema_migrations WHERE id = $1)
             AND to_regclass('public.users') IS NOT NULL
             AND to_regclass('public.glucose_readings') IS NOT NULL
             AND to_regclass('public.sessions') IS NOT NULL
             AS ready`,
          [REQUIRED_MIGRATION_ID],
        );
        if (result.rows[0]?.ready !== true) {
          throw new Error('Required schema is not ready.');
        }
        await client.query('COMMIT');
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // The original readiness failure is enough.
        }
        throw error;
      }
    });

    return { status: 'ready' };
  } catch {
    return { status: 'unavailable' };
  }
}
