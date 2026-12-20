import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import process from 'node:process';

const require = createRequire(import.meta.url);
const vitePackage = require.resolve('vite/package.json');
const viteBin = `${dirname(vitePackage)}/bin/vite.js`;

// React and the JSX transform select development code when NODE_ENV is "development".
// A production build must not inherit that value from the shell.
const result = spawnSync(process.execPath, [viteBin, 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'production',
  },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
