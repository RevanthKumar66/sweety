import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { TEST_ORIGIN, withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('reading authentication and ownership', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('requires authentication and CSRF, and ignores client-supplied ownership', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const unauthenticatedCreate = await request(app)
      .post('/api/readings')
      .set('Origin', TEST_ORIGIN)
      .send({ readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 110 });
    expect(unauthenticatedCreate.status).toBe(401);

    const patient = await signInPatient(app, 'asha@example.com');
    const missingCsrf = await patient.agent
      .post('/api/readings')
      .set('Origin', TEST_ORIGIN)
      .send({ readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 110 });
    expect(missingCsrf.status).toBe(403);

    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 110,
      userId: '1',
      user_id: '1',
    });
    expect(created.status).toBe(201);
    const owner = await pool.query<{ user_id: string }>(
      'SELECT user_id FROM glucose_readings WHERE id = $1',
      [created.body.id],
    );
    expect(owner.rows[0]?.user_id).toBe(patient.userId);
  });

  it('hides another patient’s readings behind the same not-found response', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const asha = await signInPatient(app, 'asha@example.com', 'Asha');
    const mira = await signInPatient(app, 'mira@example.com', 'Mira');

    const miraReading = await withCsrf(mira.agent, 'post', '/api/readings', mira.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });
    await withCsrf(asha.agent, 'post', '/api/readings', asha.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_dinner',
      glucoseMgDl: 140,
    });

    const listed = await asha.agent.get('/api/readings');
    expect(listed.status).toBe(200);
    expect(listed.body.totalItems).toBe(1);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0].glucoseMgDl).toBe(140);

    const foreignGet = await asha.agent.get(`/api/readings/${miraReading.body.id}`);
    const missingGet = await asha.agent.get('/api/readings/999999');
    expect(foreignGet.status).toBe(404);
    expect(missingGet.status).toBe(404);
    expect(foreignGet.body).toEqual(missingGet.body);

    const foreignPut = await withCsrf(
      asha.agent,
      'put',
      `/api/readings/${miraReading.body.id}`,
      asha.csrfToken,
    ).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 180,
    });
    const foreignDelete = await withCsrf(
      asha.agent,
      'delete',
      `/api/readings/${miraReading.body.id}`,
      asha.csrfToken,
    ).send();
    expect(foreignPut.status).toBe(404);
    expect(foreignDelete.status).toBe(404);

    const unchanged = await pool.query<{ glucose_mg_dl: number }>(
      'SELECT glucose_mg_dl FROM glucose_readings WHERE id = $1',
      [miraReading.body.id],
    );
    expect(unchanged.rows[0]?.glucose_mg_dl).toBe(101);
  });

  it('rejects expired sessions on reading endpoints', async () => {
    const current = { value: new Date('2026-03-20T10:00:00.000Z') };
    const { app, pool } = await createReadingsContext({ now: () => current.value });
    const patient = await signInPatient(app, 'asha@example.com');
    await pool.query(`UPDATE sessions SET expires_at = $1`, ['2026-03-20T09:00:00.000Z']);
    const expired = await patient.agent.get('/api/readings');
    expect(expired.status).toBe(401);
  });
});
