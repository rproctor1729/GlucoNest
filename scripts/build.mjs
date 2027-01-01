import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Workers Builds sets WORKERS_CI=1. Keep the existing dashboard and npm
// command working, without changing the conventional Node.js build locally.
if (process.env.WORKERS_CI === '1') {
  await import('./build-worker.mjs');
} else {
  const require = createRequire(import.meta.url);
  execFileSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    stdio: 'inherit',
  });
}
