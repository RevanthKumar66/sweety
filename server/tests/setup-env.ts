import { loadRootEnvFile } from '../src/config/env.js';

loadRootEnvFile();
process.env.NODE_ENV = 'test';
process.env.SWEETY_TEST_EXECUTION = '1';
process.env.APP_ORIGIN ??= 'http://localhost:5173';
process.env.SESSION_COOKIE_SECURE ??= 'false';
process.env.BCRYPT_COST ??= '4';
process.env.CSRF_SECRET ??= 'test-csrf-secret-not-for-production';
