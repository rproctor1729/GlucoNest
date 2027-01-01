import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { securityHeaders, imageCacheHeaders } from '../security-headers.mjs';

const require = createRequire(import.meta.url);
const wrangler = join(dirname(require.resolve('wrangler/package.json')), 'bin', 'wrangler.js');
const port = 3092;
const origin = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [
  wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port),
  '--inspector-ip', '127.0.0.1', '--inspector-port', '3093',
], { env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: 'inherit' });
let childError;
child.on('error', error => { childError = error; });

const request = path => fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(3000) });
const assertHeaders = response => {
  for (const { key, value } of securityHeaders()) assert.equal(response.headers.get(key), value, key);
};

try {
  let root;
  for (let attempt = 0; attempt < 45; attempt++) {
    if (childError || child.exitCode !== null) throw childError || new Error('Wrangler exited before the smoke check');
    try { root = await request('/'); break; } catch { await delay(1000); }
  }
  if (!root) throw new Error('Local Worker did not start within the smoke-check timeout');
  assert.equal(root.status, 200);
  assertHeaders(root);
  const html = await root.text();
  assert.match(html, /GlucoNest/);
  const paths = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?#]+)"/g)].map(match => match[1]))];
  assert(paths.some(path => path.endsWith('.js')), 'No JavaScript bundle found');
  assert(paths.some(path => path.endsWith('.css')), 'No CSS bundle found');
  for (const path of paths) {
    const asset = await request(path);
    assert.equal(asset.status, 200, path);
    await asset.arrayBuffer();
  }
  const photo = await request('/images/hero/checking-720.webp');
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('Cache-Control'), imageCacheHeaders[0].value);
  await photo.arrayBuffer();
  for (const path of ['/manifest.json', '/sw.js']) {
    const asset = await request(path);
    assert.equal(asset.status, 200, path);
    assertHeaders(asset);
    if (path === '/sw.js') assert.equal(asset.headers.get('Cache-Control'), 'no-cache');
    await asset.arrayBuffer();
  }
  for (const path of ['/_next/static/nonexistent-test.js', '/_headers']) {
    const response = await request(path);
    assert.equal(response.status, 404, path);
    await response.arrayBuffer();
  }
  console.log('Local Worker HTTP smoke check passed: shell, JS/CSS/fonts, photo, manifest, service worker, response headers and 404 assets.');
} finally {
  if (child.exitCode === null) child.kill('SIGTERM');
}
