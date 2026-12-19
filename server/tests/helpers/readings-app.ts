import request from 'supertest';
import { expect } from 'vitest';
import {
  bootstrapAnonymousCsrf,
  createAuthTestContext,
  withCsrf,
  type AuthTestContext,
} from './auth-app.js';

export interface SignedInPatient {
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  userId: string;
  email: string;
}

export async function createReadingsContext(options?: {
  now?: () => Date;
}): Promise<AuthTestContext> {
  return createAuthTestContext(options);
}

export async function signInPatient(
  app: AuthTestContext['app'],
  email: string,
  name = 'Patient',
): Promise<SignedInPatient> {
  const agent = request.agent(app);
  const anonymous = await bootstrapAnonymousCsrf(agent);
  const registered = await withCsrf(agent, 'post', '/api/auth/register', anonymous).send({
    name,
    email,
    password: 'correct horse',
  });
  expect(registered.status).toBe(201);

  const login = await withCsrf(agent, 'post', '/api/auth/login', anonymous).send({
    email,
    password: 'correct horse',
  });
  expect(login.status).toBe(200);
  return {
    agent,
    csrfToken: login.body.csrfToken,
    userId: login.body.user.id,
    email,
  };
}
