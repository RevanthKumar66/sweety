import { createServer } from 'node:http';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { errorHandler } from '../src/http/errors.js';
import { pathForLog } from '../src/http/request-log.js';
import { closeServer } from '../src/lifecycle.js';

describe('application foundation', () => {
  it('creates an Express application without opening a listener', () => {
    const app = createApp();
    expect(app).toBeTypeOf('function');
  });

  it('returns process health without reporting database readiness', async () => {
    const response = await request(createApp()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.body).not.toHaveProperty('database');
  });

  it('returns a safe unreadiness response when no database checker is configured', async () => {
    const response = await request(createApp()).get('/api/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The service is not ready.',
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/postgres|password|5432|sql/i);
  });

  it('returns a JSON not-found error for an unknown API route', async () => {
    const response = await request(createApp()).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/json/);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
      },
    });
  });

  it('returns a controlled error for invalid JSON', async () => {
    const response = await request(createApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken"');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request body must be valid JSON.',
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/stack|SyntaxError/i);
  });

  it('maps unexpected errors without exposing internal details', async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('database password=secret stack trace');
    });
    app.use(errorHandler);

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password|secret|stack/i);
  });

  it('rejects an invalid PORT value', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', PORT: 'abc' })).toThrow(
      'PORT must be an integer between 1 and 65535.',
    );
  });

  it('accepts a configured API port', () => {
    expect(loadConfig({ NODE_ENV: 'test', PORT: '3010' }).port).toBe(3010);
  });

  it('rejects an invalid DATABASE_URL', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'not-a-url' })).toThrow(
      'DATABASE_URL must be a valid PostgreSQL connection URL.',
    );
  });

  it('logs request paths without query parameters', () => {
    expect(pathForLog('/api/health?token=secret&password=hidden')).toBe('/api/health');
  });

  it('closes an HTTP server without leaving it listening', async () => {
    const server = createServer();

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    expect(server.listening).toBe(true);
    await closeServer(server);
    expect(server.listening).toBe(false);
  });
});
