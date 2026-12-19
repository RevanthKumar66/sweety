import type { Request, Response } from 'express';
import type { AppConfig } from '../config/env.js';
import { HttpError } from '../http/errors.js';
import {
  PREAUTH_MAX_AGE_MS,
  isWellFormedPreauthCookie,
  parseSessionCookie,
  preauthCookieName,
  readCookie,
  sessionCookieName,
  setPreauthCookie,
} from './cookies.js';
import { hmacSha256Hex, randomToken, safeEqual } from './crypto.js';
import { AUTH_MESSAGES } from './messages.js';
import type { SessionRecord } from './sessions.js';

const ANONYMOUS_TOKEN_PATTERN = /^v1\.[0-9]{10,16}\.[a-f0-9]{64}$/;

export function createAnonymousCsrfToken(
  secret: string,
  preauthCookie: string,
  expiresAtMs: number,
): string {
  const payload = `${preauthCookie}.${expiresAtMs}`;
  return `v1.${expiresAtMs}.${hmacSha256Hex(secret, payload)}`;
}

export function verifyAnonymousCsrfToken(
  secret: string,
  preauthCookie: string | undefined,
  token: string | undefined,
  nowMs: number,
): boolean {
  if (!isWellFormedPreauthCookie(preauthCookie) || !token || !ANONYMOUS_TOKEN_PATTERN.test(token)) {
    return false;
  }

  const [, expiresRaw, mac] = token.split('.');
  const expiresAtMs = Number(expiresRaw);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= nowMs) {
    return false;
  }

  if (!mac) {
    return false;
  }

  const expected = hmacSha256Hex(secret, `${preauthCookie}.${expiresAtMs}`);
  return safeEqual(expected, mac);
}

export function readRequestOrigin(req: Request): string | undefined {
  const origin = req.get('origin');
  if (origin) {
    return origin;
  }

  const referer = req.get('referer');
  if (!referer) {
    return undefined;
  }

  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function assertTrustedOrigin(req: Request, appOrigin: string): void {
  const origin = readRequestOrigin(req);
  if (origin !== appOrigin) {
    throw new HttpError(403, 'CSRF_FAILED', AUTH_MESSAGES.csrfFailed);
  }
}

export function readCsrfHeader(req: Request): string | undefined {
  const value = req.get('x-csrf-token');
  return value && value.trim() !== '' ? value.trim() : undefined;
}

export function issueAnonymousCsrf(
  req: Request,
  res: Response,
  config: AppConfig,
  nowMs: number,
): string {
  const existing = readCookie(req.headers.cookie, preauthCookieName(config));
  const preauth = isWellFormedPreauthCookie(existing) ? existing : randomToken(32);
  if (preauth !== existing) {
    setPreauthCookie(res, config, preauth);
  }

  return createAnonymousCsrfToken(config.csrfSecret, preauth, nowMs + PREAUTH_MAX_AGE_MS);
}

export function assertAnonymousCsrf(req: Request, config: AppConfig, nowMs: number): void {
  assertTrustedOrigin(req, config.appOrigin);
  const preauth = readCookie(req.headers.cookie, preauthCookieName(config));
  const token = readCsrfHeader(req);
  if (!verifyAnonymousCsrfToken(config.csrfSecret, preauth, token, nowMs)) {
    throw new HttpError(403, 'CSRF_FAILED', AUTH_MESSAGES.csrfFailed);
  }
}

export function assertSessionCsrf(req: Request, config: AppConfig, session: SessionRecord): void {
  assertTrustedOrigin(req, config.appOrigin);
  const token = readCsrfHeader(req);
  if (!token || !safeEqual(session.csrfToken, token)) {
    throw new HttpError(403, 'CSRF_FAILED', AUTH_MESSAGES.csrfFailed);
  }
}

export function readPresentedSessionCookie(req: Request, config: AppConfig) {
  return parseSessionCookie(readCookie(req.headers.cookie, sessionCookieName(config)));
}
