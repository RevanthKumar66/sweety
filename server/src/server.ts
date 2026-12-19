import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createAuthRuntime } from './auth/runtime.js';
import { deleteExpiredSessions } from './auth/sessions.js';
import { loadConfig, loadRootEnvFile } from './config/env.js';
import { checkDatabaseReady } from './db/ready.js';
import { closePool, createPool } from './db/pool.js';
import { registerShutdown } from './lifecycle.js';

loadRootEnvFile();

const config = loadConfig();
const currentDir = dirname(fileURLToPath(import.meta.url));
const clientDistPath = resolve(currentDir, '../../client/dist');

if (!config.databaseUrl) {
  throw new Error('DATABASE_URL is required to start the API.');
}

const pool = createPool({ connectionString: config.databaseUrl });
await deleteExpiredSessions(pool, new Date());

const app = createApp({
  serveClient: config.serveClient,
  clientDistPath,
  logRequests: config.nodeEnv !== 'test',
  checkReadiness: () => checkDatabaseReady(pool),
  auth: createAuthRuntime({ pool, config }),
});

const server = app.listen(config.port, () => {
  console.info(`Sweety API listening on port ${config.port}`);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use.`);
  } else {
    console.error('Server failed to start.');
  }
  process.exit(1);
});

registerShutdown(server, 10_000, async () => {
  await closePool(pool);
});
