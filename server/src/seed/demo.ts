import { loadConfig } from '../config/env.js';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import {
  addCalendarDays,
  firstDayOfMonth,
  firstDayOfPreviousMonth,
  kolkataCalendarDate,
} from '../calendar.js';
import { closePool, createPool, withClient } from '../db/pool.js';
import { databaseTargetsMatch, parseDatabaseUrl } from '../db/urls.js';
import { findUserByEmail } from '../auth/users.js';

export const DEMO_EMAIL = 'lina.demo@example.com';
export const DEMO_NAME = 'Lina Demo';

interface DemoReading {
  readingDate: string;
  timeSlot: 'morning_fasting' | 'after_breakfast' | 'after_lunch' | 'after_dinner';
  glucoseMgDl: number;
}

function assertDevelopmentSeedTarget(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo seed cannot run in production.');
  }
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Demo seed requires NODE_ENV=development.');
  }
  if (process.env.SWEETY_ALLOW_DEV_SEED !== '1') {
    throw new Error('Demo seed requires SWEETY_ALLOW_DEV_SEED=1.');
  }

  const config = loadConfig();
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to seed the development database.');
  }
  if (config.testDatabaseUrl && databaseTargetsMatch(config.databaseUrl, config.testDatabaseUrl)) {
    throw new Error('Demo seed must not use TEST_DATABASE_URL.');
  }

  const parsed = parseDatabaseUrl(config.databaseUrl);
  if (parsed.database === 'sweety_test') {
    throw new Error('Demo seed must not target the test database.');
  }

  return config.databaseUrl;
}

function demoReadings(today: string): DemoReading[] {
  const yesterday = addCalendarDays(today, -1);
  const monthStart = firstDayOfMonth(today);
  const previousMonthStart = firstDayOfPreviousMonth(today);
  const previousMonthMid = addCalendarDays(previousMonthStart, 14);

  const dates = [today, yesterday, monthStart, previousMonthStart, previousMonthMid].filter(
    (date, index, all) => date <= today && all.indexOf(date) === index,
  );

  const readings: DemoReading[] = [];
  for (const [index, date] of dates.entries()) {
    readings.push({
      readingDate: date,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 108 + index,
    });
    if (date === today || date === previousMonthMid) {
      readings.push({
        readingDate: date,
        timeSlot: 'after_lunch',
        glucoseMgDl: 132 + index,
      });
    }
  }
  return readings;
}

export async function seedDevelopmentDatabase(): Promise<{
  email: string;
  createdUser: boolean;
  insertedReadings: number;
}> {
  const databaseUrl = assertDevelopmentSeedTarget();
  const password = process.env.SWEETY_DEMO_PASSWORD ?? 'demo-password-only';
  if (password.length < 8) {
    throw new Error('SWEETY_DEMO_PASSWORD must be at least 8 characters.');
  }

  const config = loadConfig();
  const pool = createPool({ connectionString: databaseUrl, max: 1 });

  try {
    await withClient(pool, async (client) => {
      const identity = await client.query<{ current_database: string; current_user: string }>(
        'SELECT current_database() AS current_database, current_user AS current_user',
      );
      const expected = parseDatabaseUrl(databaseUrl);
      const row = identity.rows[0];
      if (
        !row ||
        row.current_database !== expected.database ||
        row.current_user !== expected.user
      ) {
        throw new Error('Connected database identity does not match DATABASE_URL.');
      }
    });

    const existing = await findUserByEmail(pool, DEMO_EMAIL);
    let userId: string;
    let createdUser = false;

    if (existing) {
      const matches = await verifyPassword(password, existing.passwordHash);
      if (!matches || existing.name !== DEMO_NAME) {
        throw new Error(
          'The demo email already belongs to an account that cannot be safely reused. Seed stopped.',
        );
      }
      userId = existing.id;
    } else {
      const passwordHash = await hashPassword(password, config.bcryptCost);
      const inserted = await pool.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [DEMO_NAME, DEMO_EMAIL, passwordHash],
      );
      const id = inserted.rows[0]?.id;
      if (!id) {
        throw new Error('Demo user insert did not return an id.');
      }
      userId = id;
      createdUser = true;
    }

    let insertedReadings = 0;
    for (const reading of demoReadings(kolkataCalendarDate())) {
      const result = await pool.query(
        `INSERT INTO glucose_readings (user_id, reading_date, time_slot, glucose_mg_dl)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, time_slot) DO NOTHING`,
        [userId, reading.readingDate, reading.timeSlot, reading.glucoseMgDl],
      );
      insertedReadings += result.rowCount ?? 0;
    }

    const authenticated = await findUserByEmail(pool, DEMO_EMAIL);
    if (!authenticated || !(await verifyPassword(password, authenticated.passwordHash))) {
      throw new Error('Seeded demo account could not be authenticated.');
    }

    return { email: DEMO_EMAIL, createdUser, insertedReadings };
  } finally {
    await closePool(pool);
  }
}
