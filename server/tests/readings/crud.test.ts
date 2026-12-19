import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

const TODAY = '2026-03-20';

describe('reading create, read, update, and delete', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('creates, retrieves, replaces, and deletes an owned reading', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com', 'Asha');

    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 112,
      userId: '999',
    });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 112,
    });
    expect(created.headers['cache-control']).toBe('no-store');

    const stored = await pool.query<{ user_id: string; created_at: Date; updated_at: Date }>(
      'SELECT user_id, created_at, updated_at FROM glucose_readings WHERE id = $1',
      [created.body.id],
    );
    expect(stored.rows[0]?.user_id).toBe(patient.userId);

    const fetched = await patient.agent.get(`/api/readings/${created.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body).toEqual(created.body);
    expect(fetched.headers['cache-control']).toBe('no-store');

    const replaced = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 118,
    });
    expect(replaced.status).toBe(200);
    expect(replaced.body.glucoseMgDl).toBe(118);
    expect(replaced.body.id).toBe(created.body.id);

    const afterUpdate = await pool.query<{ user_id: string; created_at: string }>(
      'SELECT user_id, created_at FROM glucose_readings WHERE id = $1',
      [created.body.id],
    );
    expect(afterUpdate.rows[0]?.user_id).toBe(patient.userId);
    expect(String(afterUpdate.rows[0]?.created_at)).toBe(String(stored.rows[0]?.created_at));

    const deleted = await withCsrf(
      patient.agent,
      'delete',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send();
    expect(deleted.status).toBe(204);
    expect(deleted.headers['cache-control']).toBe('no-store');

    const missing = await patient.agent.get(`/api/readings/${created.body.id}`);
    const repeated = await withCsrf(
      patient.agent,
      'delete',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send();
    expect(missing.status).toBe(404);
    expect(repeated.status).toBe(404);

    const reused = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 120,
    });
    expect(reused.status).toBe(201);
  });

  it('accepts inclusive glucose bounds, today, and a historical date', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');

    const low = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 40,
    });
    const high = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2024-02-29',
      timeSlot: 'after_dinner',
      glucoseMgDl: 600,
    });
    expect(low.status).toBe(201);
    expect(high.status).toBe(201);
  });

  it('rejects a fifth reading and a duplicate slot with the documented precedence', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');

    for (const timeSlot of [
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner',
    ] as const) {
      const created = await withCsrf(
        patient.agent,
        'post',
        '/api/readings',
        patient.csrfToken,
      ).send({
        readingDate: TODAY,
        timeSlot,
        glucoseMgDl: 110,
      });
      expect(created.status).toBe(201);
    }

    const fifth = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 130,
    });
    expect(fifth.status).toBe(409);
    expect(fifth.body.error).toEqual({
      code: 'DAILY_LIMIT',
      message: 'Maximum four readings per day.',
    });

    const otherDay = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send(
      {
        readingDate: '2026-03-19',
        timeSlot: 'after_lunch',
        glucoseMgDl: 121,
      },
    );
    expect(otherDay.status).toBe(201);

    const duplicate = await withCsrf(
      patient.agent,
      'post',
      '/api/readings',
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-19',
      timeSlot: 'after_lunch',
      glucoseMgDl: 122,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toBe(
      'A reading already exists for After lunch on this date.',
    );
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(5);
  });

  it('keeps the original row when an update conflicts or fails validation', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const first = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });
    await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 130,
    });

    const occupied = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${first.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: TODAY,
      timeSlot: 'after_lunch',
      glucoseMgDl: 140,
    });
    const invalid = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${first.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: TODAY,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 39,
    });
    const unchanged = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${first.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: TODAY,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });

    expect(occupied.status).toBe(409);
    expect(occupied.body.error.code).toBe('DUPLICATE_SLOT');
    expect(invalid.status).toBe(400);
    expect(unchanged.status).toBe(200);

    const stored = await pool.query<{ glucose_mg_dl: number; time_slot: string }>(
      'SELECT glucose_mg_dl, time_slot FROM glucose_readings WHERE id = $1',
      [first.body.id],
    );
    expect(stored.rows[0]).toEqual({ glucose_mg_dl: 101, time_slot: 'morning_fasting' });
  });

  it('returns daily-limit when moving a reading onto a full destination date', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const movable = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-19',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 99,
    });
    for (const timeSlot of [
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner',
    ] as const) {
      await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
        readingDate: TODAY,
        timeSlot,
        glucoseMgDl: 110,
      });
    }

    const moved = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${movable.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: TODAY,
      timeSlot: 'after_dinner',
      glucoseMgDl: 99,
    });
    expect(moved.status).toBe(409);
    expect(moved.body.error.code).toBe('DAILY_LIMIT');
  });

  it('rejects unauthenticated access and invalid identifiers', async () => {
    const { app } = await createReadingsContext();
    const unauthenticated = await request(app).get('/api/readings');
    expect(unauthenticated.status).toBe(401);

    const patient = await signInPatient(app, 'asha@example.com');
    for (const id of ['0', '-1', 'abc', '9223372036854775808', '1.5', '92233720368547758070']) {
      const fetched = await patient.agent.get(`/api/readings/${id}`);
      const updated = await withCsrf(
        patient.agent,
        'put',
        `/api/readings/${id}`,
        patient.csrfToken,
      ).send({
        readingDate: '2026-03-20',
        timeSlot: 'morning_fasting',
        glucoseMgDl: 110,
      });
      const deleted = await withCsrf(
        patient.agent,
        'delete',
        `/api/readings/${id}`,
        patient.csrfToken,
      ).send();
      expect(fetched.status).toBe(404);
      expect(updated.status).toBe(404);
      expect(deleted.status).toBe(404);
      expect(fetched.body.error.code).toBe('NOT_FOUND');
      expect(updated.body.error.code).toBe('NOT_FOUND');
      expect(deleted.body.error.code).toBe('NOT_FOUND');
    }
  });
});
