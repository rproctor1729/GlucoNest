const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync('src/data/hypoSos.ts', 'utf8');
const mod = { exports: {} };
new Function('exports', 'module', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(mod.exports, mod);
const c = mod.exports;
const text = JSON.stringify([c.FAST_CARB_OPTIONS, c.FAST_CARB_AMOUNT_NOTE, c.SEVERE_SIGNS, c.SEVERE_ACTIONS, c.TIMER_LIMITS_NOTE]);

test('emergency content is marked as awaiting clinician review', () => {
  assert.equal(c.HYPO_SOS_REVIEW.status, 'pending');
  assert.equal(c.HYPO_SOS_REVIEW.reviewer, undefined);
  assert.equal(c.isHypoSosApproved(), false);
  assert.equal(c.isHypoSosApproved({ status: 'reviewed' }), false);
  assert.equal(c.isHypoSosApproved({ status: 'reviewed', reviewer: ' ', reviewedOn: '2026-12-01' }), false);
  assert.equal(c.isHypoSosApproved({ status: 'reviewed', reviewer: 'Example reviewer', reviewedOn: '2026-02-30' }), false);
  assert.equal(c.isHypoSosApproved({ status: 'reviewed', reviewer: 'Example reviewer', reviewedOn: '9999-01-01' }), false);
  assert.equal(c.isHypoSosApproved({ status: 'reviewed', reviewer: 'Example reviewer', reviewedOn: '2020-01-01' }), true);
  assert.match(c.HYPO_SOS_REVIEW_NOTICE, /awaiting review by a qualified clinician/);
});

test('carbohydrate options name no brands and give no unverified fixed quantities', () => {
  assert.doesNotMatch(text, /Frooti|R[ée]al|Glucon|tbsp|heaped|teaspoon|\bpack\b.*\bsmall\b|\d+\s?g\b/i);
  assert.match(c.FAST_CARB_AMOUNT_NOTE, /care plan/);
  assert.equal(c.FAST_CARB_OPTIONS.length, 3);
});

test('severe-emergency guidance separates unsafe swallowing and gives an escalation route', () => {
  assert.ok(c.SEVERE_SIGNS.some((s) => /swallow/i.test(s)));
  assert.ok(c.SEVERE_ACTIONS.some((s) => /Do not put food or drink/i.test(s)));
  assert.ok(c.SEVERE_ACTIONS.some((s) => /Call emergency services/i.test(s)));
  assert.ok(c.SEVERE_ACTIONS.some((s) => /prescribed/i.test(s) && /glucagon/i.test(s)));
  assert.equal(c.EMERGENCY_NUMBER, '112');
});

test('timer note does not promise background operation and never gives insulin advice', () => {
  assert.match(c.TIMER_LIMITS_NOTE, /may not sound or vibrate/);
  assert.match(c.TIMER_LIMITS_NOTE, /phone alarm as a backup/);
  assert.doesNotMatch(text, /insulin|units?\b|dose/i);
});

test('component keeps the timer wall-clock based and never uses interval counts', () => {
  const component = fs.readFileSync('src/components/hypo/HypoEmergencyModal.tsx', 'utf8');
  assert.doesNotMatch(component, /prev\s*=>\s*prev\s*-\s*1|secondsRemaining/);
  assert.match(component, /remainingSeconds\(countdown, now\)/);
  assert.match(component, /visibilitychange/);
});
