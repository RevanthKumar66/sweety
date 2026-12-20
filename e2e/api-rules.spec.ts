import { expect, test } from '@playwright/test';
import {
  ORIGIN,
  createReadingViaApi,
  loginViaApi,
  createFixtureAccount,
  removeE2eAccounts,
  shiftDate,
  todayInKolkata,
  uniqueEmail,
} from './support';

test.afterAll(async () => {
  await removeE2eAccounts();
});

test('rejects invalid readings, future dates, and concurrent duplicate slots', async ({
  playwright,
}) => {
  const api = await playwright.request.newContext({ baseURL: ORIGIN });
  const email = uniqueEmail('rules');
  await createFixtureAccount(email, 'Rule Example');
  const token = await loginViaApi(api, email);
  const today = todayInKolkata();
  const headers = { 'X-CSRF-Token': token, Origin: ORIGIN };

  for (const glucoseMgDl of [39, 601, 100.5]) {
    const response = await api.post('/api/readings', {
      headers,
      data: { readingDate: today, timeSlot: 'morning_fasting', glucoseMgDl },
    });
    expect(response.status()).toBe(400);
  }

  const future = await api.post('/api/readings', {
    headers,
    data: { readingDate: shiftDate(today, 1), timeSlot: 'morning_fasting', glucoseMgDl: 100 },
  });
  expect(future.status()).toBe(400);

  const invalidSlot = await api.post('/api/readings', {
    headers,
    data: { readingDate: today, timeSlot: 'midnight', glucoseMgDl: 100 },
  });
  expect(invalidSlot.status()).toBe(400);

  for (const glucoseMgDl of [40, 600]) {
    const response = await api.post('/api/readings', {
      headers,
      data: {
        readingDate: shiftDate(today, -3),
        timeSlot: glucoseMgDl === 40 ? 'morning_fasting' : 'after_dinner',
        glucoseMgDl,
      },
    });
    expect(response.status()).toBe(201);
  }

  const concurrent = await Promise.all(
    [120, 121, 122].map((glucoseMgDl) =>
      api.post('/api/readings', {
        headers,
        data: { readingDate: today, timeSlot: 'after_lunch', glucoseMgDl },
      }),
    ),
  );
  const statuses = concurrent.map((response) => response.status()).sort();
  expect(statuses).toEqual([201, 409, 409]);

  const created = concurrent.find((response) => response.status() === 201);
  const createdBody = (await created?.json()) as { id: string };
  const unchangedSlot = await api.put(`/api/readings/${createdBody.id}`, {
    headers,
    data: { readingDate: today, timeSlot: 'after_lunch', glucoseMgDl: 130 },
  });
  expect(unchangedSlot.status()).toBe(200);
  expect(await unchangedSlot.json()).toMatchObject({ glucoseMgDl: 130, timeSlot: 'after_lunch' });

  const withoutCsrf = await api.post('/api/readings', {
    headers: { Origin: ORIGIN },
    data: { readingDate: today, timeSlot: 'after_dinner', glucoseMgDl: 100 },
  });
  expect(withoutCsrf.status()).toBe(403);

  const foreignOrigin = await api.post('/api/readings', {
    headers: { 'X-CSRF-Token': token, Origin: 'https://untrusted.example' },
    data: { readingDate: today, timeSlot: 'after_dinner', glucoseMgDl: 100 },
  });
  expect(foreignOrigin.status()).toBe(403);

  await api.dispose();
});

