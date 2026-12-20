import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:5175';
const apiPort = '3013';
const chromiumExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: 'test-results/e2e',
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: chromiumExecutable ? { executablePath: chromiumExecutable } : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  // Browser tests start their own API and client on dedicated ports and stop them
  // afterward. A fresh API process starts each run with empty in-memory rate limits.
  webServer: [
    {
      command: 'node scripts/e2e-api.mjs',
      url: `http://127.0.0.1:${apiPort}/api/ready`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command:
        'npm run dev --workspace=client -- --port 5175 --strictPort --host localhost --bypass-lock',
      url: `${baseURL}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        SWEETY_RUNTIME_MODE: 'isolated',
        SWEETY_TEST_EXECUTION: '1',
        SWEETY_E2E_API_PORT: apiPort,
      },
    },
  ],
});
