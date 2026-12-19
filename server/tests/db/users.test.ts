import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeTestPool,
  getTestPool,
  insertUser,
  pgErrorCode,
  resetTestData,
} from '../helpers/test-db.js';

describe('users constraints', () => {
  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('inserts a valid user fixture', async () => {
    const id = await insertUser('asha@example.com', 'Asha');
    const pool = await getTestPool();
    const result = await pool.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE id = $1',
      [id],
    );

    expect(typeof id).toBe('string');
    expect(result.rows[0]?.email).toBe('asha@example.com');
  });

  it('rejects a duplicate canonical email', async () => {
    await insertUser('asha@example.com');
    const pool = await getTestPool();

    await expect(
      pool.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)`,
        ['Asha Two', 'asha@example.com', 'test-fixture-hash'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23505');
  });

  it('rejects missing required fields and unnormalized values', async () => {
    const pool = await getTestPool();

    await expect(
      pool.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)`,
        [null, 'asha@example.com', 'test-fixture-hash'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23502');

    await expect(
      pool.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)`,
        ['  Asha  ', 'asha@example.com', 'test-fixture-hash'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23514');

    await expect(
      pool.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)`,
        ['Asha', ' Asha@Example.com ', 'test-fixture-hash'],
      ),
    ).rejects.toSatisfy((error: unknown) => pgErrorCode(error) === '23514');
  });
});
