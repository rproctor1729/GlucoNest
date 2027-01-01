import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cloudflareHeaders } from '../security-headers.mjs';

const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const MAX_ASSETS = 20_000; // Cloudflare Workers Free plan limit.

export function verifyWorkerOutput(directory) {
  const root = resolve(directory);
  const requireAsset = path => {
    const full = join(root, path);
    if (!statSync(full).isFile() || statSync(full).size === 0) {
      throw new Error(`Missing or empty Worker asset: ${path}`);
    }
    return full;
  };

  for (const path of ['index.html', '404.html', 'manifest.json', 'sw.js', 'icon.svg', '_headers']) requireAsset(path);
  if (readFileSync(join(root, '_headers'), 'utf8') !== cloudflareHeaders()) {
    throw new Error('Worker response headers do not match the production security policy');
  }

  // The server-rendered entry points must reference files that actually ship.
  for (const page of ['index.html', '404.html']) {
    const html = readFileSync(join(root, page), 'utf8');
    if (html.includes('/_next/image?')) throw new Error(`Runtime image optimizer referenced by ${page}`);
    const references = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?#]+|\/images\/[^"?#]+|\/icon[^"?#]+|\/manifest\.json)"/g)];
    if (!references.some(match => match[1].endsWith('.js'))) throw new Error(`No JavaScript bundle referenced by ${page}`);
    for (const [, path] of references) requireAsset(path.slice(1));
  }

  let assets = 0;
  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else {
        if (!entry.isFile()) throw new Error(`Unexpected non-file asset: ${path}`);
        if (statSync(path).size > MAX_ASSET_BYTES) throw new Error(`Asset exceeds Cloudflare's size limit: ${path}`);
        assets++;
      }
    }
  }
  walk(root);
  if (assets > MAX_ASSETS) throw new Error(`Worker exceeds the Free plan asset count limit: ${assets}`);
  return assets;
}
