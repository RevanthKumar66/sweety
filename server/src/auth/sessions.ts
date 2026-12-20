import type { DatabasePool } from '../db/pool.js';
import { randomToken, safeEqual, sha256Hex } from './crypto.js';
import { SESSION_MAX_AGE_MS } from './cookies.js';
import type { PublicUser } from './users.js';

export interface SessionRecord {
  sessionId: string;
  user: PublicUser;
  csrfToken: string;
  expiresAt: Date;
}

export interface CreatedSession {
  cookieValue: string;
  csrfToken: string;
  expiresAt: Date;
}

export async function deleteExpiredSessions(pool: DatabasePool, now: Date): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE expires_at <= $1', [now.toISOString()]);
}

export async function createSession(
  pool: Pick<DatabasePool, 'query'>,
  userId: string,
  now: Date,
): Promise<CreatedSession> {
  const sessionId = randomToken(16);
  const verifier = randomToken(32);
  const csrfToken = randomToken(32);
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_MS);

  await pool.query(
    `INSERT INTO sessions (id, user_id, verifier_hash, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionId, userId, sha256Hex(verifier), csrfToken, expiresAt.toISOString()],
  );

  return {
    cookieValue: `${sessionId}.${verifier}`,
    csrfToken,
    expiresAt,
  };
}

export async function findValidSession(
  pool: Pick<DatabasePool, 'query'>,
  sessionId: string,
  verifier: string,
  now: Date,
): Promise<SessionRecord | 'expired' | undefined> {
  const result = await pool.query<{
    id: string;
    user_id: string;
    verifier_hash: string;
    csrf_token: string;
    expires_at: string;
    name: string;
    email: string;
  }>(
    `SELECT s.id, s.user_id, s.verifier_hash, s.csrf_token, s.expires_at, u.name, u.email
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1`,
    [sessionId],
  );
  const row = result.rows[0];
  if (!row) {
    return undefined;
  }

  if (!safeEqual(row.verifier_hash, sha256Hex(verifier))) {
    return undefined;
  }

  const expiresAt = new Date(row.expires_at);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= now.getTime()) {
    await pool.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
    return 'expired';
  }

  return {
    sessionId: row.id,
    user: {
      id: row.user_id,
      name: row.name,
      email: row.email,
    },
    csrfToken: row.csrf_token,
    expiresAt,
  };
}

export async function deleteSession(
  pool: Pick<DatabasePool, 'query'>,
  sessionId: string,
): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
}

export async function deleteUserSessions(
  pool: Pick<DatabasePool, 'query'>,
  userId: string,
): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
}
