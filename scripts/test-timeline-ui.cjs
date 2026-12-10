const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const ui = fs.readFileSync('src/components/dashboard/TimelineSection.tsx', 'utf8');
const dash = fs.readFileSync('src/components/dashboard/DashboardSection.tsx', 'utf8');
test('timeline is mounted in My Day and chart markers can focus it', () => {
  assert.match(dash, /<TimelineSection focus=\{timelineFocus\}/);
  assert.match(dash, /Show in timeline/);
});
test('timeline UI is accessible and uses existing records', () => {
  assert.match(ui, /aria-expanded/); assert.match(ui, /aria-pressed/);
  assert.match(ui, /requestQuickLog/); assert.match(ui, /deleteManualReading/);
  assert.match(ui, /Delete this record permanently\?/);
  assert.doesNotMatch(ui, /localStorage|persistLocalValue/);
});
test('timeline never suggests doses', () => {
  assert.match(ui, /does not suggest or check insulin doses/);
  assert.doesNotMatch(ui, /\b(good|bad|failed|success)\b/i);
});
