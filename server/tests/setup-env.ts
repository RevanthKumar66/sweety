import { loadRootEnvFile } from '../src/config/env.js';

loadRootEnvFile();
process.env.NODE_ENV = 'test';
process.env.SWEETY_TEST_EXECUTION = '1';
