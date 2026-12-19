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
}

const ALLOWED_NODE_ENVS = new Set<NodeEnv>(['development', 'test', 'production']);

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

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = readNodeEnv(env.NODE_ENV);

  return {
    nodeEnv,
    port: readPort(env.PORT),
    appTimezone: readTimezone(env.APP_TIMEZONE),
    serveClient: nodeEnv === 'production',
    databaseUrl: readOptionalDatabaseUrl(env.DATABASE_URL, 'DATABASE_URL'),
    testDatabaseUrl: readOptionalDatabaseUrl(env.TEST_DATABASE_URL, 'TEST_DATABASE_URL'),
  };
}
