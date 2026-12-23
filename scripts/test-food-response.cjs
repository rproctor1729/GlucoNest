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


const { foodObservations, describeObservation, FOOD_OBSERVATION_NOTE } = load('src/lib/food/personalResponse.ts');
const base = Date.UTC(2026, 10, 1, 8, 0, 0);
const iso = (ms) => new Date(ms).toISOString();
function days(n, food, rise, withReadings = true) {
  const meals = [], readings = [];
  for (let d = 0; d < n; d++) {
    const t = base + d * 86400000;
    meals.push({ timestamp: iso(t), name: food, items: [{ name: food }] });
    if (withReadings) {
      readings.push({ value: 100, timestamp: iso(t - 10 * 60000) }, { value: 100 + rise + d, timestamp: iso(t + 90 * 60000) });
    }
  }
  return { meals, readings };
}
test('needs five usable entries', () => {
  const { meals, readings } = days(4, 'Idli', 50);
  assert.equal(foodObservations(meals, readings).length, 0);
});
test('reports median and the full range, per food', () => {
  const { meals, readings } = days(5, 'Idli', 50);
  const [o] = foodObservations(meals, readings);
  assert.equal(o.entries, 5); assert.equal(o.medianChange, 52); assert.equal(o.lowestChange, 50); assert.equal(o.highestChange, 54);
  assert.match(describeObservation(o, (v) => `${v} mg/dL`), /ranging from \+50 mg\/dL to \+54 mg\/dL/);
});
test('entries without readings are counted as skipped, not guessed', () => {
  const a = days(5, 'Dosa', 40); const b = days(2, 'Dosa', 0, false);
  const meals = [...a.meals, ...b.meals.map((m) => ({ ...m, timestamp: iso(Date.parse(m.timestamp) + 30 * 86400000) }))];
  const [o] = foodObservations(meals, a.readings);
  assert.equal(o.entries, 5); assert.equal(o.skipped, 2);
});
test('sample meals and readings are ignored', () => {
  const { meals, readings } = days(6, 'Poha', 60);
  assert.equal(foodObservations(meals.map((m) => ({ ...m, isDemo: true })), readings).length, 0);
  assert.equal(foodObservations(meals, readings.map((r) => ({ ...r, isDemo: true }))).length, 0);
});
test('wording does not rate foods or claim causes', () => {
  const { meals, readings } = days(5, 'Idli', 50);
  const text = describeObservation(foodObservations(meals, readings)[0], (v) => String(v)) + FOOD_OBSERVATION_NOTE;
  assert.doesNotMatch(text, /\b(safe|unsafe|spike|good|bad|avoid|causes?d?\b(?! )|should|dose)\b/i);
  assert.match(FOOD_OBSERVATION_NOTE, /does not show what the food caused/);
});
