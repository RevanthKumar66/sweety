import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { withCsrf } from '../helpers/auth-app.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, resetTestData } from '../helpers/test-db.js';

describe('reading validation', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it.each([
    [{ readingDate: '2026-03-20', timeSlot: 'after_lunch' }, 'Value is required.'],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: null },
      'Value is required.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: '' },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: '112' },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 120.5 },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: false },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: [112] },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 39 },
      'Value must be a whole number between 40 and 600.',
    ],
    [
      { readingDate: '2026-03-20', timeSlot: 'after_lunch', glucoseMgDl: 601 },
      'Value must be a whole number between 40 and 600.',
    ],
  ])('rejects invalid glucose payloads %#', async (body, message) => {
    const { app, pool } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send(
      body,
    );
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(message);
    expect((await pool.query('SELECT id FROM glucose_readings')).rowCount).toBe(0);
  });

  it.each(['2026-02-29', '2026-04-31', '2026-13-01', '2026-03-01T00:00:00Z', '20-03-2026'])(
    'rejects invalid reading date %s',
    async (readingDate) => {
      const { app } = await createReadingsContext({
        now: () => new Date('2026-03-20T10:00:00.000Z'),
      });
      const patient = await signInPatient(app, 'asha@example.com');
      const response = await withCsrf(
        patient.agent,
        'post',
        '/api/readings',
        patient.csrfToken,
      ).send({
        readingDate,
        timeSlot: 'morning_fasting',
        glucoseMgDl: 110,
      });
      expect(response.status).toBe(400);
      expect(response.body.error.fields.readingDate).toBe('Enter a valid date.');
    },
  );

  it('rejects a future date at the Asia/Kolkata midnight boundary', async () => {
    const current = { value: new Date('2026-03-20T18:29:59.000Z') };
    const { app } = await createReadingsContext({ now: () => current.value });
    const patient = await signInPatient(app, 'asha@example.com');

    const before = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-21',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 110,
    });
    expect(before.status).toBe(400);
    expect(before.body.error.message).toBe('Date cannot be in the future.');

    current.value = new Date('2026-03-20T18:30:00.000Z');
    const after = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send({
      readingDate: '2026-03-21',
      timeSlot: 'morning_fasting',
      glucoseMgDl: 110,
    });
    expect(after.status).toBe(201);
  });

  it('rejects unsupported slots and display labels', async () => {
    const { app } = await createReadingsContext({
      now: () => new Date('2026-03-20T10:00:00.000Z'),
    });
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await withCsrf(patient.agent, 'post', '/api/readings', patient.csrfToken).send(
      {
        readingDate: '2026-03-20',
        timeSlot: 'After lunch',
        glucoseMgDl: 110,
      },
    );
    expect(response.status).toBe(400);
    expect(response.body.error.fields.timeSlot).toBe('Select a valid time slot.');
  });
});
