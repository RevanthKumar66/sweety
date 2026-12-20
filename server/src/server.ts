import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createAuthRuntime } from './auth/runtime.js';
import { deleteExpiredSessions } from './auth/sessions.js';
import { loadConfig, loadRootEnvFile } from './config/env.js';
import { assertRuntimeDatabase, describeDatabaseTarget } from './config/runtime-safety.js';
import { checkDatabaseReady } from './db/ready.js';
import { closePool, createPool } from './db/pool.js';
import { parseDatabaseUrl } from './db/urls.js';
import { registerShutdown } from './lifecycle.js';

loadRootEnvFile();

const config = loadConfig();
const currentDir = dirname(fileURLToPath(import.meta.url));
const clientDistPath = resolve(currentDir, '../../client/dist');

const runtime = assertRuntimeDatabase(config);
const expected = parseDatabaseUrl(runtime.connectionString);

const pool = createPool({ connectionString: runtime.connectionString });

try {
  const identity = await pool.query<{ current_database: string; current_user: string }>(
    'SELECT current_database() AS current_database, current_user AS current_user',
  );
  const row = identity.rows[0];
  if (!row || row.current_database !== expected.database || row.current_user !== expected.user) {
    throw new Error('Connected database identity does not match the configured database target.');
  }
  console.info(
    `Sweety API runtime: mode=${runtime.mode} port=${config.port} database=${describeDatabaseTarget(runtime.connectionString)} connected_database=${row.current_database} connected_user=${row.current_user} origin=${config.appOrigin}`,
  );
} catch (error) {
  await closePool(pool);
  throw error;
}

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
