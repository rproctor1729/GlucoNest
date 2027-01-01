import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

// Measure the unique JS references in the static HTML (including compatibility
// polyfills) with a deterministic compressor, not a network-dependent timing.
const root = resolve('out');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const paths = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"?#]+\.js)"/g)].map(match => match[1]))];
if (!paths.length) throw new Error('No initial JavaScript references in Worker export');
const bytes = paths.reduce((total, path) => total + gzipSync(readFileSync(root + path), { level: 9 }).length, 0);
const limit = 200 * 1024;
console.log(`Home initial JS: ${bytes} bytes gzipped across ${paths.length} unique references (budget ${limit} bytes).`);
if (bytes > limit) throw new Error('Initial JavaScript exceeds the release performance budget');
