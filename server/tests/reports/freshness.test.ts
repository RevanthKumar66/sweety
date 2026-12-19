import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, getTestPool, resetTestData } from '../helpers/test-db.js';

function independentAverage(values: number[]): string {
  const sum = values.reduce((total, value) => total + value, 0);
  const scaled = sum * 10;
  let tenths = Math.trunc(scaled / values.length);
  if ((scaled % values.length) * 2 >= values.length) {
    tenths += 1;
  }
  return `${Math.trunc(tenths / 10)}.${tenths % 10}`;
}

describe('report freshness and daily consistency', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('reflects create, update, date moves, and delete on later reports', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');

    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-10',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 110,
    });
    expect(created.status).toBe(201);

    const afterCreate = await patient.agent.get('/api/reports/month-to-date?date=2026-03-15');
    expect(afterCreate.body).toMatchObject({ count: 1, average: '110.0' });

    const updated = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-10',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 140,
    });
    expect(updated.status).toBe(200);
    expect((await patient.agent.get('/api/reports/daily?date=2026-03-10')).body.average).toBe(
      '140.0',
    );

    const movedInMonth = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-16',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 140,
    });
    expect(movedInMonth.status).toBe(200);
    expect((await patient.agent.get('/api/reports/month-to-date?date=2026-03-15')).body.count).toBe(
      0,
    );
    expect((await patient.agent.get('/api/reports/month-to-date?date=2026-03-16')).body.count).toBe(
      1,
    );

    const movedMonth = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-02-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 140,
    });
    expect(movedMonth.status).toBe(200);
    expect((await patient.agent.get('/api/reports/monthly?date=2026-03-20')).body).toMatchObject({
      count: 1,
      average: '140.0',
    });
    expect((await patient.agent.get('/api/reports/month-to-date?date=2026-03-20')).body.count).toBe(
      0,
    );

    const deleted = await withCsrf(
      patient.agent,
      'delete',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send();
    expect(deleted.status).toBe(204);
    expect((await patient.agent.get('/api/reports/monthly?date=2026-03-20')).body.count).toBe(0);
  });

  it('keeps daily statistics consistent with returned items during a concurrent edit', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 110,
    });
    await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 130,
    });

    const locker = await getTestPool();
    const client = await locker.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM glucose_readings WHERE id = $1 FOR UPDATE', [
        created.body.id,
      ]);

      const pendingReport = patient.agent.get('/api/reports/daily?date=2026-03-20');
      await client.query('UPDATE glucose_readings SET glucose_mg_dl = 150 WHERE id = $1', [
        created.body.id,
      ]);
      await client.query('COMMIT');

      const report = await pendingReport;
      expect(report.status).toBe(200);
      const values = report.body.items.map((item: { glucoseMgDl: number }) => item.glucoseMgDl);
      expect(report.body.count).toBe(values.length);
      expect(report.body.highest).toBe(Math.max(...values));
      expect(report.body.lowest).toBe(Math.min(...values));
      expect(report.body.average).toBe(independentAverage(values));
      expect(values.includes(110) || values.includes(150)).toBe(true);
    } finally {
      client.release();
    }

    const after = await patient.agent.get('/api/reports/daily?date=2026-03-20');
    expect(after.body.items[0].glucoseMgDl).toBe(150);
    expect(after.body.average).toBe('140.0');
  });
});
