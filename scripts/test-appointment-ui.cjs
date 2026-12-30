const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const ui = fs.readFileSync('src/components/report/AppointmentPrep.tsx', 'utf8');
const report = fs.readFileSync('src/components/report/DoctorReportSection.tsx', 'utf8');
test('appointment prep is part of the printed report', () => { assert.match(report, /<AppointmentPrep /); });
test('sample data is excluded and nothing is auto-advised', () => {
  assert.match(ui, /filter\(\(r\) => !r\.isDemo\)/); assert.match(ui, /filter\(\(n\) => !n\.isDemo\)/);
  assert.match(ui, /not a diagnosis or advice about treatment/);
  assert.doesNotMatch(ui, /\b(good|bad|failed|success)\b/i);
});
test('editing controls are hidden in print and storage failures are reported', () => {
  assert.match(ui, /print:hidden/); assert.match(ui, /Browser storage is unavailable/);
});
