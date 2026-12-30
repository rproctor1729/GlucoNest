const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const cache = new Map();
function load(file) {
  const full = path.resolve(process.cwd(), file);
  if (cache.has(full)) return cache.get(full).exports;
  const js = ts.transpileModule(fs.readFileSync(full, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  cache.set(full, mod);
  const req = (r) => r.startsWith('.') ? load(path.relative(process.cwd(), path.resolve(path.dirname(full), r)) + '.ts') : require(r);
  new Function('exports', 'require', 'module', js)(mod.exports, req, mod);
  return mod.exports;
}


const k = load('src/lib/kit/kit.ts');
const local = load('src/lib/localData.ts');
const now = new Date(2026, 11, 30, 15, 0, 0);
test('add validates label, duplicates, dates and size', () => {
  assert.equal(k.addItem([], ' ', '', 'a').ok, false);
  const one = k.addItem([], ' Glucose tablets ', '2027-01-15', 'a');
  assert.equal(one.ok, true); assert.equal(one.items[0].label, 'Glucose tablets');
  assert.equal(k.addItem(one.items, 'glucose TABLETS', '', 'b').ok, false);
  assert.equal(k.addItem([], 'x', '2026-02-31', 'c').ok, false);
  const full = Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, label: `i${i}`, packed: false }));
  assert.equal(k.addItem(full, 'more', '', 'z').ok, false);
});
test('expiry status uses local calendar days', () => {
  const at = (date) => k.expiryStatus({ id: 'a', label: 'x', packed: false, expiry: date }, now);
  assert.equal(at('2026-12-29'), 'expired'); assert.equal(at('2026-12-30'), 'soon');
  assert.equal(at('2027-01-29'), 'soon'); assert.equal(at('2027-01-30'), 'ok');
  assert.equal(k.expiryStatus({ id: 'a', label: 'x', packed: false }, now), 'none');
});
test('expiry wording never claims the product is unsafe or usable', () => {
  const text = ['2026-12-01', '2026-12-30', '2027-01-05', '2027-06-01'].map((d) => k.expiryText({ id: 'a', label: 'x', packed: false, expiry: d }, now)).join(' ');
  assert.doesNotMatch(text, /\b(safe|unsafe|still good|can be used|discard|throw)\b/i);
  assert.match(text, /Check the product/);
});
test('pack, unpack and reset', () => {
  const items = [{ id: 'a', label: 'A', packed: false }, { id: 'b', label: 'B', packed: true }];
  assert.deepEqual(k.setPacked(items, 'a', true).map((i) => i.packed), [true, true]);
  assert.deepEqual(k.resetPacked(items).map((i) => i.packed), [false, false]);
  assert.deepEqual(k.removeItem(items, 'a').map((i) => i.id), ['b']);
});
test('corrupt stored kit is flagged', () => {
  assert.equal(k.parseKit('nope').ok, false);
  assert.equal(k.parseKit('[{"id":"a","label":"x","packed":"yes"}]').ok, false);
  assert.equal(k.parseKit('[{"id":"a","label":"x","packed":true,"expiry":"2026-13-01"}]').ok, false);
  assert.deepEqual(k.parseKit(null), { ok: true, items: [] });
});
test('starter items are generic and the key is wiped by delete-all', () => {
  assert.doesNotMatch(k.STARTER_LABELS.join(' '), /\d|novo|lilly|sanofi|dexcom|libre|accu/i);
  assert.ok(Object.values(local.LOCAL_DATA_KEYS).includes('gluconest_kit'));
});
