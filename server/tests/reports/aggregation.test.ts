import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { insertReadingFixture, insertReadingsOnDate } from '../helpers/report-fixtures.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'] as const;

describe('report aggregation', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('aggregates individual readings rather than daily averages', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingsOnDate(pool, patient.userId, '2026-03-10', [100, 120]);
    await insertReadingFixture(pool, patient.userId, '2026-03-11', 'morning_fasting', 150);

    const response = await patient.agent.get('/api/reports/month-to-date?date=2026-03-15');
    expect(response.body).toMatchObject({
      count: 3,
      highest: 150,
      lowest: 100,
      average: '123.3',
    });
  });

  it('rounds required half-up examples and includes more than one page of readings', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-31T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingsOnDate(pool, patient.userId, '2026-03-01', [100, 101, 101, 101]);
    const first = await patient.agent.get('/api/reports/month-to-date?date=2026-03-01');
    const firstDaily = await patient.agent.get('/api/reports/daily?date=2026-03-01');
    expect(first.body).toMatchObject({
      count: 4,
      highest: 101,
      lowest: 100,
      average: '100.8',
    });
    expect(firstDaily.body.average).toBe(first.body.average);
    expect(typeof first.body.average).toBe('string');
    expect(typeof first.body.count).toBe('number');
    expect(typeof first.body.highest).toBe('number');
    expect(typeof first.body.lowest).toBe('number');
    expect(typeof firstDaily.body.average).toBe('string');

    await insertReadingsOnDate(pool, patient.userId, '2026-03-02', [100, 100, 100, 101]);
    const second = await patient.agent.get('/api/reports/daily?date=2026-03-02');
    expect(second.body.average).toBe('100.3');

    for (let day = 3; day <= 8; day += 1) {
      const date = `2026-03-${String(day).padStart(2, '0')}`;
      for (const slot of SLOTS) {
        await insertReadingFixture(pool, patient.userId, date, slot, 110);
      }
    }

    const complete = await patient.agent.get('/api/reports/month-to-date?date=2026-03-31');
    expect(complete.body.count).toBe(32);
    expect(complete.body.highest).toBe(110);
    expect(complete.body.lowest).toBe(100);
  });

  it('accepts inclusive glucose bounds and equal readings', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingsOnDate(pool, patient.userId, '2026-03-12', [40, 600]);
    const bounds = await patient.agent.get('/api/reports/daily?date=2026-03-12');
    expect(bounds.body).toMatchObject({
      count: 2,
      highest: 600,
      lowest: 40,
      average: '320.0',
    });
  });
});
