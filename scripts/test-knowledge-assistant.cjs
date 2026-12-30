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


const { answerQuestion } = load('src/lib/knowledgeAssistant.ts');
const db = { cgm: ['what-is-a-cgm'], sensor: ['what-is-a-cgm'], low: ['hypoglycemia'], carbs: ['carbohydrate-counting', 'glycemic-index'], insulin: ['basal-bolus', 'iob'], sugar: ['hypoglycemia'] };
const search = (q) => { const hit = q.split(' ').map((w) => db[w] ?? []); return q.includes(' ') ? [] : hit[0]; };
test('natural question finds the right lesson first', () => {
  const r = answerQuestion('What is a CGM sensor?', search);
  assert.equal(r.kind, 'results'); assert.equal(r.ids[0], 'what-is-a-cgm');
  assert.match(r.message, /not from an AI service/);
});
test('emergency wording routes to emergency help first', () => {
  const r = answerQuestion('my friend is unconscious and has a low', search);
  assert.equal(r.kind, 'emergency'); assert.match(r.message, /112/); assert.match(r.message, /Hypo SOS/);
});
test('dose requests are declined but still point to education', () => {
  const r = answerQuestion('How much insulin should I take for 40 carbs?', search);
  assert.equal(r.kind, 'dose-request'); assert.match(r.message, /does not suggest insulin doses/);
  assert.ok(r.ids.length > 0);
});
test('empty and unmatched questions are handled', () => {
  assert.equal(answerQuestion('   ', search).kind, 'none');
  assert.equal(answerQuestion('zzzz qqqq', search).kind, 'none');
});
test('input is capped and results limited to five', () => {
  const many = (q) => Array.from({ length: 20 }, (_, i) => `t${i}`);
  assert.equal(answerQuestion('carbs '.repeat(100), many).ids.length, 5);
});
test('deterministic', () => {
  assert.deepEqual(answerQuestion('low sugar carbs', search), answerQuestion('low sugar carbs', search));
});
