import { Router, type Request, type Response, type NextFunction } from 'express';
import type { AppConfig } from '../config/env.js';
import type { DatabasePool } from '../db/pool.js';
import { HttpError, isDatabaseUnavailable } from '../http/errors.js';
import { disablePublicCache } from '../http/security-headers.js';
import { pgErrorCode } from './pg-errors.js';
import { clearPreauthCookie, clearSessionCookie, setSessionCookie } from './cookies.js';
import {
  assertAnonymousCsrf,
  assertSessionCsrf,
  issueAnonymousCsrf,
  readPresentedSessionCookie,
} from './csrf.js';
import { AUTH_MESSAGES } from './messages.js';
import { createAuthMiddleware, requireAuth } from './middleware.js';
import { getDummyPasswordHash, hashPassword, verifyPassword } from './passwords.js';
import type { AttemptLimiter } from './rate-limit.js';
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  findValidSession,
} from './sessions.js';
import { findUserByEmail, insertUser, toPublicUser } from './users.js';
import { isValidationFailure, parseLoginBody, parseRegisterBody } from './validation.js';

export interface AuthRuntime {
  pool: DatabasePool;
  config: AppConfig;
  now: () => Date;
  loginEmailLimiter: AttemptLimiter;
  loginIpLimiter: AttemptLimiter;
  registerIpLimiter: AttemptLimiter;
}

function clientIp(req: Request): string {
  return req.socket.remoteAddress ?? 'unknown';
}

function asyncHandler(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

function mapInfrastructure(error: unknown): never {
  if (error instanceof HttpError) {
    throw error;
  }
  if (isDatabaseUnavailable(error)) {
    throw new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable);
  }
  throw error;
}

export function createAuthRouter(runtime?: AuthRuntime): Router {
  const router = Router();

  router.use((_req, res, next) => {
    disablePublicCache(res);
    next();
  });

  if (!runtime) {
    const unavailable = (_req: Request, _res: Response, next: NextFunction) => {
      next(new HttpError(503, 'SERVICE_UNAVAILABLE', AUTH_MESSAGES.unavailable));
    };
    router.get('/auth/csrf', unavailable);
    router.post('/auth/register', unavailable);
    router.post('/auth/login', unavailable);
    router.get('/auth/me', unavailable);
    router.post('/auth/logout', unavailable);
    return router;
  }

  const requireSession = createAuthMiddleware(runtime);

  router.get(
    '/auth/csrf',
    asyncHandler(async (req, res) => {
      try {
        const presented = readPresentedSessionCookie(req, runtime.config);
        if (presented) {
          const session = await findValidSession(
            runtime.pool,
            presented.sessionId,
            presented.verifier,
            runtime.now(),
          );
          if (session && session !== 'expired') {
            res.status(200).json({ csrfToken: session.csrfToken });
            return;
          }
        }

        res.status(200).json({
          csrfToken: issueAnonymousCsrf(req, res, runtime.config, runtime.now().getTime()),
        });
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.post(
    '/auth/register',
    asyncHandler(async (req, res) => {
      try {
        assertAnonymousCsrf(req, runtime.config, runtime.now().getTime());

        const parsed = parseRegisterBody(req.body);
        if (isValidationFailure(parsed)) {
          throw new HttpError(400, 'VALIDATION_ERROR', parsed.message, { fields: parsed.fields });
        }

        const ipLimit = runtime.registerIpLimiter.consume(`register:${clientIp(req)}`);
        if (!ipLimit.allowed) {
          throw new HttpError(429, 'RATE_LIMITED', AUTH_MESSAGES.rateLimited, {
            retryAfterSeconds: ipLimit.retryAfterSeconds,
          });
        }

        const passwordHash = await hashPassword(parsed.password, runtime.config.bcryptCost);
        const user = await insertUser(runtime.pool, {
          name: parsed.name,
          email: parsed.email,
          passwordHash,
        });
        res.status(201).json({ user });
      } catch (error) {
        if (pgErrorCode(error) === '23505') {
          throw new HttpError(409, 'EMAIL_TAKEN', AUTH_MESSAGES.emailTaken);
        }
        mapInfrastructure(error);
      }
    }),
  );

  router.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      try {
        assertAnonymousCsrf(req, runtime.config, runtime.now().getTime());

        const parsed = parseLoginBody(req.body);
        if (isValidationFailure(parsed)) {
          throw new HttpError(400, 'VALIDATION_ERROR', parsed.message, { fields: parsed.fields });
        }

        const ipKey = `login-ip:${clientIp(req)}`;
        const emailKey = `login-email:${parsed.email}`;
        const ipLimit = runtime.loginIpLimiter.check(ipKey);
        const emailLimit = runtime.loginEmailLimiter.check(emailKey);
        if (!ipLimit.allowed || !emailLimit.allowed) {
          throw new HttpError(429, 'RATE_LIMITED', AUTH_MESSAGES.rateLimited, {
            retryAfterSeconds: Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds),
          });
        }

        // Reserve both counters before bcrypt so concurrent requests cannot bypass the limit.
        runtime.loginIpLimiter.consume(ipKey);
        runtime.loginEmailLimiter.consume(emailKey);

        await deleteExpiredSessions(runtime.pool, runtime.now());

        const user = await findUserByEmail(runtime.pool, parsed.email);
        const passwordHash =
          user?.passwordHash ?? (await getDummyPasswordHash(runtime.config.bcryptCost));
        const matches = await verifyPassword(parsed.password, passwordHash);
        if (!user || !matches) {
          throw new HttpError(401, 'INVALID_CREDENTIALS', AUTH_MESSAGES.invalidCredentials);
        }

        const presented = readPresentedSessionCookie(req, runtime.config);
        if (presented) {
          const existing = await findValidSession(
            runtime.pool,
            presented.sessionId,
            presented.verifier,
            runtime.now(),
          );
          if (existing && existing !== 'expired') {
            await deleteSession(runtime.pool, existing.sessionId);
          }
        }

        const session = await createSession(runtime.pool, user.id, runtime.now());
        runtime.loginEmailLimiter.reset(emailKey);
        runtime.loginIpLimiter.release(ipKey);
        setSessionCookie(res, runtime.config, session.cookieValue);
        clearPreauthCookie(res, runtime.config);
        res.status(200).json({
          user: toPublicUser(user),
          csrfToken: session.csrfToken,
        });
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  router.get(
    '/auth/me',
    requireSession,
    asyncHandler(async (req, res) => {
      const session = requireAuth(req);
      res.status(200).json({
        user: session.user,
        csrfToken: session.csrfToken,
      });
    }),
  );

  router.post(
    '/auth/logout',
    requireSession,
    asyncHandler(async (req, res) => {
      try {
        const session = requireAuth(req);
        assertSessionCsrf(req, runtime.config, session);
        await deleteSession(runtime.pool, session.sessionId);
        clearSessionCookie(res, runtime.config);
        clearPreauthCookie(res, runtime.config);
        res.status(204).send();
      } catch (error) {
        mapInfrastructure(error);
      }
    }),
  );

  return router;
}
