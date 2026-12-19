import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { migrateDatabase } from '../../src/db/migrate.js';
import { closeTestPool, getTestPool } from '../helpers/test-db.js';

const migrationPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../migrations/001_create_sweety_schema.sql',
);

describe('database migrations', () => {
  afterAll(async () => {
    await closeTestPool();
  });

  it('applies migrations to a fresh test database and records them', async () => {
    const pool = await getTestPool();
    const tables = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`,
    );
    const applied = await pool.query<{ id: string }>(
      'SELECT id FROM schema_migrations ORDER BY id',
    );

    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'glucose_readings',
      'schema_migrations',
      'sessions',
      'users',
    ]);
    expect(applied.rows.map((row) => row.id)).toEqual(['001_create_sweety_schema']);
  });

  it('does not reapply an already recorded migration', async () => {
    const pool = await getTestPool();
    const before = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM schema_migrations',
    );
    const result = await migrateDatabase(pool);
    const after = await pool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM schema_migrations',
    );

    expect(result.applied).toEqual([]);
    expect(result.alreadyApplied).toEqual(['001_create_sweety_schema']);
    expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
  });

  it('fails a broken migration without recording it as applied', async () => {
    const pool = await getTestPool();
    const migrationsDir = await mkdtemp(join(tmpdir(), 'sweety-migrations-'));
    await writeFile(
      join(migrationsDir, '001_create_sweety_schema.sql'),
      await readFile(migrationPath, 'utf8'),
    );
    await writeFile(join(migrationsDir, '002_broken.sql'), 'THIS IS NOT VALID SQL;\n');

    await expect(migrateDatabase(pool, migrationsDir)).rejects.toThrow(
      'Migration 002_broken failed:',
    );

    const applied = await pool.query<{ id: string }>(
      'SELECT id FROM schema_migrations ORDER BY id',
    );
    expect(applied.rows.map((row) => row.id)).toEqual(['001_create_sweety_schema']);
  });

  it('rolls back a failed multi-statement migration and records no success', async () => {
    const pool = await getTestPool();
    const migrationsDir = await mkdtemp(join(tmpdir(), 'sweety-migrations-'));
    await writeFile(
      join(migrationsDir, '001_create_sweety_schema.sql'),
      await readFile(migrationPath, 'utf8'),
    );
    await writeFile(
      join(migrationsDir, '002_partial.sql'),
      'CREATE TABLE sweety_atomicity_probe (id integer);\nTHIS IS NOT VALID SQL;\n',
    );

    await expect(migrateDatabase(pool, migrationsDir)).rejects.toThrow(
      'Migration 002_partial failed:',
    );

    const probeTable = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'sweety_atomicity_probe'
       ) AS exists`,
    );
    const applied = await pool.query<{ id: string }>(
      'SELECT id FROM schema_migrations ORDER BY id',
    );

    expect(probeTable.rows[0]?.exists).toBe(false);
    expect(applied.rows.map((row) => row.id)).toEqual(['001_create_sweety_schema']);
  });
});
