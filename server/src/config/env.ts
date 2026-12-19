import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  appTimezone: 'Asia/Kolkata';
  serveClient: boolean;
  databaseUrl?: string;
  testDatabaseUrl?: string;
  appOrigin: string;
  sessionCookieSecure: boolean;
  bcryptCost: number;
  csrfSecret: string;
}

const ALLOWED_NODE_ENVS = new Set<NodeEnv>(['development', 'test', 'production']);
const LOCAL_CSRF_PLACEHOLDER = 'local-dev-csrf-secret-not-for-production';
const TEST_CSRF_PLACEHOLDER = 'test-csrf-secret-not-for-production';

function parseEnvFile(contents: string): Record<string, string> {
  const values: Record<string, string> = {};

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }

    const separator = line.indexOf('=');
    if (separator <= 0) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    values[key] = value;
  }

  return values;
}

export function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) {
    return;
  }

  const parsed = parseEnvFile(readFileSync(filePath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function loadRootEnvFile(): void {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  loadEnvFile(resolve(currentDir, '../../../.env'));
}

function readNodeEnv(value: string | undefined): NodeEnv {
  const nodeEnv = value ?? 'development';
  if (!ALLOWED_NODE_ENVS.has(nodeEnv as NodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }
  return nodeEnv as NodeEnv;
}

function readPort(value: string | undefined): number {
  const raw = value ?? '3000';
  if (!/^[0-9]+$/.test(raw)) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const port = Number(raw);
  if (port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return port;
}

function readTimezone(value: string | undefined): 'Asia/Kolkata' {
  const timezone = value ?? 'Asia/Kolkata';
  if (timezone !== 'Asia/Kolkata') {
    throw new Error('APP_TIMEZONE must be Asia/Kolkata.');
  }
  return timezone;
}

function readOptionalDatabaseUrl(value: string | undefined, name: string): string | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error(`${name} must use the postgresql protocol.`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(name)) {
      throw error;
    }
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`, { cause: error });
  }

  return value;
}

function readAppOrigin(value: string | undefined, nodeEnv: NodeEnv): string {
  const fallback = nodeEnv === 'production' ? undefined : 'http://localhost:5173';
  const raw = value?.trim() || fallback;
  if (!raw) {
    throw new Error('APP_ORIGIN is required in production.');
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch (error) {
    throw new Error('APP_ORIGIN must be a valid origin URL.', { cause: error });
  }

  if (parsed.origin !== raw) {
    throw new Error('APP_ORIGIN must be an origin without a path.');
  }

  if (nodeEnv === 'production' && parsed.protocol !== 'https:') {
    throw new Error('APP_ORIGIN must use HTTPS in production.');
  }

  return parsed.origin;
}

function readBooleanFlag(value: string | undefined, name: string): boolean | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new Error(`${name} must be true or false.`);
}

function readSessionCookieSecure(value: string | undefined, nodeEnv: NodeEnv): boolean {
  const configured = readBooleanFlag(value, 'SESSION_COOKIE_SECURE');
  if (nodeEnv === 'production') {
    if (configured === false) {
      throw new Error('SESSION_COOKIE_SECURE must be true in production.');
    }
    return true;
  }
  return configured ?? false;
}

function readBcryptCost(value: string | undefined, nodeEnv: NodeEnv): number {
  const fallback = nodeEnv === 'test' ? '4' : '12';
  const raw = value ?? fallback;
  if (!/^[0-9]+$/.test(raw)) {
    throw new Error('BCRYPT_COST must be an integer.');
  }
  const cost = Number(raw);
  const minimum = nodeEnv === 'production' ? 12 : nodeEnv === 'test' ? 4 : 10;
  if (cost < minimum || cost > 15) {
    throw new Error(`BCRYPT_COST must be an integer between ${minimum} and 15.`);
  }
  return cost;
}

function readCsrfSecret(value: string | undefined, nodeEnv: NodeEnv): string {
  const fallback =
    nodeEnv === 'production'
      ? undefined
      : nodeEnv === 'test'
        ? TEST_CSRF_PLACEHOLDER
        : LOCAL_CSRF_PLACEHOLDER;
  const secret = value?.trim() || fallback;
  if (!secret || secret.length < 32) {
    throw new Error('CSRF_SECRET must be at least 32 characters.');
  }
  if (
    nodeEnv === 'production' &&
    (secret === LOCAL_CSRF_PLACEHOLDER || secret === TEST_CSRF_PLACEHOLDER)
  ) {
    throw new Error('CSRF_SECRET must not use a development or test placeholder in production.');
  }
  return secret;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = readNodeEnv(env.NODE_ENV);

  return {
    nodeEnv,
    port: readPort(env.PORT),
    appTimezone: readTimezone(env.APP_TIMEZONE),
    serveClient: nodeEnv === 'production',
    databaseUrl: readOptionalDatabaseUrl(env.DATABASE_URL, 'DATABASE_URL'),
    testDatabaseUrl: readOptionalDatabaseUrl(env.TEST_DATABASE_URL, 'TEST_DATABASE_URL'),
    appOrigin: readAppOrigin(env.APP_ORIGIN, nodeEnv),
    sessionCookieSecure: readSessionCookieSecure(env.SESSION_COOKIE_SECURE, nodeEnv),
    bcryptCost: readBcryptCost(env.BCRYPT_COST, nodeEnv),
    csrfSecret: readCsrfSecret(env.CSRF_SECRET, nodeEnv),
  };
}
