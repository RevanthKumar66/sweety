import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { developmentEnvironment, isolatedEnvironment } from '../../../scripts/runtime-env.mjs';

const developmentUrl = 'postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety';
const testUrl = 'postgresql://sweety_test:local-test-only@127.0.0.1:5434/sweety_test';

function projectWithEnv(contents: string): string {
  const root = mkdtempSync(join(tmpdir(), 'sweety-env-'));
  writeFileSync(join(root, '.env'), contents);
  return root;
}

const envFile = `
NODE_ENV=development
PORT=3000
DATABASE_URL=${developmentUrl}
TEST_DATABASE_URL=${testUrl}
APP_ORIGIN=http://localhost:5173
BCRYPT_COST=12
`;

describe('startup environment isolation', () => {
  it('uses the development database from .env even when verification variables were inherited', () => {
    const root = projectWithEnv(envFile);
    const prepared = developmentEnvironment(root, {
      DATABASE_URL: testUrl,
      TEST_DATABASE_URL: testUrl,
      PORT: '3011',
      APP_ORIGIN: 'http://localhost:5174',
      NODE_ENV: 'test',
      SWEETY_TEST_EXECUTION: '1',
      SWEETY_RUNTIME_MODE: 'isolated',
      BCRYPT_COST: '4',
    });

    expect(prepared.env.DATABASE_URL).toBe(developmentUrl);
    expect(prepared.env.TEST_DATABASE_URL).toBe(testUrl);
    expect(prepared.env.PORT).toBe('3010');
    expect(prepared.env.APP_ORIGIN).toBe('http://localhost:5173');
    expect(prepared.env.NODE_ENV).toBe('development');
    expect(prepared.env.SWEETY_RUNTIME_MODE).toBe('development');
    expect(prepared.env.SWEETY_TEST_EXECUTION).toBeUndefined();
    expect(prepared.env.BCRYPT_COST).toBe('12');
  });

  it('points isolated verification at the test database and isolated ports', () => {
    const root = projectWithEnv(envFile);
    const prepared = isolatedEnvironment(root, {
      DATABASE_URL: developmentUrl,
      PORT: '3010',
      APP_ORIGIN: 'http://localhost:5173',
    });

    expect(prepared.env.DATABASE_URL).toBe(testUrl);
    expect(prepared.env.PORT).toBe('3011');
    expect(prepared.env.APP_ORIGIN).toBe('http://localhost:5174');
    expect(prepared.env.SWEETY_RUNTIME_MODE).toBe('isolated');
    expect(prepared.env.NODE_ENV).toBe('development');
  });

  it('refuses isolated verification when the test database matches development', () => {
    const root = projectWithEnv(`
DATABASE_URL=${developmentUrl}
TEST_DATABASE_URL=${developmentUrl}
`);
    expect(() => isolatedEnvironment(root, {})).toThrow(
      'the test database matches the development database',
    );
  });
});
