import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DatabaseClient, DatabasePool } from './pool.js';
import { withClient } from './pool.js';

const MIGRATION_LOCK_KEY = 87251401;
const MIGRATION_FILE_PATTERN = /^[0-9]{3}_[a-z0-9_]+\.sql$/;

export interface AppliedMigration {
  id: string;
  checksum: string;
}

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
}

function defaultMigrationsDir(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  return resolve(currentDir, '../../migrations');
}

function checksumSql(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

async function listMigrationFiles(migrationsDir: string): Promise<string[]> {
  const entries = await readdir(migrationsDir);
  const files = entries.filter((entry) => MIGRATION_FILE_PATTERN.test(entry)).sort();

  if (files.length === 0) {
    throw new Error('No migration files were found.');
  }

  return files;
}

async function ensureMigrationsTable(client: DatabaseClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function readAppliedMigrations(client: DatabaseClient): Promise<Map<string, string>> {
  const result = await client.query<AppliedMigration>(
    'SELECT id, checksum FROM schema_migrations ORDER BY id',
  );
  return new Map(result.rows.map((row) => [row.id, row.checksum]));
}

export async function migrateDatabase(
  pool: DatabasePool,
  migrationsDir = defaultMigrationsDir(),
): Promise<MigrationResult> {
  const files = await listMigrationFiles(migrationsDir);
  const applied: string[] = [];
  const alreadyApplied: string[] = [];

  await withClient(pool, async (client) => {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

    try {
      await ensureMigrationsTable(client);
      const appliedMigrations = await readAppliedMigrations(client);

      for (const file of files) {
        const id = file.replace(/\.sql$/, '');
        const sql = await readFile(resolve(migrationsDir, file), 'utf8');
        const checksum = checksumSql(sql);
        const existingChecksum = appliedMigrations.get(id);

        if (existingChecksum) {
          if (existingChecksum !== checksum) {
            throw new Error(`Applied migration ${id} no longer matches its recorded checksum.`);
          }
          alreadyApplied.push(id);
          continue;
        }

        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (id, checksum) VALUES ($1, $2)', [
            id,
            checksum,
          ]);
          await client.query('COMMIT');
          applied.push(id);
        } catch (error) {
          try {
            await client.query('ROLLBACK');
          } catch {
            // Preserve the migration failure.
          }
          const message = error instanceof Error ? error.message : 'Unknown migration failure.';
          throw new Error(`Migration ${id} failed: ${message}`, { cause: error });
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  });

  return { applied, alreadyApplied };
}
