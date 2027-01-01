const assert = require('node:assert/strict');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync, truncateSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

test('static Worker export has no reliance on Next server headers or image API', async () => {
  const configUrl = pathToFileURL(join(process.cwd(), 'next.config.mjs')).href;
  const before = process.env.GLUCONEST_WORKER_BUILD;
  try {
    process.env.GLUCONEST_WORKER_BUILD = '1';
    const config = (await import(`${configUrl}?worker-build-test`)).default;
    assert.equal(config.output, 'export');
    assert.equal(config.images.unoptimized, true);
    assert.equal(config.headers, undefined);
    delete process.env.GLUCONEST_WORKER_BUILD;
    const standard = (await import(`${configUrl}?normal-build-test`)).default;
    assert.equal(standard.output, undefined);
    assert.equal(typeof standard.headers, 'function');
  } finally {
    if (before === undefined) delete process.env.GLUCONEST_WORKER_BUILD;
    else process.env.GLUCONEST_WORKER_BUILD = before;
  }
});

test('Cloudflare response headers preserve the exact production Next policy', async () => {
  const { securityHeaders, cloudflareHeaders, imageCacheHeaders, serviceWorkerCacheHeaders } = await import('../security-headers.mjs');
  const blocks = cloudflareHeaders().trim().split('\n\n').map(block => block.split('\n'));
  const rules = Object.fromEntries(blocks.map(([path, ...headers]) => [path, headers.map(h => {
    const split = h.trim().indexOf(': ');
    return { key: h.trim().slice(0, split), value: h.trim().slice(split + 2) };
  })]));
  assert.deepEqual(rules['/*'], securityHeaders(false));
  assert.deepEqual(rules['/images/*'], imageCacheHeaders);
  assert.deepEqual(rules['/sw.js'], serviceWorkerCacheHeaders);
  assert.doesNotMatch(cloudflareHeaders(), /unsafe-eval/);
  assert.match(cloudflareHeaders(), /Strict-Transport-Security: max-age=31536000/);
});

test('Worker verification rejects missing bundles, optimizer URLs, oversized assets and missing security policy', async () => {
  const { verifyWorkerOutput } = await import('./worker-output.mjs');
  const { cloudflareHeaders } = await import('../security-headers.mjs');
  const root = mkdtempSync(join(tmpdir(), 'gluconest-worker-'));
  try {
    const shell = '<script src="/_next/static/app.js"></script><link href="/_next/static/style.css" rel="stylesheet">';
    for (const path of ['index.html', '404.html']) writeFileSync(join(root, path), shell);
    writeFileSync(join(root, 'manifest.json'), '{}');
    writeFileSync(join(root, 'sw.js'), '// service worker');
    writeFileSync(join(root, 'icon.svg'), '<svg/>');
    writeFileSync(join(root, '_headers'), cloudflareHeaders());
    mkdirSync(join(root, '_next', 'static'), { recursive: true });
    writeFileSync(join(root, '_next', 'static', 'app.js'), '// app');
    writeFileSync(join(root, '_next', 'static', 'style.css'), '/* styles */');
    assert.equal(verifyWorkerOutput(root), 8);

    writeFileSync(join(root, '_headers'), '/*\n  X-Foo: bar\n');
    assert.throws(() => verifyWorkerOutput(root), /security policy/);
    writeFileSync(join(root, '_headers'), cloudflareHeaders());

    writeFileSync(join(root, 'index.html'), shell + '<img src="/_next/image?url=/images/a.jpg">');
    assert.throws(() => verifyWorkerOutput(root), /image optimizer/);
    writeFileSync(join(root, 'index.html'), shell);

    truncateSync(join(root, '_next', 'static', 'app.js'), 25 * 1024 * 1024 + 1);
    assert.throws(() => verifyWorkerOutput(root), /size limit/);
    rmSync(join(root, '_next', 'static', 'app.js'));
    assert.throws(() => verifyWorkerOutput(root), /app\.js/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Worker configuration targets static assets and does not route missing assets to the app', () => {
  const config = require('../wrangler.json');
  assert.equal(config.name, 'gluconest');
  assert.equal(config.assets.directory, './out');
  assert.equal(config.assets.not_found_handling, '404-page');
  assert.equal(config.main, undefined);
  // The Cloudflare build log showed wrangler preview failing on this block.
  assert.deepEqual(config.previews, {});
});
