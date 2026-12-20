import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { insertReadingFixture } from '../helpers/report-fixtures.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

const ENDPOINTS = [
  '/api/reports/daily?date=2026-03-20',
  '/api/reports/month-to-date?date=2026-03-20',
  '/api/reports/monthly?date=2026-03-20',
] as const;

describe('report authentication and ownership', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it.each(ENDPOINTS)('rejects unauthenticated access to %s', async (path) => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const response = await request(app).get(path);
    expect(response.status).toBe(401);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('rejects expired sessions on report endpoints', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { app, pool } = await createReadingsContext({ now: () => current.value });
    const patient = await signInPatient(app, 'asha@example.com');
    await pool.query(`UPDATE sessions SET expires_at = $1`, ['2026-03-20T09:00:00.000Z']);
    const expired = await patient.agent.get('/api/reports/daily?date=2026-03-20');
    expect(expired.status).toBe(401);
  });

  it('returns only the authenticated patient’s statistics and ignores owner overrides', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const asha = await signInPatient(app, 'asha@example.com', 'Asha');
    const mira = await signInPatient(app, 'mira@example.com', 'Mira');
    await insertReadingFixture(pool, mira.userId, '2026-03-20', 'morning_fasting', 180);
    await insertReadingFixture(pool, mira.userId, '2026-02-10', 'after_lunch', 90);

    const emptyDaily = await asha.agent.get(
      `/api/reports/daily?date=2026-03-20&userId=${mira.userId}`,
    );
    expect(emptyDaily.status).toBe(200);
    expect(emptyDaily.body).toMatchObject({
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      items: [],
    });

    await insertReadingFixture(pool, asha.userId, '2026-03-20', 'after_dinner', 110);
    const owned = await asha.agent.get('/api/reports/daily?date=2026-03-20');
    const foreignMonth = await asha.agent.get('/api/reports/monthly?date=2026-03-20');
    expect(owned.body).toMatchObject({
      count: 1,
      highest: 110,
      lowest: 110,
      average: '110.0',
    });
    expect(foreignMonth.body.count).toBe(0);
    expect(foreignMonth.body.items).toEqual([]);
    const monthToDate = await asha.agent.get('/api/reports/month-to-date?date=2026-03-20');
    expect(monthToDate.body.items.map((item: { glucoseMgDl: number }) => item.glucoseMgDl)).toEqual(
      [110],
    );
  });
});
