import type { AppConfig } from '../config/env.js';
import type { DatabasePool } from '../db/pool.js';
import { AttemptLimiter } from './rate-limit.js';
import type { AuthRuntime } from './routes.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export function createAuthRuntime(options: {
  pool: DatabasePool;
  config: AppConfig;
  now?: () => Date;
  maxFailedLogins?: number;
  maxFailedLoginIps?: number;
  maxRegistrations?: number;
  maxPasswordChangeAttempts?: number;
  windowMs?: number;
  maxLimiterKeys?: number;
}): AuthRuntime {
  const now = options.now ?? (() => new Date());
  const windowMs = options.windowMs ?? FIFTEEN_MINUTES_MS;
  const maxKeys = options.maxLimiterKeys ?? 5_000;
  const clock = () => now().getTime();

  return {
    pool: options.pool,
    config: options.config,
    now,
    loginEmailLimiter: new AttemptLimiter(options.maxFailedLogins ?? 10, windowMs, maxKeys, clock),
    loginIpLimiter: new AttemptLimiter(options.maxFailedLoginIps ?? 10, windowMs, maxKeys, clock),
    registerIpLimiter: new AttemptLimiter(options.maxRegistrations ?? 10, windowMs, maxKeys, clock),
    passwordChangeLimiter: new AttemptLimiter(
      options.maxPasswordChangeAttempts ?? 5,
      windowMs,
      maxKeys,
      clock,
    ),
  };
}
