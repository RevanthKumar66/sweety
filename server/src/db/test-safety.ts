import type { DatabaseClient } from './pool.js';
import { databaseTargetsMatch, parseDatabaseUrl } from './urls.js';

export interface TestDatabaseGuardInput {
  nodeEnv: string | undefined;
  testExecution: string | undefined;
  testDatabaseUrl: string | undefined;
  developmentDatabaseUrl: string | undefined;
}

export function assertTestDatabaseConfig(input: TestDatabaseGuardInput): string {
  if (input.nodeEnv !== 'test') {
    throw new Error('Database tests require NODE_ENV=test.');
  }

  if (input.testExecution !== '1') {
    throw new Error('Database tests require SWEETY_TEST_EXECUTION=1.');
  }

  if (!input.testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is required for database tests.');
  }

  parseDatabaseUrl(input.testDatabaseUrl);

  if (input.developmentDatabaseUrl) {
    parseDatabaseUrl(input.developmentDatabaseUrl);
    if (databaseTargetsMatch(input.testDatabaseUrl, input.developmentDatabaseUrl)) {
      throw new Error('TEST_DATABASE_URL must not resolve to the development database.');
    }
  }

  return input.testDatabaseUrl;
}

export async function assertConnectedTestDatabase(
  client: DatabaseClient,
  testDatabaseUrl: string,
): Promise<void> {
  const expected = parseDatabaseUrl(testDatabaseUrl);
  const result = await client.query<{ current_database: string; current_user: string }>(
    'SELECT current_database() AS current_database, current_user AS current_user',
  );
  const row = result.rows[0];

  if (!row) {
    throw new Error('Unable to verify the connected test database.');
  }

  if (row.current_database !== expected.database || row.current_user !== expected.user) {
    throw new Error('Connected database identity does not match TEST_DATABASE_URL.');
  }
}
