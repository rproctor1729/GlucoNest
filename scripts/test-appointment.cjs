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


const p = load('src/lib/appointment/prep.ts');
const local = load('src/lib/localData.ts');
const now = new Date('2026-12-28T10:00:00Z');
test('add trims, rejects blanks, duplicates and overflow', () => {
  assert.equal(p.addQuestion([], '   ', 'a', now).ok, false);
  const one = p.addQuestion([], '  Why are mornings high?  ', 'a', now);
  assert.equal(one.ok, true); assert.equal(one.questions[0].text, 'Why are mornings high?');
  assert.equal(p.addQuestion(one.questions, 'why are mornings HIGH?', 'b', now).ok, false);
  const full = Array.from({ length: 30 }, (_, i) => ({ id: String(i), text: `q${i}`, createdAt: now.toISOString() }));
  assert.equal(p.addQuestion(full, 'extra', 'x', now).ok, false);
  assert.equal(p.addQuestion([], 'x'.repeat(301), 'y', now).ok, false);
});
test('remove only removes the chosen question', () => {
  const list = [{ id: 'a', text: 'A', createdAt: now.toISOString() }, { id: 'b', text: 'B', createdAt: now.toISOString() }];
  assert.deepEqual(p.removeQuestion(list, 'a').map((q) => q.id), ['b']);
});
test('invalid stored data is flagged, not silently replaced', () => {
  assert.equal(p.parseQuestions('not json').ok, false);
  assert.equal(p.parseQuestions('[{"id":1}]').ok, false);
  assert.deepEqual(p.parseQuestions(null), { ok: true, questions: [] });
  assert.equal(p.parseQuestions('[]').ok, true);
});
test('discussion points keep only notes inside the period, in time order', () => {
  const from = Date.parse('2026-12-14T00:00:00Z'), to = Date.parse('2026-12-28T00:00:00Z');
  const r = p.buildDiscussionPoints({
    insights: [{ title: 'Readings below your range, midnight to 3 am', observation: 'On 4 of 10 days.' }], insightsReason: null,
    notes: [
      { timestamp: '2026-12-20T08:00:00Z', content: 'late', category: 'general' },
      { timestamp: '2026-12-01T08:00:00Z', content: 'old', category: 'general' },
      { timestamp: '2026-12-15T08:00:00Z', content: 'early', category: 'general' },
    ], from, to, lowTreatmentCount: 2,
  });
  assert.deepEqual(r.notes.map((n) => n.content), ['early', 'late']);
  assert.match(r.patterns[0], /midnight to 3 am/);
  assert.equal(r.lowTreatments, '2 low treatments logged in this period.');
});
test('empty patterns carry the reason instead of a guess', () => {
  const r = p.buildDiscussionPoints({ insights: [], insightsReason: 'Patterns need readings on at least 5 different days', notes: [], from: 0, to: 1, lowTreatmentCount: 0 });
  assert.equal(r.patterns.length, 0); assert.match(r.patternsNote, /at least 5/);
});
test('questions are wiped by delete-all because the key is registered', () => {
  assert.ok(Object.values(local.LOCAL_DATA_KEYS).includes('gluconest_appointment_questions'));
});
