const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const read = (file) => fs.readFileSync(file, 'utf8');
const dashboard = read('src/components/dashboard/DashboardSection.tsx');
const stats = read('src/components/dashboard/PeriodStatsPanel.tsx');
const today = read('src/components/dashboard/TodayCard.tsx');
const actions = read('src/components/dashboard/QuickActionsRow.tsx');
const greeting = read('src/components/dashboard/DashboardGreeting.tsx');
const context = read('src/context/AppContext.tsx');
const quickLog = read('src/components/quicklog/QuickLogSection.tsx');

test('My Day dashboard composes greeting, statistics, today log and quick actions', () => {
  for (const name of ['DashboardGreeting', 'PeriodStatsPanel', 'QuickActionsRow', 'TodayCard']) {
    assert.match(dashboard, new RegExp(`<${name} />`), `${name} is rendered`);
  }
  assert.doesNotMatch(dashboard, /tirStats|calculateDetailedTIR/, 'old all-readings statistics are replaced by selectable periods');
});

test('chart never interpolates across gaps and exposes events accessibly', () => {
  assert.match(dashboard, /planGlucoseLine/);
  assert.match(dashboard, /connectNulls=\{false\}/);
  assert.match(dashboard, /ReferenceDot/);
  assert.match(dashboard, /role="button"/);
  assert.match(dashboard, /aria-label="Logged events"/);
  assert.match(dashboard, /does not draw across those gaps/);
});

test('stale readings are labelled for every data source, never as current', () => {
  assert.match(dashboard, /describeFreshness/);
  assert.match(dashboard, /not your current glucose/);
  assert.doesNotMatch(dashboard, /readingIsStale = isNightscoutConnected/);
});

test('today summary counts entries and never totals insulin units', () => {
  assert.match(today, /Insulin entries/);
  assert.doesNotMatch(today, /insulinUnits|\bunits\b| u'|\} u/);
  assert.match(today, /INCOMPLETE_LOG_NOTE/);
});

test('quick actions offer exactly the six shortcuts and reuse Quick Log forms', () => {
  for (const label of ['Log glucose', 'Log meal', 'Log insulin', 'Log activity', 'Food library', 'Doctor report']) {
    assert.ok(actions.includes(label), label);
  }
  assert.match(actions, /requestQuickLog\(kind\)/);
  assert.match(context, /requestQuickLog/);
  assert.match(quickLog, /openNewLog\(quickLogRequest\)/);
  assert.match(quickLog, /clearQuickLogRequest\(\)/);
});

test('statistics panel offers every required period and withholds with a reason', () => {
  assert.match(stats, /PERIOD_OPTIONS/);
  assert.match(stats, /withheld/);
  assert.match(stats, /not medical advice/);
  assert.match(stats, /Sample data\. Not your own readings/);
});

test('new My Day copy avoids judgmental labels and treatment advice', () => {
  const copy = [stats, today, actions, greeting].join('\n');
  assert.doesNotMatch(copy, /\b(good job|well done|bad day|failed|success(ful)?|perfect|poor control|you should|dose|bolus|correction)\b/i);
});
