import { describe, expect, it } from 'vitest';
import { seedDevelopmentDatabase } from '../../src/seed/demo.js';

describe('demo seed safety', () => {
  it('refuses to seed unless development seeding is explicitly authorized', async () => {
    const previous = {
      nodeEnv: process.env.NODE_ENV,
      allow: process.env.SWEETY_ALLOW_DEV_SEED,
      databaseUrl: process.env.DATABASE_URL,
      bcryptCost: process.env.BCRYPT_COST,
    };

    try {
      process.env.NODE_ENV = 'production';
      await expect(seedDevelopmentDatabase()).rejects.toThrow(
        'Demo seed cannot run in production.',
      );

      process.env.NODE_ENV = 'test';
      process.env.SWEETY_ALLOW_DEV_SEED = '1';
      await expect(seedDevelopmentDatabase()).rejects.toThrow(
        'Demo seed requires NODE_ENV=development.',
      );

      process.env.NODE_ENV = 'development';
      delete process.env.SWEETY_ALLOW_DEV_SEED;
      await expect(seedDevelopmentDatabase()).rejects.toThrow(
        'Demo seed requires SWEETY_ALLOW_DEV_SEED=1.',
      );

      process.env.SWEETY_ALLOW_DEV_SEED = '1';
      process.env.BCRYPT_COST = '12';
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      await expect(seedDevelopmentDatabase()).rejects.toThrow(
        'Demo seed must not use TEST_DATABASE_URL.',
      );
    } finally {
      process.env.NODE_ENV = previous.nodeEnv;
      if (previous.allow === undefined) {
        delete process.env.SWEETY_ALLOW_DEV_SEED;
      } else {
        process.env.SWEETY_ALLOW_DEV_SEED = previous.allow;
      }
      if (previous.databaseUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous.databaseUrl;
      }
      if (previous.bcryptCost === undefined) {
        delete process.env.BCRYPT_COST;
      } else {
        process.env.BCRYPT_COST = previous.bcryptCost;
      }
    }
  });
});
