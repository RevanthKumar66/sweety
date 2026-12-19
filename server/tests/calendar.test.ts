import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  dailyRange,
  firstDayOfMonth,
  isFutureCalendarDate,
  isIsoCalendarDate,
  kolkataCalendarDate,
  lastDayOfMonth,
  monthToDateRange,
  previousMonthRange,
} from '../src/calendar.js';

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
    expect(isIsoCalendarDate('0100-01-15')).toBe(true);
    expect(isIsoCalendarDate('0099-12-31')).toBe(false);
    expect(isIsoCalendarDate('0001-01-15')).toBe(false);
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

  it('calculates inclusive daily, month-to-date, and previous-month ranges', () => {
    expect(dailyRange('2026-10-15')).toEqual({ from: '2026-10-15', to: '2026-10-15' });
    expect(monthToDateRange('2026-10-15')).toEqual({ from: '2026-10-01', to: '2026-10-15' });
    expect(monthToDateRange('2026-10-01')).toEqual({ from: '2026-10-01', to: '2026-10-01' });
    expect(previousMonthRange('2026-10-15')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(previousMonthRange('2026-03-15')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(previousMonthRange('2024-03-15')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(previousMonthRange('2026-05-31')).toEqual({ from: '2026-04-01', to: '2026-04-30' });
    expect(previousMonthRange('2026-01-15')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(previousMonthRange('0100-01-15')).toEqual({ from: '0099-12-01', to: '0099-12-31' });
    expect(firstDayOfMonth('2026-03-31')).toBe('2026-03-01');
    expect(lastDayOfMonth('2026-03-01')).toBe('2026-03-31');
  });

  it('rejects a previous-month range that cannot be represented as YYYY-MM-DD', () => {
    expect(previousMonthRange('0001-01-15')).toBeUndefined();
  });
});
