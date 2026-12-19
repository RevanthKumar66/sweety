import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { insertReadingFixture, insertReadingsOnDate } from '../helpers/report-fixtures.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('daily reports', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('returns slot-ordered details and matching statistics for the selected date', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingFixture(pool, patient.userId, '2026-03-19', 'after_dinner', 180);
    await insertReadingFixture(pool, patient.userId, '2026-03-20', 'after_lunch', 140);
    await insertReadingFixture(pool, patient.userId, '2026-03-20', 'morning_fasting', 112);
    await insertReadingFixture(pool, patient.userId, '2026-03-21', 'morning_fasting', 90);

    const response = await patient.agent.get('/api/reports/daily?date=2026-03-20');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(typeof response.body.average).toBe('string');
    expect(typeof response.body.count).toBe('number');
    expect(typeof response.body.highest).toBe('number');
    expect(typeof response.body.lowest).toBe('number');
    expect(response.body).toEqual({
      date: '2026-03-20',
      count: 2,
      highest: 140,
      lowest: 112,
      average: '126.0',
      items: [
        {
          id: expect.any(String),
          readingDate: '2026-03-20',
          timeSlot: 'morning_fasting',
          glucoseMgDl: 112,
        },
        {
          id: expect.any(String),
          readingDate: '2026-03-20',
          timeSlot: 'after_lunch',
          glucoseMgDl: 140,
        },
      ],
    });
  });

  it('returns a complete four-reading day without inventing missing slots', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    await insertReadingsOnDate(pool, patient.userId, '2026-03-18', [101, 111, 121, 131]);

    const complete = await patient.agent.get('/api/reports/daily?date=2026-03-18');
    expect(complete.body.items.map((item: { timeSlot: string }) => item.timeSlot)).toEqual([
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner',
    ]);
    expect(complete.body.count).toBe(4);

    const partial = await patient.agent.get('/api/reports/daily?date=2026-03-17');
    expect(partial.status).toBe(200);
    expect(partial.body).toEqual({
      date: '2026-03-17',
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      items: [],
    });
  });
});
