import type { Request, RequestHandler } from 'express';
import type { AppConfig } from '../config/env.js';
import type { DatabasePool } from '../db/pool.js';
import { HttpError, isDatabaseUnavailable } from '../http/errors.js';
import { readPresentedSessionCookie } from './csrf.js';
import { AUTH_MESSAGES } from './messages.js';
import { findValidSession, type SessionRecord } from './sessions.js';

export interface AuthenticatedRequest extends Request {
  auth: SessionRecord;
}

export function isAuthenticatedRequest(req: Request): req is AuthenticatedRequest {
  return typeof req === 'object' && req !== null && 'auth' in req && req.auth !== undefined;
}

export function requireAuth(req: Request): SessionRecord {
  if (!isAuthenticatedRequest(req)) {
    throw new HttpError(401, 'UNAUTHENTICATED', AUTH_MESSAGES.unauthenticated);
  }
  return req.auth;
}

export function createAuthMiddleware(options: {
  pool: DatabasePool;
  config: AppConfig;
  now: () => Date;
}): RequestHandler {
  return async (req, _res, next) => {
    try {
      const parsed = readPresentedSessionCookie(req, options.config);
      if (!parsed) {
        throw new HttpError(401, 'UNAUTHENTICATED', AUTH_MESSAGES.unauthenticated);
      }

      const session = await findValidSession(
        options.pool,
        parsed.sessionId,
        parsed.verifier,
        options.now(),
      );
      if (session === 'expired') {
        throw new HttpError(401, 'UNAUTHENTICATED', AUTH_MESSAGES.sessionExpired);
      }
      if (!session) {
        throw new HttpError(401, 'UNAUTHENTICATED', AUTH_MESSAGES.unauthenticated);
      }

      (req as AuthenticatedRequest).auth = session;
      next();
    } catch (error) {
      if (error instanceof HttpError) {
        next(error);
        return;
      }
      if (isDatabaseUnavailable(error)) {
        next(new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable));
        return;
      }
      next(error);
    }
  };
}
