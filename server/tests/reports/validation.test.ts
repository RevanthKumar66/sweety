import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('report request validation', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it.each([
    '/api/reports/daily',
    '/api/reports/daily?date=',
    '/api/reports/daily?date=2026-02-29',
    '/api/reports/daily?date=2026-04-31',
    '/api/reports/daily?date=2026-03-01T00:00:00Z',
    '/api/reports/daily?date=20-03-2026',
    '/api/reports/daily?date=2026-03-20&date=2026-03-19',
    '/api/reports/month-to-date?date=2026-03-20%20OR%201=1',
    '/api/reports/monthly?date=not-a-date',
    '/api/reports/daily?date=0099-12-31',
    '/api/reports/monthly?date=0001-01-15',
    '/api/reports/month-to-date?date=0099-01-01',
  ])('rejects invalid report date %s', async (path) => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await patient.agent.get(path);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toBe('Enter a valid date.');
  });

  it('rejects a future report date at the Asia/Kolkata midnight boundary', async () => {
    const current = { value: new Date('2026-03-20T18:29:59.000Z') };
    const { app } = await createReadingsContext({ now: () => current.value });
    const patient = await signInPatient(app, 'asha@example.com');

    const before = await patient.agent.get('/api/reports/daily?date=2026-03-21');
    expect(before.status).toBe(400);
    expect(before.body.error.message).toBe('Date cannot be in the future.');

    current.value = new Date('2026-03-20T18:30:00.000Z');
    const after = await patient.agent.get('/api/reports/daily?date=2026-03-21');
    expect(after.status).toBe(200);
    expect(after.body.date).toBe('2026-03-21');
  });

  it('returns a controlled monthly report for the minimum supported January date', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await patient.agent.get('/api/reports/monthly?date=0100-01-15');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      from: '0099-12-01',
      to: '0099-12-31',
      count: 0,
      highest: null,
      lowest: null,
      average: null,
      items: [],
    });
  });
});
