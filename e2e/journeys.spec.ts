import { expect, test, type Page } from '@playwright/test';
import {
  ORIGIN,
  PASSWORD,
  addReading,
  createReadingViaApi,
  createFixtureAccount,
  currentCsrf,
  loginViaApi,
  openAddReading,
  removeE2eAccounts,
  shiftDate,
  signIn,
  todayInKolkata,
  uniqueEmail,
} from './support';

test.afterAll(async () => {
  await removeE2eAccounts();
});

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function prepareAccount(page: Page, label: string, name: string): Promise<string> {
  const email = uniqueEmail(label);
  await createFixtureAccount(email, name);
  await signIn(page, email);
  return email;
}

test('registers a fictional account and signs in', async ({ page }) => {
  const errors = trackPageErrors(page);
  const email = uniqueEmail('register');

  await page.goto('/register');
  await page.getByLabel('Name').fill('Asha Example');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.goto('/register');
  await page.getByLabel('Name').fill('Asha Example');
  await page.getByLabel('Email address').fill(email.toUpperCase());
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('An account with this email already exists.')).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Invalid email or password.')).toBeVisible();

  await signIn(page, email);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('adds readings for different slots and shows them on Overview', async ({ page }) => {
  const errors = trackPageErrors(page);
  await prepareAccount(page, 'slots', 'Mira Example');

  await addReading(page, 'Morning (fasting)', '120');
  await expect(page.getByText('120').first()).toBeVisible();
  await addReading(page, 'After breakfast', '212');
  await addReading(page, 'After lunch', '104');
  await addReading(page, 'After dinner', '304');

  await page.goto('/');
  const readings = page.getByRole('region', { name: 'Today’s readings' });
  await expect(readings.getByText('Morning (fasting)')).toBeVisible();
  await expect(readings.getByText('After breakfast')).toBeVisible();
  await expect(readings.getByText('After lunch')).toBeVisible();
  await expect(readings.getByText('After dinner')).toBeVisible();
  await expect(page.getByText('4 of 4 recorded')).toBeVisible();

  const summary = page.getByRole('region', { name: 'Today’s summary' });
  await expect(summary.getByText('185.0')).toBeVisible();
  await expect(summary.getByText('304')).toBeVisible();
  await expect(summary.getByText('104')).toBeVisible();
  expect(errors).toEqual([]);
});

test('prevents a duplicate slot and shows the completed-day form', async ({ page }) => {
  await prepareAccount(page, 'duplicate', 'Dev Example');
  await addReading(page, 'Morning (fasting)', '110');

  await openAddReading(page);
  const morning = page.getByRole('radio', { name: /Morning \(fasting\)/ });
  await expect(morning).toBeDisabled();
  await expect(page.getByText('Already recorded')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();

  await addReading(page, 'After breakfast', '130');
  await addReading(page, 'After lunch', '140');
  await addReading(page, 'After dinner', '150');

  await page.goto('/readings/new');
  await expect(
    page.getByText(
      'All four slots are recorded for this date. Choose another date or edit a reading.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('list', { name: 'Recorded time slots' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save reading' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Edit Morning (fasting) reading' })).toBeVisible();
});

test('edits a reading and deletes another after confirmation', async ({ page }) => {
  await prepareAccount(page, 'edit', 'Noor Example');
  await addReading(page, 'Morning (fasting)', '115');
  await addReading(page, 'After lunch', '145');

  await page.goto('/readings');
  await page
    .getByRole('link', { name: /Edit Morning \(fasting\) reading/ })
    .filter({ visible: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Edit reading' })).toBeVisible();
  await page.getByLabel('Glucose value').fill('125');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();

  await page.goto('/readings');
  const edited = page.getByRole('row').filter({ hasText: 'Morning (fasting)' });
  await expect(edited.getByText('125')).toBeVisible();

  await page
    .getByRole('button', { name: /Delete After lunch reading/ })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Delete this reading?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'After lunch' })).toBeVisible();

  await page
    .getByRole('button', { name: /Delete After lunch reading/ })
    .filter({ visible: true })
    .click();
  await dialog.getByRole('button', { name: 'Delete reading' }).click();
  await expect(page.getByText('Reading deleted.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'After lunch' })).toHaveCount(0);
});

test('shows calculated daily, month-to-date, and previous-month reports', async ({ page }) => {
  await prepareAccount(page, 'reports', 'Ira Example');
  const token = await currentCsrf(page.request);
  const today = todayInKolkata();
  const previousMonth = `${today.slice(0, 7)}-01`;
  const previousMonthDate = shiftDate(previousMonth, -1);

  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 120,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'after_breakfast',
    glucoseMgDl: 212,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'after_lunch',
    glucoseMgDl: 104,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'after_dinner',
    glucoseMgDl: 304,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: previousMonthDate,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 90,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: previousMonthDate,
    timeSlot: 'after_lunch',
    glucoseMgDl: 101,
  });

  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  const daily = await page.request.get(`/api/reports/daily?date=${today}`);
  expect(daily.status()).toBe(200);
  expect(await daily.json()).toMatchObject({
    count: 4,
    highest: 304,
    lowest: 104,
    average: '185.0',
  });
  await expect(page.getByText('185.0').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /Daily glucose values/ })).toBeVisible();

  await page.getByRole('button', { name: 'Month to date' }).click();
  const monthToDate = await page.request.get(`/api/reports/month-to-date?date=${today}`);
  const monthBody = (await monthToDate.json()) as { count: number; from: string; to: string };
  expect(monthBody.from).toBe(`${today.slice(0, 7)}-01`);
  expect(monthBody.to).toBe(today);
  expect(monthBody.count).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole('region', { name: 'Recorded values over the period' })).toBeVisible();

  await page.getByRole('button', { name: 'Previous month' }).click();
  const monthly = await page.request.get(`/api/reports/monthly?date=${today}`);
  expect(await monthly.json()).toMatchObject({
    from: `${previousMonthDate.slice(0, 7)}-01`,
    to: previousMonthDate,
    count: 2,
    highest: 101,
    lowest: 90,
    average: '95.5',
  });
  await expect(page.getByText('95.5').first()).toBeVisible();
});

