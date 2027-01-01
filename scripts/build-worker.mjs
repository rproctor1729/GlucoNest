import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { cloudflareHeaders } from '../security-headers.mjs';
import { verifyWorkerOutput } from './worker-output.mjs';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'out');
// A failed build must not leave old deployable files in place.
rmSync(out, { recursive: true, force: true });
try {
  execFileSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production', GLUCONEST_WORKER_BUILD: '1' },
    stdio: 'inherit',
  });
  writeFileSync(join(out, '_headers'), cloudflareHeaders());
  const assets = verifyWorkerOutput(out);
  console.log(`Cloudflare Worker output validated: ${assets} files in out/`);
} catch (error) {
  rmSync(out, { recursive: true, force: true });
  throw error;
}
