import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createAuthRuntime } from '../../src/auth/runtime.js';
import { loadConfig } from '../../src/config/env.js';
import { closePool, createPool } from '../../src/db/pool.js';
import { bootstrapAnonymousCsrf, setCookieHeaders, withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('reading concurrency and reliability', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('stores only one row when two requests create the same slot', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const payload = {
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 125,
    };

    const [first, second] = await Promise.all([
      withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send(payload),
      withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send(payload),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(1);
  });

  it('allows concurrent creates for different slots and independent users', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const asha = await signInPatient(app, 'asha@example.com');
    const mira = await signInPatient(app, 'mira@example.com');

    const results = await Promise.all([
      withCsrf(asha.agent, 'post', '/api/readings', asha.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'morning_fasting',
        glucoseMgDl: 101,
      }),
      withCsrf(asha.agent, 'post', '/api/readings', asha.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'after_dinner',
        glucoseMgDl: 141,
      }),
      withCsrf(mira.agent, 'post', '/api/readings', mira.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'morning_fasting',
        glucoseMgDl: 111,
      }),
    ]);

    expect(results.map((result) => result.status)).toEqual([201, 201, 201]);
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(3);
  });

  it('stores only one reading when two requests race for the last free slot', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    for (const timeSlot of ['morning_fasting', 'after_breakfast', 'after_lunch'] as const) {
      await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot,
        glucoseMgDl: 110,
      });
    }

    const results = await Promise.all([
      withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'after_dinner',
        glucoseMgDl: 141,
      }),
      withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'after_dinner',
        glucoseMgDl: 142,
      }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(4);
  });

  it('applies last-write-wins to concurrent updates of the same reading', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });

    const firstUpdate = {
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 121,
    };
    const secondUpdate = {
      readingDate: '2026-03-19',
      timeSlot: 'after_dinner',
      glucoseMgDl: 141,
    };
    const results = await Promise.all([
      withCsrf(patient.agent, 'put', `/api/readings/${created.body.id}`, patient.csrfToken).send(
        firstUpdate,
      ),
      withCsrf(patient.agent, 'put', `/api/readings/${created.body.id}`, patient.csrfToken).send(
        secondUpdate,
      ),
    ]);

    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(results[0]?.body).toEqual({ id: created.body.id, ...firstUpdate });
    expect(results[1]?.body).toEqual({ id: created.body.id, ...secondUpdate });
    const stored = await pool.query<{
      reading_date: string;
      time_slot: string;
      glucose_mg_dl: number;
    }>('SELECT reading_date, time_slot, glucose_mg_dl FROM glucose_readings WHERE id = $1', [
      created.body.id,
    ]);
    expect(stored.rowCount).toBe(1);
    expect([
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 121 },
      { readingDate: '2026-03-19', timeSlot: 'after_dinner', glucoseMgDl: 141 },
    ]).toContainEqual({
      readingDate: stored.rows[0]?.reading_date,
      timeSlot: stored.rows[0]?.time_slot,
      glucoseMgDl: stored.rows[0]?.glucose_mg_dl,
    });
  });

  it('keeps a complete update before a later delete, and rejects updates after delete', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const first = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });
    const second = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 121,
    });

    const updated = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${first.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 155,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.glucoseMgDl).toBe(155);

    const deletedAfterUpdate = await withCsrf(
      patient.agent,
      'delete',
      `/api/readings/${first.body.id}`,
      patient.csrfToken,
    ).send();
    expect(deletedAfterUpdate.status).toBe(204);

    const deletedFirst = await withCsrf(
      patient.agent,
      'delete',
      `/api/readings/${second.body.id}`,
      patient.csrfToken,
    ).send();
    expect(deletedFirst.status).toBe(204);

    const updateAfterDelete = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${second.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 160,
    });
    expect(updateAfterDelete.status).toBe(404);
    expect(updateAfterDelete.body.error.code).toBe('NOT_FOUND');
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(0);
  });

  it('does not restore a reading after update and delete races', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const created = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });

    const [updated, deleted] = await Promise.all([
      withCsrf(patient.agent, 'put', `/api/readings/${created.body.id}`, patient.csrfToken).send({
        readingDate: '2026-03-20',
        timeSlot: 'morning_fasting',
        glucoseMgDl: 155,
      }),
      withCsrf(
        patient.agent,
        'delete',
        `/api/readings/${created.body.id}`,
        patient.csrfToken,
      ).send(),
    ]);

    expect([200, 404]).toContain(updated.status);
    expect(deleted.status).toBe(204);
    expect(updated.status).not.toBe(500);
    expect(deleted.status).not.toBe(500);
    expect(updated.status === 200 || updated.body.error.code === 'NOT_FOUND').toBe(true);
    if (updated.status === 200) {
      expect(updated.body).toEqual({
        id: created.body.id,
        readingDate: '2026-03-20',
        timeSlot: 'morning_fasting',
        glucoseMgDl: 155,
      });
    }
    expect(
      (await pool.query('SELECT id FROM glucose_readings WHERE id = $1', [created.body.id]))
        .rowCount,
    ).toBe(0);

    const afterDelete = await withCsrf(
      patient.agent,
      'put',
      `/api/readings/${created.body.id}`,
      patient.csrfToken,
    ).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 160,
    });
    expect(afterDelete.status).toBe(404);
  });

  it('lets only one concurrent update occupy a destination slot', async () => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const first = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 101,
    });
    const second = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-20',
      timeSlot: 'after_breakfast',
      glucoseMgDl: 111,
    });

    const payload = {
      readingDate: '2026-03-20',
      timeSlot: 'after_lunch',
      glucoseMgDl: 121,
    };
    const results = await Promise.all([
      withCsrf(patient.agent, 'put', `/api/readings/${first.body.id}`, patient.csrfToken).send(
        payload,
      ),
      withCsrf(patient.agent, 'put', `/api/readings/${second.body.id}`, patient.csrfToken).send(
        payload,
      ),
    ]);
    const statuses = results.map((result) => result.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(
      (
        await pool.query(
          `SELECT id FROM glucose_readings WHERE time_slot = 'after_lunch' AND reading_date = '2026-03-20'`,
        )
      ).rowCount,
    ).toBe(1);
  });

  it('returns 503 without leaking details when the database is unavailable', async () => {
    const live = await createReadingsContext();
    const agent = request.agent(live.app);
    const anonymous = await bootstrapAnonymousCsrf(agent);
    await withCsrf(agent, 'post', '/api/auth/register', anonymous).send({
      name: 'Asha',
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const login = await withCsrf(agent, 'post', '/api/auth/login', anonymous).send({
      email: 'asha@example.com',
      password: 'correct horse',
    });
    const sessionCookie = setCookieHeaders(login)
      .find((value) => value.startsWith('sweety.sid='))
      ?.split(';')[0];
    expect(sessionCookie).toBeDefined();

    const unavailablePool = createPool({
      connectionString: 'postgresql://sweety_test:local-test-only@127.0.0.1:1/sweety_unavailable',
      connectionTimeoutMillis: 300,
    });
    const unavailableApp = createApp({
      auth: createAuthRuntime({ pool: unavailablePool, config: loadConfig() }),
    });

    try {
      const response = await request(unavailableApp)
        .get('/api/readings')
        .set('Cookie', sessionCookie ?? '');
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(response.body)).not.toMatch(/ECONNREFUSED|glucose_readings|sql/i);
    } finally {
      await closePool(unavailablePool);
    }
  });
});
