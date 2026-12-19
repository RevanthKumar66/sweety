import { spawnSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { closeTestPool, getTestDatabaseUrl } from '../helpers/test-db.js';

function readDateInTimezone(timeZone: string): string {
  const script = `
    import pg from 'pg';
    pg.types.setTypeParser(1082, (value) => value);
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    const result = await pool.query("SELECT DATE '2026-03-01' AS reading_date");
    process.stdout.write(String(result.rows[0].reading_date));
    await pool.end();
  `;

  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      TZ: timeZone,
      TEST_DATABASE_URL: getTestDatabaseUrl(),
    },
  });

  if (result.status !== 0) {
    throw new Error(result.stderr || `Date probe failed for ${timeZone}`);
  }

  return result.stdout.trim();
}

describe('calendar date timezone safety', () => {
  afterAll(async () => {
    await closeTestPool();
  });

  it('keeps YYYY-MM-DD values stable across process timezones', () => {
    expect(readDateInTimezone('Pacific/Kiritimati')).toBe('2026-03-01');
    expect(readDateInTimezone('America/Los_Angeles')).toBe('2026-03-01');
  });
});
