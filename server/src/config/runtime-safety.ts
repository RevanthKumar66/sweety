import type { AppConfig } from './env.js';
import { databaseTargetsMatch, parseDatabaseUrl } from '../db/urls.js';

export type RuntimeMode = 'development' | 'production' | 'isolated-verification' | 'test';

export const DEVELOPMENT_API_PORT = 3010;
export const DEVELOPMENT_FRONTEND_ORIGIN = 'http://localhost:5173';
export const ISOLATED_API_PORT = 3011;
export const ISOLATED_FRONTEND_ORIGIN = 'http://localhost:5174';
export const ISOLATED_FRONTEND_PORT = 5174;

export function readRuntimeMode(
  env: NodeJS.ProcessEnv,
  nodeEnv: AppConfig['nodeEnv'],
): RuntimeMode {
  const requested = env.SWEETY_RUNTIME_MODE?.trim();
  if (
    requested !== undefined &&
    requested !== '' &&
    requested !== 'development' &&
    requested !== 'isolated'
  ) {
    throw new Error('SWEETY_RUNTIME_MODE must be development or isolated.');
  }

  if (requested === 'isolated') {
    if (nodeEnv !== 'development') {
      throw new Error('Isolated verification requires NODE_ENV=development.');
    }
    return 'isolated-verification';
  }

  if (nodeEnv === 'test') {
    return 'test';
  }
  return nodeEnv;
}

function isTestDatabase(connectionString: string, testDatabaseUrl: string | undefined): boolean {
  const target = parseDatabaseUrl(connectionString);
  if (target.database === 'sweety_test') {
    return true;
  }
  return Boolean(testDatabaseUrl && databaseTargetsMatch(connectionString, testDatabaseUrl));
}

export function assertRuntimeDatabase(
  config: AppConfig,
  env: NodeJS.ProcessEnv = process.env,
): {
  mode: RuntimeMode;
  connectionString: string;
} {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to start the API.');
  }

  const mode = readRuntimeMode(env, config.nodeEnv);
  const targetsTestDatabase = isTestDatabase(config.databaseUrl, config.testDatabaseUrl);

  if (mode === 'isolated-verification') {
    if (!config.testDatabaseUrl) {
      throw new Error('Isolated verification requires TEST_DATABASE_URL.');
    }
    if (!databaseTargetsMatch(config.databaseUrl, config.testDatabaseUrl)) {
      throw new Error(
        'Isolated verification must use the isolated test database from TEST_DATABASE_URL.',
      );
    }
    if (config.port !== ISOLATED_API_PORT) {
      throw new Error(`Isolated verification API must listen on port ${ISOLATED_API_PORT}.`);
    }
    if (config.appOrigin !== ISOLATED_FRONTEND_ORIGIN) {
      throw new Error(`Isolated verification requires APP_ORIGIN=${ISOLATED_FRONTEND_ORIGIN}.`);
    }
    return { mode, connectionString: config.databaseUrl };
  }

  if (mode === 'test') {
    if (!targetsTestDatabase) {
      throw new Error('A test-mode API must use the isolated test database.');
    }
    return { mode, connectionString: config.databaseUrl };
  }

  if (targetsTestDatabase) {
    throw new Error(
      'Development refused to use this database because DATABASE_URL points to the isolated test database. Start development with npm run dev, which uses the persistent development database. Use npm run dev:isolated only for isolated verification.',
    );
  }

  if (mode === 'development' && config.port === ISOLATED_API_PORT) {
    throw new Error(
      `Development API refused port ${ISOLATED_API_PORT}, which is reserved for isolated verification. Development uses port ${DEVELOPMENT_API_PORT}.`,
    );
  }

  if (mode === 'development' && config.appOrigin === ISOLATED_FRONTEND_ORIGIN) {
    throw new Error(
      `Development API refused APP_ORIGIN=${ISOLATED_FRONTEND_ORIGIN}, which belongs to isolated verification. Development uses ${DEVELOPMENT_FRONTEND_ORIGIN}.`,
    );
  }

  return { mode, connectionString: config.databaseUrl };
}

export function describeDatabaseTarget(connectionString: string): string {
  const target = parseDatabaseUrl(connectionString);
  return `${target.host}:${target.port}/${target.database} user=${target.user}`;
}
