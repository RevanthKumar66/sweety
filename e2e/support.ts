import { readFileSync, existsSync } from 'node:fs';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { Client } from 'pg';
import bcrypt from 'bcrypt';

export const PASSWORD = 'fictional-e2e-password';
const EMAIL_PREFIX = 'sweety.e2e.';
export const ORIGIN = 'http://localhost:5175';

export function uniqueEmail(label: string): string {
  return `${EMAIL_PREFIX}${label}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}@example.com`;
}

export function todayInKolkata(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function readEnvFile(): Record<string, string> {
  const values: Record<string, string> = {};
  if (!existsSync('.env')) return values;
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index > 0) values[trimmed.slice(0, index).trim()] = trimmed.slice(index + 1).trim();
  }
  return values;
}

export async function currentCsrf(request: APIRequestContext): Promise<string> {
  const response = await request.get('/api/auth/csrf');
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { csrfToken: string };
  return body.csrfToken;
}

async function withTestDatabase<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const file = readEnvFile();
  const testUrl = process.env.TEST_DATABASE_URL || file.TEST_DATABASE_URL;
  const developmentUrl = file.DATABASE_URL;
  if (!testUrl) throw new Error('TEST_DATABASE_URL is required for browser-test fixtures.');

  const target = new URL(testUrl);
  if (decodeURIComponent(target.pathname.replace(/^\//, '')) !== 'sweety_test') {
    throw new Error('Browser-test fixtures require the isolated database named sweety_test.');
  }
  if (developmentUrl) {
    const development = new URL(developmentUrl);
    if (
      development.hostname.toLowerCase() === target.hostname.toLowerCase() &&
      (development.port || '5432') === (target.port || '5432') &&
      development.pathname === target.pathname
    ) {
      throw new Error(
        'Browser-test fixtures refused because the development and test databases match.',
      );
    }
  }

  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    const identity = await client.query<{ current_database: string; current_user: string }>(
      'SELECT current_database(), current_user',
    );
    const row = identity.rows[0];
    if (
      !row ||
      row.current_database !== 'sweety_test' ||
      row.current_user !== decodeURIComponent(target.username)
    ) {
      throw new Error(
        'Browser-test fixtures refused because the connected database identity differs.',
      );
    }
    return await work(client);
  } finally {
    await client.end();
  }
}

let fixturePasswordHash: Promise<string> | undefined;

/** Creates a fictional account directly in the isolated test database. */
export async function createFixtureAccount(email: string, name: string): Promise<void> {
  fixturePasswordHash ??= bcrypt.hash(PASSWORD, 4);
  const passwordHash = await fixturePasswordHash;
  await withTestDatabase(async (client) => {
    await client.query('INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)', [
      name,
      email,
      passwordHash,
    ]);
  });
}

export async function loginViaApi(request: APIRequestContext, email: string): Promise<string> {
  const token = await currentCsrf(request);
  const response = await request.post('/api/auth/login', {
    headers: { 'X-CSRF-Token': token, Origin: ORIGIN },
    data: { email, password: PASSWORD },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { csrfToken: string };
  return body.csrfToken;
}

export async function createReadingViaApi(
  request: APIRequestContext,
  token: string,
  reading: { readingDate: string; timeSlot: string; glucoseMgDl: number; userId?: string },
): Promise<{ id: string }> {
  const response = await request.post('/api/readings', {
    headers: { 'X-CSRF-Token': token, Origin: ORIGIN },
    data: reading,
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as { id: string };
}

export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
}

export async function openAddReading(page: Page, slot?: string): Promise<void> {
  if (page.url().endsWith('/') || new URL(page.url()).pathname === '/') {
    const label = slot ? `Add ${slot} reading` : /^Add .+ reading$/;
    const slotLink = page.getByRole('link', { name: label }).filter({ visible: true });
    if ((await slotLink.count()) > 0) {
      await slotLink.first().click();
      await expect(page.getByRole('heading', { name: 'Add reading' })).toBeVisible();
      return;
    }
  }
  await page.goto('/readings/new');
  await expect(page.getByRole('heading', { name: 'Add reading' })).toBeVisible();
}

export async function addReading(
  page: Page,
  slot: string,
  value: string,
  date?: string,
): Promise<void> {
  await openAddReading(page, slot);
  if (date) {
    await page.getByLabel('Date', { exact: true }).fill(date);
  }
  await page.getByRole('radio', { name: new RegExp(slot.replace(/[()]/g, '\\$&')) }).check();
  await page.getByLabel('Glucose value').fill(value);
  await page.getByRole('button', { name: 'Save reading' }).click();
  await expect(page.getByText('Reading saved.')).toBeVisible();
}

export async function removeE2eAccounts(): Promise<void> {
  await withTestDatabase(async (client) => {
    await client.query('DELETE FROM users WHERE email LIKE $1', [`${EMAIL_PREFIX}%@example.com`]);
  });
}
