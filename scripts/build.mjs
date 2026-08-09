import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

function run(relativeFile, args) {
  const result = spawnSync(process.execPath, [resolve(relativeFile), ...args], {
    cwd: process.cwd(),
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run('node_modules/typescript/bin/tsc', ['--noEmit']);
run('node_modules/vite/bin/vite.js', ['build']);