test('calculates report boundaries, leap-year months, and empty periods', async ({
  playwright,
}) => {
  const api = await playwright.request.newContext({ baseURL: ORIGIN });
  const email = uniqueEmail('boundaries');
  await createFixtureAccount(email, 'Boundary Example');
  const token = await loginViaApi(api, email);

  const empty = await api.get('/api/reports/daily?date=2023-06-15');
  expect(await empty.json()).toMatchObject({
    count: 0,
    highest: null,
    lowest: null,
    average: null,
  });

  const fixtures = [
    { readingDate: '2024-02-01', timeSlot: 'morning_fasting', glucoseMgDl: 100 },
    { readingDate: '2024-02-29', timeSlot: 'morning_fasting', glucoseMgDl: 101 },
    { readingDate: '2024-02-29', timeSlot: 'after_breakfast', glucoseMgDl: 102 },
    { readingDate: '2024-03-01', timeSlot: 'morning_fasting', glucoseMgDl: 500 },
    { readingDate: '2023-12-31', timeSlot: 'after_dinner', glucoseMgDl: 80 },
    { readingDate: '2024-01-01', timeSlot: 'morning_fasting', glucoseMgDl: 400 },
  ];
  for (const fixture of fixtures) {
    await createReadingViaApi(api, token, fixture);
  }

  const leap = await api.get('/api/reports/monthly?date=2024-03-10');
  const leapBody = (await leap.json()) as {
    from: string;
    to: string;
    count: number;
    highest: number;
    lowest: number;
    average: string;
    items: Array<{ glucoseMgDl: number }>;
  };
  expect(leapBody).toMatchObject({
    from: '2024-02-01',
    to: '2024-02-29',
    count: 3,
    highest: 102,
    lowest: 100,
    average: '101.0',
  });
  expect(leapBody.items.map((item) => item.glucoseMgDl)).not.toContain(0);

  const yearBoundary = await api.get('/api/reports/monthly?date=2024-01-15');
  expect(await yearBoundary.json()).toMatchObject({
    from: '2023-12-01',
    to: '2023-12-31',
    count: 1,
    highest: 80,
    lowest: 80,
    average: '80.0',
  });

  const monthToDate = await api.get('/api/reports/month-to-date?date=2024-02-29');
  expect(await monthToDate.json()).toMatchObject({
    from: '2024-02-01',
    to: '2024-02-29',
    count: 3,
    average: '101.0',
  });

  for (const [index, glucoseMgDl] of [100, 101, 101].entries()) {
    await createReadingViaApi(api, token, {
      readingDate: '2024-05-02',
      timeSlot: ['morning_fasting', 'after_breakfast', 'after_lunch'][index] ?? 'after_dinner',
      glucoseMgDl,
    });
  }
  const rounded = await api.get('/api/reports/daily?date=2024-05-02');
  expect(await rounded.json()).toMatchObject({ count: 3, average: '100.7' });

  await api.dispose();
});

test('rejects requests that use an invalid session cookie', async ({ playwright }) => {
  const api = await playwright.request.newContext({
    baseURL: ORIGIN,
    extraHTTPHeaders: { Cookie: 'sweety.sid=invalid-session-value' },
  });
  const response = await api.get('/api/auth/me');
  expect(response.status()).toBe(401);
  const readings = await api.get('/api/readings');
  expect(readings.status()).toBe(401);
  await api.dispose();
});

test('paginates reading history', async ({ playwright, page }) => {
  const api = await playwright.request.newContext({ baseURL: ORIGIN });
  const email = uniqueEmail('pages');
  await createFixtureAccount(email, 'Page Example');
  const token = await loginViaApi(api, email);
  const today = todayInKolkata();
  const slots = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
  for (let day = 1; day <= 6; day += 1) {
    for (const timeSlot of slots) {
      await createReadingViaApi(api, token, {
        readingDate: shiftDate(today, -day),
        timeSlot,
        glucoseMgDl: 100 + day,
      });
    }
  }

  const first = await api.get('/api/readings?page=1&pageSize=20');
  expect(await first.json()).toMatchObject({ totalItems: 24, totalPages: 2, page: 1 });
  const second = await api.get('/api/readings?page=2&pageSize=20');
  const secondBody = (await second.json()) as { items: unknown[] };
  expect(secondBody.items).toHaveLength(4);

  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('fictional-e2e-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.goto('/readings');
  await expect(page.getByText('Showing 1–20 of 24 readings')).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Showing 21–24 of 24 readings')).toBeVisible();
  await api.dispose();
});
