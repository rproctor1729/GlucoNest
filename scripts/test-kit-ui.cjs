const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const ui = fs.readFileSync('src/components/store/MyKit.tsx', 'utf8');
const store = fs.readFileSync('src/components/store/StoreSection.tsx', 'utf8');
test('kit is shown in T1D Essentials', () => { assert.match(store, /<MyKit \/>/); });
test('kit is accessible, local and honest about dates', () => {
  assert.match(ui, /type="checkbox"/); assert.match(ui, /aria-label=\{`Remove \$\{item\.label\}`\}/);
  assert.match(ui, /does not know storage or stability limits/);
  assert.doesNotMatch(ui, /fetch\(|sendBeacon/);
});
