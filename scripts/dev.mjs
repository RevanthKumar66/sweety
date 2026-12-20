import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEVELOPMENT_API_PORT, describeTarget, developmentEnvironment } from './runtime-env.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

let prepared;
try {
  prepared = developmentEnvironment(root);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Development startup failed.');
  process.exit(1);
}

console.info(
  `Sweety development startup: mode=development frontend=http://localhost:5173 api=http://127.0.0.1:${DEVELOPMENT_API_PORT} database=${describeTarget(prepared.databaseUrl)}`,
);

const children = [
  spawn('npm', ['run', 'dev', '--workspace=server'], {
    stdio: 'inherit',
    shell: true,
    cwd: root,
    env: prepared.env,
  }),
  spawn('npm', ['run', 'dev', '--workspace=client'], {
    stdio: 'inherit',
    shell: true,
    cwd: root,
    env: prepared.env,
  }),
];

let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of children) {
    if (child.pid && child.exitCode === null) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill();
      }
    }
  }

  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

for (const child of children) {
  child.on('exit', (code) => {
    shutdown(code ?? 1);
  });
}
