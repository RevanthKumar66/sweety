import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env.js';
import { assertRuntimeDatabase, readRuntimeMode } from '../../src/config/runtime-safety.js';

const developmentUrl = 'postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety';
const testUrl = 'postgresql://sweety_test:local-test-only@127.0.0.1:5434/sweety_test';

function config(overrides: NodeJS.ProcessEnv) {
  return loadConfig({
    NODE_ENV: 'development',
    PORT: '3010',
    DATABASE_URL: developmentUrl,
    TEST_DATABASE_URL: testUrl,
    APP_ORIGIN: 'http://localhost:5173',
    BCRYPT_COST: '12',
    CSRF_SECRET: 'local-dev-csrf-secret-not-for-production',
    ...overrides,
  });
}

describe('runtime database isolation', () => {
  it('allows development startup against the persistent development database', () => {
    const result = assertRuntimeDatabase(config({}), { SWEETY_RUNTIME_MODE: 'development' });
    expect(result.mode).toBe('development');
    expect(result.connectionString).toBe(developmentUrl);
  });

  it('refuses a development API whose database target is the isolated test database', () => {
    expect(() =>
      assertRuntimeDatabase(config({ DATABASE_URL: testUrl }), {
        SWEETY_RUNTIME_MODE: 'development',
      }),
    ).toThrow('DATABASE_URL points to the isolated test database');
  });

  it('refuses development startup that inherited isolated verification ports or origin', () => {
    expect(() => assertRuntimeDatabase(config({ PORT: '3011' }), {})).toThrow(
      'reserved for isolated verification',
    );
    expect(() =>
      assertRuntimeDatabase(config({ APP_ORIGIN: 'http://localhost:5174' }), {}),
    ).toThrow('belongs to isolated verification');
  });

  it('allows isolated verification only against the test database on its own ports', () => {
    const isolated = config({
      DATABASE_URL: testUrl,
      PORT: '3011',
      APP_ORIGIN: 'http://localhost:5174',
    });
    const result = assertRuntimeDatabase(isolated, { SWEETY_RUNTIME_MODE: 'isolated' });
    expect(result.mode).toBe('isolated-verification');
    expect(result.connectionString).toBe(testUrl);

    expect(() =>
      assertRuntimeDatabase(config({ PORT: '3011', APP_ORIGIN: 'http://localhost:5174' }), {
        SWEETY_RUNTIME_MODE: 'isolated',
      }),
    ).toThrow('must use the isolated test database');
  });

  it('rejects an unknown runtime mode', () => {
    expect(() => readRuntimeMode({ SWEETY_RUNTIME_MODE: 'other' }, 'development')).toThrow(
      'SWEETY_RUNTIME_MODE must be development or isolated.',
    );
  });
});
