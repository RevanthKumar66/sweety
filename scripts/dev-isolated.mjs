import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ISOLATED_API_PORT,
  ISOLATED_FRONTEND_PORT,
  ISOLATED_ORIGIN,
  describeTarget,
  isolatedEnvironment,
} from './runtime-env.mjs';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

let prepared;
try {
  prepared = isolatedEnvironment(root);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Isolated verification startup failed.');
  process.exit(1);
}

console.info(
  `Sweety isolated verification startup: mode=isolated-verification frontend=${ISOLATED_ORIGIN} api=http://127.0.0.1:${ISOLATED_API_PORT} database=${describeTarget(prepared.testDatabaseUrl)}`,
);
console.info(
  'Isolated verification uses disposable test data. Sign in to an existing development account at http://localhost:5173/login.',
);

const children = [
  spawn('npm', ['run', 'dev', '--workspace=server'], {
    stdio: 'inherit',
    shell: true,
    cwd: root,
    env: prepared.env,
  }),
  spawn(
    'npm',
    [
      'run',
      'dev',
      '--workspace=client',
      '--',
      '--port',
      ISOLATED_FRONTEND_PORT,
      '--strictPort',
      '--host',
      'localhost',
      '--bypass-lock',
    ],
    {
      stdio: 'inherit',
      shell: true,
      cwd: root,
      env: prepared.env,
    },
  ),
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
