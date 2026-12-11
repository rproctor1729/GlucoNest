const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const ui = fs.readFileSync('src/components/insights/InsightsSection.tsx', 'utf8');
test('patterns card is wired, explainable and carries the disclaimer', () => {
  assert.match(ui, /detectInsights\(personalReadings/);
  assert.match(ui, /Why am I seeing this\?/);
  assert.match(ui, /patterns\.disclaimer/);
});
test('patterns use only personal (non-sample) readings', () => {
  assert.match(ui, /dataSource === 'demo' \? \[\] : readings\.filter/);
});
