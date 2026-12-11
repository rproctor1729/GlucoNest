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


const { detectInsights } = load('src/lib/insights/patterns.ts');
const NOW = new Date(2026, 11, 10, 12, 0, 0).getTime();
const target = { low: 70, high: 180 };

// One reading every 15 minutes for `days` days, ending at NOW. `valueAt(date)` picks the value.
function series(days, valueAt) {
  const out = [];
  for (let t = NOW - days * 86400000; t <= NOW; t += 15 * 60000) {
    out.push({ value: valueAt(new Date(t)), timestamp: new Date(t).toISOString() });
  }
  return out;
}

test('too few days gives an insufficient result, not a guess', () => {
  const r = detectInsights(series(3, () => 110), { now: NOW, target });
  assert.equal(r.status, 'insufficient');
  assert.match(r.reason, /at least 5 different days/);
  assert.equal(r.insights.length, 0);
});

test('no readings at all is insufficient', () => {
  assert.equal(detectInsights([], { now: NOW, target }).status, 'insufficient');
});

test('flat in-range data produces no patterns', () => {
  const r = detectInsights(series(14, () => 110), { now: NOW, target });
  assert.equal(r.status, 'ok');
  assert.equal(r.insights.length, 0);
});

test('repeated overnight lows are reported with evidence dates', () => {
  const lowDays = new Set();
  const r = detectInsights(series(14, (d) => {
    const hour = d.getHours();
    const day = d.getDate();
    if (hour >= 2 && hour < 3 && day % 2 === 0) { lowDays.add(d.toDateString()); return 62; }
    return 110;
  }), { now: NOW, target });
  const low = r.insights.find((i) => i.kind === 'recurring-low');
  assert.ok(low, 'expected a recurring-low insight');
  assert.match(low.title, /midnight to 3 am|below your range/);
  assert.ok(low.evidence.dates.length >= 3);
  assert.equal(low.evidence.dates.length, lowDays.size);
  assert.match(low.observation, /On \d+ of \d+ days/);
});

test('a single low day is not called a pattern', () => {
  let used = false;
  const r = detectInsights(series(14, (d) => {
    if (!used && d.getHours() === 2) { used = true; return 55; }
    return 110;
  }), { now: NOW, target });
  assert.equal(r.insights.filter((i) => i.kind === 'recurring-low').length, 0);
});

test('repeated afternoon highs are reported', () => {
  const r = detectInsights(series(14, (d) => (d.getHours() >= 15 && d.getHours() < 16 ? 230 : 110)), { now: NOW, target });
  assert.ok(r.insights.find((i) => i.kind === 'recurring-high'));
});

test('sample readings are ignored', () => {
  const sample = series(14, () => 40).map((x) => ({ ...x, isDemo: true }));
  assert.equal(detectInsights(sample, { now: NOW, target }).status, 'insufficient');
});

test('wording is non-judgemental and never advises treatment', () => {
  const r = detectInsights(series(14, (d) => (d.getHours() === 2 && d.getDate() % 2 === 0 ? 60 : d.getHours() === 16 ? 240 : 110)), { now: NOW, target });
  const text = JSON.stringify(r);
  assert.doesNotMatch(text, /\b(good|bad|failed|failure|success|should|must|dose|reduce|increase|adjust)\b/i);
  assert.match(r.disclaimer, /not a diagnosis/);
});

test('deterministic: same input gives identical output', () => {
  const data = series(14, (d) => (d.getHours() === 2 && d.getDate() % 2 === 0 ? 60 : 110));
  assert.deepEqual(detectInsights(data, { now: NOW, target }), detectInsights(data, { now: NOW, target }));
});

test('units are formatted through the supplied formatter', () => {
  const r = detectInsights(series(14, (d) => (d.getHours() === 2 && d.getDate() % 2 === 0 ? 60 : 110)), { now: NOW, target, format: (v) => `${(v / 18).toFixed(1)} mmol/L` });
  assert.match(JSON.stringify(r), /3\.9 mmol\/L/);
});
