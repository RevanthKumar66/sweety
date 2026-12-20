import type { DatabasePool } from '../db/pool.js';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
}

export function toPublicUser(user: { id: string; name: string; email: string }): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

export async function findUserByEmail(
  pool: DatabasePool,
  email: string,
): Promise<StoredUser | undefined> {
  const result = await pool.query<{
    id: string;
    name: string;
    email: string;
    password_hash: string;
  }>('SELECT id, name, email, password_hash FROM users WHERE email = $1', [email]);
  const row = result.rows[0];
  if (!row) {
    return undefined;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
  };
}

export async function lockUserById(
  db: Pick<DatabasePool, 'query'>,
  id: string,
): Promise<StoredUser | undefined> {
  const result = await db.query<{
    id: string;
    name: string;
    email: string;
    password_hash: string;
  }>('SELECT id, name, email, password_hash FROM users WHERE id = $1 FOR UPDATE', [id]);
  const row = result.rows[0];
  if (!row) return undefined;
  return { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash };
}

export async function lockUserByEmail(
  db: Pick<DatabasePool, 'query'>,
  email: string,
): Promise<StoredUser | undefined> {
  const result = await db.query<{
    id: string;
    name: string;
    email: string;
    password_hash: string;
  }>('SELECT id, name, email, password_hash FROM users WHERE email = $1 FOR UPDATE', [email]);
  const row = result.rows[0];
  if (!row) return undefined;
  return { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash };
}

export async function updateUserPassword(
  db: Pick<DatabasePool, 'query'>,
  id: string,
  passwordHash: string,
): Promise<void> {
  await db.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [
    id,
    passwordHash,
  ]);
}

export async function insertUser(
  pool: DatabasePool,
  input: { name: string; email: string; passwordHash: string },
): Promise<PublicUser> {
  const result = await pool.query<{ id: string; name: string; email: string }>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email`,
    [input.name, input.email, input.passwordHash],
  );
  const row = result.rows[0];
  if (!row) {
    throw new Error('User insert did not return a row.');
  }
  return toPublicUser(row);
}
