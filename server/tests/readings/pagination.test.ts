import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { withRepeatableRead } from '../../src/db/pool.js';
import { countOwnedReadings, listOwnedReadings } from '../../src/readings/queries.js';
import { createReadingsContext, signInPatient } from '../helpers/readings-app.js';
import { closeTestPool, getTestPool, resetTestData } from '../helpers/test-db.js';

const SLOTS = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'] as const;

async function insertOwnedReadings(userId: string, count: number): Promise<void> {
  const pool = await getTestPool();
  for (let index = 0; index < count; index += 1) {
    const day = String((index % 28) + 1).padStart(2, '0');
    const monthDay = `2026-01-${day}`;
    const slot = SLOTS[Math.floor(index / 28) % SLOTS.length] ?? 'morning_fasting';
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, $2, $3, $4)`,
      [userId, monthDay, slot, 100 + (index % 20)],
    );
  }
}

describe('reading list pagination and filters', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('returns empty totals and default pagination for a patient with no readings', async () => {
    const { app } = await createReadingsContext();
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await patient.agent.get('/api/readings');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      items: [],
      page: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 0,
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('paginates 21 readings and keeps accurate totals on an out-of-range page', async () => {
    const { app } = await createReadingsContext();
    const patient = await signInPatient(app, 'asha@example.com');
    await insertOwnedReadings(patient.userId, 21);

    const first = await patient.agent.get('/api/readings');
    const second = await patient.agent.get('/api/readings?page=2');
    const beyond = await patient.agent.get('/api/readings?page=3');
    expect(first.body.items).toHaveLength(20);
    expect(first.body.totalItems).toBe(21);
    expect(first.body.totalPages).toBe(2);
    expect(second.body.items).toHaveLength(1);
    expect(beyond.status).toBe(200);
    expect(beyond.body.items).toEqual([]);
    expect(beyond.body.page).toBe(3);
    expect(beyond.body.totalItems).toBe(21);
    expect(beyond.body.totalPages).toBe(2);
  });

  it('orders by newest date, canonical slot order, then id', async () => {
    const { app, pool } = await createReadingsContext();
    const patient = await signInPatient(app, 'asha@example.com');
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES
         ($1, '2026-03-19', 'after_dinner', 120),
         ($1, '2026-03-20', 'after_lunch', 130),
         ($1, '2026-03-20', 'morning_fasting', 110),
         ($1, '2026-03-20', 'after_breakfast', 115)`,
      [patient.userId],
    );

    const response = await patient.agent.get('/api/readings');
    expect(
      response.body.items.map((item: { readingDate: string; timeSlot: string }) => [
        item.readingDate,
        item.timeSlot,
      ]),
    ).toEqual([
      ['2026-03-20', 'morning_fasting'],
      ['2026-03-20', 'after_breakfast'],
      ['2026-03-20', 'after_lunch'],
      ['2026-03-19', 'after_dinner'],
    ]);
  });

  it('applies inclusive date and slot filters to items and totals', async () => {
    const { app, pool } = await createReadingsContext();
    const asha = await signInPatient(app, 'asha@example.com');
    const mira = await signInPatient(app, 'mira@example.com');
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES
         ($1, '2026-03-18', 'after_lunch', 120),
         ($1, '2026-03-19', 'after_lunch', 121),
         ($1, '2026-03-20', 'morning_fasting', 110),
         ($2, '2026-03-19', 'after_lunch', 199)`,
      [asha.userId, mira.userId],
    );

    const ranged = await asha.agent.get('/api/readings?from=2026-03-19&to=2026-03-20');
    const slotted = await asha.agent.get('/api/readings?timeSlot=after_lunch');
    const combined = await asha.agent.get(
      '/api/readings?from=2026-03-19&to=2026-03-19&timeSlot=after_lunch',
    );
    const empty = await asha.agent.get('/api/readings?from=2026-03-21&to=2026-03-21');
    expect(ranged.body.totalItems).toBe(2);
    expect(ranged.body.items.map((item: { readingDate: string }) => item.readingDate)).toEqual([
      '2026-03-20',
      '2026-03-19',
    ]);
    expect(slotted.body.totalItems).toBe(2);
    expect(combined.body.totalItems).toBe(1);
    expect(combined.body.items[0].glucoseMgDl).toBe(121);
    expect(empty.body).toMatchObject({ items: [], totalItems: 0, totalPages: 0 });
  });

  it('supports one-sided inclusive date filters with owner-scoped totals', async () => {
    const { app, pool } = await createReadingsContext();
    const asha = await signInPatient(app, 'asha@example.com');
    const mira = await signInPatient(app, 'mira@example.com');
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES
         ($1, '2026-03-18', 'morning_fasting', 108),
         ($1, '2026-03-19', 'after_lunch', 121),
         ($1, '2026-03-20', 'after_dinner', 140),
         ($2, '2026-03-19', 'after_lunch', 199)`,
      [asha.userId, mira.userId],
    );

    const fromOnly = await asha.agent.get('/api/readings?from=2026-03-19');
    const toOnly = await asha.agent.get('/api/readings?to=2026-03-19');
    expect(fromOnly.status).toBe(200);
    expect(fromOnly.body.totalItems).toBe(2);
    expect(fromOnly.body.items.map((item: { readingDate: string }) => item.readingDate)).toEqual([
      '2026-03-20',
      '2026-03-19',
    ]);
    expect(toOnly.status).toBe(200);
    expect(toOnly.body.totalItems).toBe(2);
    expect(toOnly.body.items.map((item: { readingDate: string }) => item.readingDate)).toEqual([
      '2026-03-19',
      '2026-03-18',
    ]);
    expect(
      [...fromOnly.body.items, ...toOnly.body.items].every(
        (item: { glucoseMgDl: number }) => item.glucoseMgDl !== 199,
      ),
    ).toBe(true);
  });

  it('keeps list items and totals on one repeatable-read snapshot', async () => {
    const { app, pool } = await createReadingsContext();
    const asha = await signInPatient(app, 'asha@example.com');
    await pool.query(
      `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
       VALUES ($1, '2026-03-20', 'morning_fasting', 110)`,
      [asha.userId],
    );

    const snapshot = await withRepeatableRead(pool, async (client) => {
      const totalItems = await countOwnedReadings(client, { userId: asha.userId });
      await pool.query(
        `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
         VALUES ($1, '2026-03-20', 'after_lunch', 130)`,
        [asha.userId],
      );
      const items = await listOwnedReadings(client, {
        userId: asha.userId,
        limit: 20,
        offset: 0,
      });
      return { totalItems, items };
    });

    expect(snapshot.totalItems).toBe(1);
    expect(snapshot.items).toHaveLength(1);
    const later = await countOwnedReadings(pool, { userId: asha.userId });
    expect(later).toBe(2);
  });

  it.each([
    '/api/readings?page=0',
    '/api/readings?page=1.5',
    '/api/readings?pageSize=0',
    '/api/readings?pageSize=51',
    '/api/readings?page=',
    '/api/readings?page=9007199254740993',
    '/api/readings?pageSize=9007199254740993',
    '/api/readings?page=9007199254740991&pageSize=50',
    '/api/readings?page=18014398509481984&pageSize=50',
    '/api/readings?from=2026-03-20&to=2026-03-19',
    '/api/readings?timeSlot=After%20lunch',
    '/api/readings?from=2026-02-29',
    '/api/readings?page=1&page=2',
  ])('rejects invalid list query %s', async (path) => {
    const { app } = await createReadingsContext();
    const patient = await signInPatient(app, 'asha@example.com');
    const response = await patient.agent.get(path);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
