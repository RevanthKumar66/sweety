import { loadConfig, loadRootEnvFile } from '../config/env.js';
import { migrateDatabase } from '../db/migrate.js';
import { closePool, createPool } from '../db/pool.js';
import { assertTestDatabaseConfig } from '../db/test-safety.js';
import { assertRuntimeDatabase, describeDatabaseTarget } from '../config/runtime-safety.js';

loadRootEnvFile();

const target = process.argv.includes('--test') ? 'test' : 'development';

async function main(): Promise<void> {
  if (target === 'test') {
    process.env.NODE_ENV = 'test';
    process.env.SWEETY_TEST_EXECUTION = process.env.SWEETY_TEST_EXECUTION ?? '1';
  }

  const config = loadConfig();
  let connectionString: string;

  if (target === 'test') {
    connectionString = assertTestDatabaseConfig({
      nodeEnv: 'test',
      testExecution: process.env.SWEETY_TEST_EXECUTION,
      testDatabaseUrl: config.testDatabaseUrl,
      developmentDatabaseUrl: config.databaseUrl,
    });
  } else {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is required to migrate the development database.');
    }
    connectionString = assertRuntimeDatabase(config).connectionString;
    console.info(`Development migration target: ${describeDatabaseTarget(connectionString)}`);
  }

  const pool = createPool({ connectionString, max: 1 });

  try {
    const result = await migrateDatabase(pool);
    if (result.applied.length === 0) {
      console.info(`No pending migrations for the ${target} database.`);
    } else {
      console.info(`Applied migrations to the ${target} database: ${result.applied.join(', ')}`);
    }
  } finally {
    await closePool(pool);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Migration failed.';
  console.error(message);
  process.exit(1);
});
