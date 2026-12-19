import { spawn } from 'node:child_process';

const children = [
  spawn('npm', ['run', 'dev', '--workspace=server'], {
    stdio: 'inherit',
    shell: true,
  }),
  spawn('npm', ['run', 'dev', '--workspace=client'], {
    stdio: 'inherit',
    shell: true,
  }),
];

let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill();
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
