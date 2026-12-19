import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/env.js';

export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const PREAUTH_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export function sessionCookieName(config: AppConfig): string {
  return config.sessionCookieSecure ? '__Host-sweety.sid' : 'sweety.sid';
}

export function preauthCookieName(config: AppConfig): string {
  return config.sessionCookieSecure ? '__Host-sweety.csrf' : 'sweety.csrf';
}

function cookieOptions(config: AppConfig, maxAgeMs: number): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.sessionCookieSecure,
    maxAge: maxAgeMs,
  };
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) {
    return undefined;
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }
    const value = part.slice(separator + 1).trim();
    return value === '' ? undefined : value;
  }

  return undefined;
}

export function setSessionCookie(res: Response, config: AppConfig, value: string): void {
  res.cookie(sessionCookieName(config), value, cookieOptions(config, SESSION_MAX_AGE_MS));
}

export function clearSessionCookie(res: Response, config: AppConfig): void {
  res.clearCookie(sessionCookieName(config), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.sessionCookieSecure,
  });
}

export function setPreauthCookie(res: Response, config: AppConfig, value: string): void {
  res.cookie(preauthCookieName(config), value, cookieOptions(config, PREAUTH_MAX_AGE_MS));
}

export function clearPreauthCookie(res: Response, config: AppConfig): void {
  res.clearCookie(preauthCookieName(config), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: config.sessionCookieSecure,
  });
}

const SESSION_COOKIE_PATTERN = /^[A-Za-z0-9_-]{16,128}\.[A-Za-z0-9_-]{16,128}$/;
const PREAUTH_COOKIE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export function parseSessionCookie(
  value: string | undefined,
): { sessionId: string; verifier: string } | undefined {
  if (!value || value.length > 300 || !SESSION_COOKIE_PATTERN.test(value)) {
    return undefined;
  }

  const separator = value.indexOf('.');
  return {
    sessionId: value.slice(0, separator),
    verifier: value.slice(separator + 1),
  };
}

export function isWellFormedPreauthCookie(value: string | undefined): value is string {
  return typeof value === 'string' && PREAUTH_COOKIE_PATTERN.test(value);
}
