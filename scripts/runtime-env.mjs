import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const DEVELOPMENT_API_PORT = '3010';
export const DEVELOPMENT_ORIGIN = 'http://localhost:5173';
export const ISOLATED_API_PORT = '3011';
export const ISOLATED_ORIGIN = 'http://localhost:5174';
export const ISOLATED_FRONTEND_PORT = '5174';

export function readEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return {};
  }

  const values = {};
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    values[line.slice(0, separator).trim()] = line
      .slice(separator + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
  }
  return values;
}

export function describeTarget(connectionString) {
  const parsed = new URL(connectionString);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  return `${parsed.hostname}:${parsed.port || '5432'}/${database} user=${decodeURIComponent(parsed.username)}`;
}

function sameTarget(left, right) {
  const first = new URL(left);
  const second = new URL(right);
  return (
    first.hostname.toLowerCase() === second.hostname.toLowerCase() &&
    (first.port || '5432') === (second.port || '5432') &&
    first.pathname === second.pathname
  );
}

export function developmentEnvironment(root, inherited = process.env) {
  const file = readEnvFile(resolve(root, '.env'));
  const databaseUrl = file.DATABASE_URL;
  const testDatabaseUrl = file.TEST_DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required in .env for development startup.');
  }
  if (new URL(databaseUrl).pathname.replace(/^\//, '') === 'sweety_test') {
    throw new Error('Development DATABASE_URL in .env points to the isolated test database.');
  }
  if (testDatabaseUrl && sameTarget(databaseUrl, testDatabaseUrl)) {
    throw new Error('Development DATABASE_URL and TEST_DATABASE_URL resolve to the same database.');
  }

  const env = { ...inherited };
  for (const [key, value] of Object.entries(file)) {
    env[key] = value;
  }

  env.DATABASE_URL = databaseUrl;
  if (testDatabaseUrl) {
    env.TEST_DATABASE_URL = testDatabaseUrl;
  }
  env.NODE_ENV = 'development';
  env.PORT = DEVELOPMENT_API_PORT;
  env.APP_ORIGIN = file.APP_ORIGIN || DEVELOPMENT_ORIGIN;
  if (env.APP_ORIGIN === ISOLATED_ORIGIN) {
    throw new Error(`Development APP_ORIGIN must not be ${ISOLATED_ORIGIN}.`);
  }
  env.SWEETY_RUNTIME_MODE = 'development';
  delete env.SWEETY_TEST_EXECUTION;

  return { env, databaseUrl, testDatabaseUrl };
}

export function isolatedEnvironment(root, inherited = process.env) {
  const file = readEnvFile(resolve(root, '.env'));
  const databaseUrl = file.DATABASE_URL;
  const testDatabaseUrl = file.TEST_DATABASE_URL;

  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is required in .env for isolated verification.');
  }
  if (databaseUrl && sameTarget(databaseUrl, testDatabaseUrl)) {
    throw new Error(
      'Isolated verification refused because the test database matches the development database.',
    );
  }
  const testUri = new URL(testDatabaseUrl);
  if ((testUri.port || '5432') !== '5434' || testUri.pathname !== '/sweety_test') {
    throw new Error(
      'Isolated verification requires the test database at port 5434 named sweety_test.',
    );
  }

  const env = { ...inherited };
  for (const [key, value] of Object.entries(file)) {
    env[key] = value;
  }

  env.DATABASE_URL = testDatabaseUrl;
  env.TEST_DATABASE_URL = testDatabaseUrl;
  env.NODE_ENV = 'development';
  env.PORT = ISOLATED_API_PORT;
  env.APP_ORIGIN = ISOLATED_ORIGIN;
  env.SWEETY_RUNTIME_MODE = 'isolated';
  delete env.SWEETY_TEST_EXECUTION;

  return { env, databaseUrl, testDatabaseUrl };
}
