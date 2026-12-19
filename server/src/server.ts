import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig, loadRootEnvFile } from './config/env.js';
import { registerShutdown } from './lifecycle.js';

loadRootEnvFile();

const config = loadConfig();
const currentDir = dirname(fileURLToPath(import.meta.url));
const clientDistPath = resolve(currentDir, '../../client/dist');

const app = createApp({
  serveClient: config.serveClient,
  clientDistPath,
  logRequests: config.nodeEnv !== 'test',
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

registerShutdown(server);
