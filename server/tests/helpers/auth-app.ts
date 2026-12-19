import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createAuthRuntime } from '../../src/auth/runtime.js';
import { loadConfig, type AppConfig } from '../../src/config/env.js';
import type { DatabasePool } from '../../src/db/pool.js';
import { getTestPool } from './test-db.js';

export const TEST_ORIGIN = 'http://localhost:5173';

export interface AuthTestContext {
  app: ReturnType<typeof createApp>;
  pool: DatabasePool;
  config: AppConfig;
  agent: ReturnType<typeof request.agent>;
}

export async function createAuthTestContext(options?: {
  now?: () => Date;
  maxFailedLogins?: number;
  maxFailedLoginIps?: number;
  maxRegistrations?: number;
  windowMs?: number;
  maxLimiterKeys?: number;
  config?: Partial<AppConfig>;
}): Promise<AuthTestContext> {
  const pool = await getTestPool();
  const config = { ...loadConfig(), ...options?.config };
  const app = createApp({
    auth: createAuthRuntime({
      pool,
      config,
      now: options?.now,
      maxFailedLogins: options?.maxFailedLogins,
      maxFailedLoginIps: options?.maxFailedLoginIps,
      maxRegistrations: options?.maxRegistrations,
      windowMs: options?.windowMs,
      maxLimiterKeys: options?.maxLimiterKeys,
    }),
  });

  return {
    app,
    pool,
    config,
    agent: request.agent(app),
  };
}

export async function bootstrapAnonymousCsrf(
  agent: ReturnType<typeof request.agent>,
): Promise<string> {
  const response = await agent.get('/api/auth/csrf');
  if (response.status !== 200 || typeof response.body.csrfToken !== 'string') {
    throw new Error('Anonymous CSRF bootstrap failed.');
  }
  return response.body.csrfToken;
}

export function setCookieHeaders(response: { headers: Record<string, unknown> }): string[] {
  const value = response.headers['set-cookie'];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string');
  }
  return typeof value === 'string' ? [value] : [];
}

export function withCsrf(
  agent: ReturnType<typeof request.agent>,
  method: 'post' | 'put' | 'delete',
  path: string,
  csrfToken: string,
) {
  return agent[method](path).set('Origin', TEST_ORIGIN).set('X-CSRF-Token', csrfToken);
}
