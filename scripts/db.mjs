import { spawnSync } from 'node:child_process';

const ALLOWED = new Set(['up', 'down', 'test-up', 'test-down', 'health']);

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: true,
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

function compose(args) {
  run('docker', ['compose', ...args]);
}

const action = process.argv[2];

if (!ALLOWED.has(action)) {
  console.error('Usage: node scripts/db.mjs <up|down|test-up|test-down|health>');
  process.exit(1);
}

if (action === 'up') {
  compose(['up', '-d', '--wait', 'sweety-postgres']);
}

if (action === 'down') {
  compose(['stop', 'sweety-postgres']);
}

if (action === 'test-up') {
  compose(['up', '-d', '--wait', 'sweety-postgres-test']);
}

if (action === 'test-down') {
  compose(['stop', 'sweety-postgres-test']);
}

if (action === 'health') {
  compose(['ps']);
}
