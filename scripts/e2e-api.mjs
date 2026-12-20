import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnvFile } from './runtime-env.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const file = readEnvFile(resolve(root, '.env'));
const testDatabaseUrl = process.env.TEST_DATABASE_URL || file.TEST_DATABASE_URL;
const developmentDatabaseUrl = file.DATABASE_URL;

if (!testDatabaseUrl) {
  console.error('TEST_DATABASE_URL is required for browser tests.');
  process.exit(1);
}

const testTarget = new URL(testDatabaseUrl);
if (decodeURIComponent(testTarget.pathname.replace(/^\//, '')) !== 'sweety_test') {
  console.error('Browser tests require the isolated database named sweety_test.');
  process.exit(1);
}

if (developmentDatabaseUrl) {
  const development = new URL(developmentDatabaseUrl);
  if (
    development.hostname.toLowerCase() === testTarget.hostname.toLowerCase() &&
    (development.port || '5432') === (testTarget.port || '5432') &&
    development.pathname === testTarget.pathname
  ) {
    console.error('Browser tests refused because the development and test databases match.');
    process.exit(1);
  }
}

// Migrate only the isolated test database before the API starts.
const migration = spawn(
  process.execPath,
  [resolve(root, 'node_modules/tsx/dist/cli.mjs'), 'src/cli/migrate.ts', '--test'],
  {
    cwd: resolve(root, 'server'),
    stdio: 'inherit',
    env: {
      ...process.env,
      ...file,
      NODE_ENV: 'test',
      SWEETY_TEST_EXECUTION: '1',
      TEST_DATABASE_URL: testDatabaseUrl,
      ...(developmentDatabaseUrl ? { DATABASE_URL: developmentDatabaseUrl } : {}),
    },
  },
);

migration.on('exit', (code) => {
  if (code !== 0) {
    process.exit(code ?? 1);
  }
  startApi();
});

function startApi() {
  const child = spawn(
    process.execPath,
    [resolve(root, 'node_modules/tsx/dist/cli.mjs'), 'src/server.ts'],
    {
      cwd: resolve(root, 'server'),
      stdio: 'inherit',
      env: {
        ...process.env,
        ...file,
        NODE_ENV: 'test',
        SWEETY_TEST_EXECUTION: '1',
        DATABASE_URL: testDatabaseUrl,
        TEST_DATABASE_URL: testDatabaseUrl,
        PORT: '3013',
        APP_ORIGIN: 'http://localhost:5175',
        SWEETY_RUNTIME_MODE: '',
        BCRYPT_COST: '4',
      },
    },
  );

  child.on('exit', (exitCode) => process.exit(exitCode ?? 1));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => child.kill());
  }
}