test('filters reading history by date range and time slot', async ({ page }) => {
  await prepareAccount(page, 'filters', 'Leela Example');
  const token = await currentCsrf(page.request);
  const today = todayInKolkata();
  const earlier = shiftDate(today, -10);

  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 111,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: today,
    timeSlot: 'after_dinner',
    glucoseMgDl: 166,
  });
  await createReadingViaApi(page.request, token, {
    readingDate: earlier,
    timeSlot: 'after_lunch',
    glucoseMgDl: 133,
  });

  await page.goto('/readings');
  await expect(page.getByText('Showing 1–3 of 3 readings')).toBeVisible();

  await page.getByLabel('From', { exact: true }).fill(earlier);
  await page.getByLabel('To', { exact: true }).fill(earlier);
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Showing 1–1 of 1 reading')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'After lunch' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('combobox', { name: 'Time slot' }).click();
  await page.getByRole('option', { name: 'After dinner' }).click();
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('Showing 1–1 of 1 reading')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '166' })).toBeVisible();

  await page.getByLabel('From', { exact: true }).fill(shiftDate(today, -40));
  await page.getByLabel('To', { exact: true }).fill(shiftDate(today, -30));
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('No matching readings')).toBeVisible();
});

test('protects application routes and ends the session on sign out', async ({ page }) => {
  await page.goto('/readings');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.goto('/reports');
  await expect(page).toHaveURL(/\/login/);

  const anonymous = await page.request.get('/api/readings');
  expect(anonymous.status()).toBe(401);

  await prepareAccount(page, 'logout', 'Ravi Example');
  await page.getByRole('button', { name: /Account menu for/ }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  const afterLogout = await page.request.get('/api/readings');
  expect(afterLogout.status()).toBe(401);
  await page.goto('/reports');
  await expect(page).toHaveURL(/\/login/);
});

test('changes the password and requires the new password', async ({ page }) => {
  const email = await prepareAccount(page, 'password', 'Sana Example');
  await page.getByRole('button', { name: /Account menu for/ }).click();
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByLabel('Current password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('New password', { exact: true }).fill('replacement-e2e-password');
  await page.getByLabel('Confirm new password', { exact: true }).fill('replacement-e2e-password');
  await page
    .getByRole('dialog', { name: 'Change password' })
    .getByRole('button', { name: 'Change password', exact: true })
    .click();
  await expect(page.getByText('Password changed. Sign in with your new password.')).toBeVisible();

  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Invalid email or password.')).toBeVisible();

  await signIn(page, email, 'replacement-e2e-password');
});

test('keeps one patient’s readings and reports separate from another patient', async ({
  browser,
  playwright,
}) => {
  const emailA = uniqueEmail('owner-a');
  const emailB = uniqueEmail('owner-b');
  const apiA = await playwright.request.newContext({ baseURL: ORIGIN });
  const apiB = await playwright.request.newContext({ baseURL: ORIGIN });
  await createFixtureAccount(emailA, 'Patient A');
  await createFixtureAccount(emailB, 'Patient B');
  const tokenA = await loginViaApi(apiA, emailA);
  const tokenB = await loginViaApi(apiB, emailB);
  const today = todayInKolkata();

  const readingA = await createReadingViaApi(apiA, tokenA, {
    readingDate: today,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 101,
  });
  const readingB = await createReadingViaApi(apiB, tokenB, {
    readingDate: today,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 222,
    userId: '1',
  });

  const listA = await apiA.get('/api/readings');
  const listBody = (await listA.json()) as { items: Array<{ id: string; glucoseMgDl: number }> };
  expect(listBody.items.map((item) => item.id)).toEqual([readingA.id]);

  expect((await apiA.get(`/api/readings/${readingB.id}`)).status()).toBe(404);
  const update = await apiA.put(`/api/readings/${readingB.id}`, {
    headers: { 'X-CSRF-Token': tokenA, Origin: ORIGIN },
    data: { readingDate: today, timeSlot: 'morning_fasting', glucoseMgDl: 300 },
  });
  expect(update.status()).toBe(404);
  const deletion = await apiA.delete(`/api/readings/${readingB.id}`, {
    headers: { 'X-CSRF-Token': tokenA, Origin: ORIGIN },
  });
  expect(deletion.status()).toBe(404);

  const unchanged = await apiB.get(`/api/readings/${readingB.id}`);
  expect(await unchanged.json()).toMatchObject({ glucoseMgDl: 222 });

  const reportA = await apiA.get(`/api/reports/daily?date=${today}`);
  expect(await reportA.json()).toMatchObject({ count: 1, highest: 101, lowest: 101 });
  const reportB = await apiB.get(`/api/reports/daily?date=${today}&userId=1`);
  expect(await reportB.json()).toMatchObject({ count: 1, highest: 222, lowest: 222 });

  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, emailA);
  await page.goto('/readings');
  await expect(page.getByRole('row').filter({ hasText: '101' })).toBeVisible();
  await expect(page.getByText('222')).toHaveCount(0);
  await page.goto(`/readings/${readingB.id}/edit`);
  await expect(page.getByText(/couldn.t|not found|no longer/i).first()).toBeVisible();

  await context.close();
  await apiA.dispose();
  await apiB.dispose();
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('uses bottom navigation and the contextual reading actions menu', async ({ page }) => {
    const errors = trackPageErrors(page);
    await prepareAccount(page, 'mobile', 'Kiran Example');
    await addReading(page, 'After breakfast', '118');

    const navigation = page.getByRole('navigation', { name: 'Primary mobile' });
    await expect(navigation).toBeVisible();
    await navigation.getByRole('link', { name: 'Readings' }).click();
    await expect(page.getByRole('heading', { name: 'Readings', exact: true })).toBeVisible();

    const trigger = page.getByRole('button', { name: /Actions for After breakfast reading/ });
    await trigger.click();
    const menu = page.getByRole('menu', { name: /Actions for After breakfast reading/ });
    await expect(menu).toBeVisible();
    await expect(
      menu.getByRole('menuitem', { name: /Edit After breakfast reading/ }),
    ).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { name: /Something went wrong/i })).toHaveCount(0);

    await trigger.focus();
    await trigger.press('Enter');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await navigation.getByRole('link', { name: 'Reports' }).click();
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
