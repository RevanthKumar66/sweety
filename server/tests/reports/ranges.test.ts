import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { insertReadingFixture } from '../helpers/report-fixtures.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('month-to-date and monthly report ranges', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('includes month-to-date boundaries and excludes later and previous-month readings', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingFixture(pool, patient.userId, '2026-02-28', 'morning_fasting', 90);
    await insertReadingFixture(pool, patient.userId, '2026-03-01', 'morning_fasting', 100);
    await insertReadingFixture(pool, patient.userId, '2026-03-15', 'after_lunch', 140);
    await insertReadingFixture(pool, patient.userId, '2026-03-16', 'morning_fasting', 180);

    const midMonth = await patient.agent.get('/api/reports/month-to-date?date=2026-03-15');
    expect(midMonth.status).toBe(200);
    expect(midMonth.body).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-15',
      count: 2,
      highest: 140,
      lowest: 100,
      average: '120.0',
    });
    expect(
      midMonth.body.items.map(
        (item: { readingDate: string; timeSlot: string; glucoseMgDl: number }) => [
          item.readingDate,
          item.timeSlot,
          item.glucoseMgDl,
        ],
      ),
    ).toEqual([
      ['2026-03-01', 'morning_fasting', 100],
      ['2026-03-15', 'after_lunch', 140],
    ]);

    const firstDay = await patient.agent.get('/api/reports/month-to-date?date=2026-03-01');
    expect(firstDay.body).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-01',
      count: 1,
      highest: 100,
      lowest: 100,
      average: '100.0',
    });
    expect(firstDay.body.items).toHaveLength(1);
  });

  it('uses a historical selected date rather than the current clock date', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-04-02T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingFixture(pool, patient.userId, '2026-03-10', 'morning_fasting', 110);
    await insertReadingFixture(pool, patient.userId, '2026-04-01', 'morning_fasting', 150);

    const historical = await patient.agent.get('/api/reports/month-to-date?date=2026-03-15');
    expect(historical.body).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-15',
      count: 1,
      average: '110.0',
    });
  });

  it('covers previous calendar months, including leap February and January rollover', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingFixture(pool, patient.userId, '2026-01-31', 'morning_fasting', 90);
    await insertReadingFixture(pool, patient.userId, '2026-02-01', 'morning_fasting', 100);
    await insertReadingFixture(pool, patient.userId, '2026-02-28', 'after_dinner', 140);
    await insertReadingFixture(pool, patient.userId, '2026-03-01', 'morning_fasting', 180);
    await insertReadingFixture(pool, patient.userId, '2025-12-01', 'morning_fasting', 111);
    await insertReadingFixture(pool, patient.userId, '2025-12-31', 'after_lunch', 121);
    await insertReadingFixture(pool, patient.userId, '2024-02-29', 'morning_fasting', 130);

    const february = await patient.agent.get('/api/reports/monthly?date=2026-03-01');
    expect(february.body).toMatchObject({
      from: '2026-02-01',
      to: '2026-02-28',
      count: 2,
      highest: 140,
      lowest: 100,
      average: '120.0',
    });
    expect(
      february.body.items.map((item: { readingDate: string; glucoseMgDl: number }) => [
        item.readingDate,
        item.glucoseMgDl,
      ]),
    ).toEqual([
      ['2026-02-01', 100],
      ['2026-02-28', 140],
    ]);

    const january = await patient.agent.get('/api/reports/monthly?date=2026-01-15');
    expect(january.body).toMatchObject({
      from: '2025-12-01',
      to: '2025-12-31',
      count: 2,
      highest: 121,
      lowest: 111,
      average: '116.0',
    });
    expect(january.body.items).toHaveLength(2);

    const leapContext = await createReadingsContext({
      now: () => new Date('2024-03-20T10:00:00.000Z'),
    });
    const leapPatient = await signInPatient(leapContext.app, 'mira@example.com');
    await insertReadingFixture(
      leapContext.pool,
      leapPatient.userId,
      '2024-02-29',
      'morning_fasting',
      130,
    );
    const leap = await leapPatient.agent.get('/api/reports/monthly?date=2024-03-15');
    expect(leap.body).toMatchObject({
      from: '2024-02-01',
      to: '2024-02-29',
      count: 1,
      highest: 130,
      lowest: 130,
      average: '130.0',
    });
    expect(leap.body.items).toHaveLength(1);
    expect(leap.body.items[0].readingDate).toBe('2024-02-29');
  });

  it('returns empty month-to-date and monthly reports without treating them as missing', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const monthToDate = await patient.agent.get('/api/reports/month-to-date?date=2026-03-15');
    const monthly = await patient.agent.get('/api/reports/monthly?date=2026-03-15');
    expect(monthToDate.status).toBe(200);
    expect(monthly.status).toBe(200);
    expect(monthToDate.body).toEqual({
      from: '2026-03-01',
      to: '2026-03-15',
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      items: [],
    });
    expect(monthly.body).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      items: [],
    });
  });
});
