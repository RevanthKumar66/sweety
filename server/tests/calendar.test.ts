import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { isFutureCalendarDate, isIsoCalendarDate, kolkataCalendarDate } from '../src/calendar.js';

describe('calendar dates', () => {
  it('accepts real Gregorian dates and rejects impossible or non-date values', () => {
    expect(isIsoCalendarDate('2024-02-29')).toBe(true);
    expect(isIsoCalendarDate('2026-02-28')).toBe(true);
    expect(isIsoCalendarDate('2026-02-29')).toBe(false);
    expect(isIsoCalendarDate('2026-04-31')).toBe(false);
    expect(isIsoCalendarDate('2026-13-01')).toBe(false);
    expect(isIsoCalendarDate('2026-00-10')).toBe(false);
    expect(isIsoCalendarDate('2026-03-01T00:00:00Z')).toBe(false);
    expect(isIsoCalendarDate('01-03-2026')).toBe(false);
  });

  it('treats a later YYYY-MM-DD value as future without using process timezone', () => {
    expect(isFutureCalendarDate('2026-03-21', '2026-03-20')).toBe(true);
    expect(isFutureCalendarDate('2026-03-20', '2026-03-20')).toBe(false);
    expect(isFutureCalendarDate('2026-03-19', '2026-03-20')).toBe(false);
  });

  it('uses Asia/Kolkata midnight independently of the process timezone', () => {
    const beforeMidnight = new Date('2026-03-20T18:29:59.000Z');
    const atMidnight = new Date('2026-03-20T18:30:00.000Z');
    expect(kolkataCalendarDate(beforeMidnight)).toBe('2026-03-20');
    expect(kolkataCalendarDate(atMidnight)).toBe('2026-03-21');

    const script = `
      import { kolkataCalendarDate } from './src/calendar.ts';
      process.stdout.write(kolkataCalendarDate(new Date('2026-03-20T18:30:00.000Z')));
    `;
    for (const timeZone of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', '--input-type=module', '-e', script],
        {
          encoding: 'utf8',
          cwd: new URL('..', import.meta.url),
          env: { ...process.env, TZ: timeZone },
        },
      );
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe('2026-03-21');
    }
  });
});
