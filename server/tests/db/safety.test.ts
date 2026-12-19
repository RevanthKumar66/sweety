import { afterAll, describe, expect, it } from 'vitest';
import { closeTestPool } from '../helpers/test-db.js';
import { assertTestDatabaseConfig } from '../../src/db/test-safety.js';
import { databaseTargetsMatch } from '../../src/db/urls.js';

describe('test database safety', () => {
  afterAll(async () => {
    await closeTestPool();
  });

  it('requires TEST_DATABASE_URL and refuses a matching development target', () => {
    expect(() =>
      assertTestDatabaseConfig({
        nodeEnv: 'test',
        testExecution: '1',
        testDatabaseUrl: undefined,
        developmentDatabaseUrl: 'postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety',
      }),
    ).toThrow('TEST_DATABASE_URL is required for database tests.');

    expect(() =>
      assertTestDatabaseConfig({
        nodeEnv: 'development',
        testExecution: '1',
        testDatabaseUrl: 'postgresql://sweety_test:local-test-only@127.0.0.1:5434/sweety_test',
        developmentDatabaseUrl: undefined,
      }),
    ).toThrow('Database tests require NODE_ENV=test.');

    expect(() =>
      assertTestDatabaseConfig({
        nodeEnv: 'test',
        testExecution: undefined,
        testDatabaseUrl: 'postgresql://sweety_test:local-test-only@127.0.0.1:5434/sweety_test',
        developmentDatabaseUrl: undefined,
      }),
    ).toThrow('Database tests require SWEETY_TEST_EXECUTION=1.');

    expect(() =>
      assertTestDatabaseConfig({
        nodeEnv: 'test',
        testExecution: '1',
        testDatabaseUrl: 'postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety',
        developmentDatabaseUrl: 'postgresql://sweety:other@127.0.0.1:5433/sweety',
      }),
    ).toThrow('TEST_DATABASE_URL must not resolve to the development database.');
  });

  it('treats host, port, and database name as the target identity', () => {
    expect(
      databaseTargetsMatch(
        'postgresql://a:one@127.0.0.1:5434/sweety_test',
        'postgresql://b:two@127.0.0.1:5434/sweety_test',
      ),
    ).toBe(true);
    expect(
      databaseTargetsMatch(
        'postgresql://sweety_test:local-test-only@127.0.0.1:5434/sweety_test',
        'postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety',
      ),
    ).toBe(false);
  });
});
