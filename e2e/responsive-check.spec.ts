import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import {
  createFixtureAccount,
  loginViaApi,
  ORIGIN,
  createReadingViaApi,
  todayInKolkata,
  uniqueEmail,
} from './support';

const output = 'test-results/responsive';

test('checks enlarged text and zoom layouts', async ({ browser, playwright }) => {
  mkdirSync(output, { recursive: true });
  const api = await playwright.request.newContext({ baseURL: ORIGIN });
  const email = uniqueEmail('responsive');
  await createFixtureAccount(email, 'Demo Patient');
  const token = await loginViaApi(api, email);
  const today = todayInKolkata();
  await createReadingViaApi(api, token, {
    readingDate: today,
    timeSlot: 'morning_fasting',
    glucoseMgDl: 120,
  });
  await createReadingViaApi(api, token, {
    readingDate: today,
    timeSlot: 'after_breakfast',
    glucoseMgDl: 212,
  });
  const state = await api.storageState();

  const findings: string[] = [];
  for (const mode of ['default', 'zoom-200', 'text-200']) {
    const viewports: Array<[number, number]> = [
      [320, 640],
      [390, 844],
      [1280, 800],
    ];
    for (const [width, height] of viewports) {
      for (const path of ['/', '/readings', '/reports']) {
        const viewport =
          mode === 'zoom-200'
            ? { width: Math.round(width / 2), height: Math.round(height / 2) }
            : { width, height };
        const context = await browser.newContext({
          viewport,
          deviceScaleFactor: mode === 'zoom-200' ? 2 : 1,
          storageState: state,
        });
        const page = await context.newPage();
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        if (mode === 'text-200') {
          await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
        }
        const result = await page.evaluate(() => {
          const overflow =
            document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const overlaps: string[] = [];
          for (const row of document.querySelectorAll('.slot-row, .mobile-reading-main')) {
            if (!(row as HTMLElement).offsetParent) continue;
            const label = row.querySelector('.slot-row-label, .mobile-reading-slot');
            const value = row.querySelector('.slot-row-value, .mobile-reading-value');
            if (!label || !value) continue;
            const a = label.getBoundingClientRect();
            const b = value.getBoundingClientRect();
            const intersects =
              a.width > 0 &&
              b.width > 0 &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom;
            if (intersects) overlaps.push((label.textContent ?? '').trim());
          }
          const brokenWords: string[] = [];
          for (const label of document.querySelectorAll('.mobile-reading-slot, .slot-row-label')) {
            if (!(label as HTMLElement).offsetParent) continue;
            const range = document.createRange();
            const text = label.firstChild;
            if (!text || text.nodeType !== Node.TEXT_NODE) continue;
            const content = text.textContent ?? '';
            for (const word of content.split(/\s+/)) {
              const start = content.indexOf(word);
              range.setStart(text, start);
              range.setEnd(text, start + word.length);
              if (range.getClientRects().length > 1) brokenWords.push(word);
            }
          }
          return { overflow, overlaps, brokenWords };
        });
        const name = `${mode}-${path.replaceAll('/', '') || 'overview'}-${width}x${height}`;
        await page.screenshot({ path: `${output}/${name}.png` });
        if (result.overflow > 0 || result.overlaps.length > 0 || result.brokenWords.length > 0) {
          findings.push(`${name}: ${JSON.stringify(result)}`);
        }
        await context.close();
      }
    }
  }
  await api.dispose();
  expect(findings).toEqual([]);
});
