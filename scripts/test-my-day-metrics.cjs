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

const periods = load('src/lib/metrics/periods.ts');
const stats = load('src/lib/metrics/periodStats.ts');
const series = load('src/lib/metrics/chartSeries.ts');
const events = load('src/lib/metrics/chartEvents.ts');
const greeting = load('src/lib/metrics/greeting.ts');
const today = load('src/lib/metrics/todayLog.ts');

const NOW = new Date(2026, 11, 9, 15, 0, 0).getTime(); // 9 Dec 2026, 15:00 local
const MIN = 60000, DAY = 86400000;
const target = { low: 70, high: 180 };

// A CGM-like trace every 5 minutes over `hours`, ending at `end`, value from fn(i).
function cgm(end, hours, fn = () => 120) {
  const out = [];
  const n = Math.floor((hours * 60) / 5);
  for (let i = n; i >= 0; i -= 1) out.push({ source: 'nightscout', value: fn(n - i), timestamp: new Date(end - i * 5 * MIN).toISOString() });
  return out;
}
const manual = (...pairs) => pairs.map(([value, hoursAgo]) => ({ value, timestamp: new Date(NOW - hoursAgo * 60 * MIN).toISOString() }));

test('periods resolve in local time and validate custom ranges', () => {
  const today_ = periods.resolvePeriod('today', NOW);
  assert.equal(new Date(today_.start).getHours(), 0);
  assert.equal(today_.end, NOW);
  assert.equal(periods.resolvePeriod('7d', NOW).days, 7);
  assert.equal(periods.resolvePeriod('14d', NOW).start, NOW - 14 * DAY);
  assert.equal(periods.resolvePeriod('30d', NOW).days, 30);
  const custom = periods.resolvePeriod('custom', NOW, { startDate: '2026-12-01', endDate: '2026-12-03' });
  assert.equal(custom.days, 3 - 1 / 86400000 * 1);
  assert.ok(Math.abs(custom.days - 3) < 0.001);
  // End date today is capped at "now", never in the future.
  assert.equal(periods.resolvePeriod('custom', NOW, { startDate: '2026-12-08', endDate: '2026-12-31' }).end, NOW);
  for (const bad of [
    undefined, { startDate: '', endDate: '' }, { startDate: '2026-02-31', endDate: '2026-03-01' },
    { startDate: '2026-12-05', endDate: '2026-12-01' }, { startDate: '2027-01-01', endDate: '2027-01-02' },
    { startDate: '2024-01-01', endDate: '2026-12-01' },
  ]) {
    assert.equal(periods.resolvePeriod('custom', NOW, bad), null);
    assert.ok(periods.validateCustomRange(bad, NOW));
  }
  assert.equal(periods.validateCustomRange({ startDate: '2026-12-01', endDate: '2026-12-03' }, NOW), null);
});

test('no readings gives an empty result with a reason', () => {
  const s = stats.computePeriodStats([], periods.resolvePeriod('7d', NOW), target);
  assert.equal(s.kind, 'none');
  assert.equal(s.timeInRange, null);
  assert.match(s.withheld[0], /No glucose readings/);
});

test('intermittent manual readings show share of readings and never time-based metrics', () => {
  const s = stats.computePeriodStats(manual([100, 1], [200, 3], [60, 5], [150, 7]), periods.resolvePeriod('7d', NOW), target);
  assert.equal(s.kind, 'intermittent');
  assert.deepEqual({ ...s.recordedShare }, { below: 25, above: 25, inRange: 50 });
  assert.equal(s.timeInRange, null);
  assert.equal(s.gmi, null);
  assert.equal(s.cv, null);
  assert.equal(s.coveragePercent, null);
  assert.equal(s.mean, 128);
  assert.match(s.withheld[0], /not continuous monitoring/);
});

test('continuous data with good coverage reports time in range, CV and mean over 7 days', () => {
  const data = cgm(NOW, 7 * 24, (i) => (i % 2 ? 100 : 140));
  const s = stats.computePeriodStats(data, periods.resolvePeriod('7d', NOW), target);
  assert.equal(s.kind, 'continuous');
  assert.ok(s.coveragePercent >= 99);
  assert.equal(s.interpretable, true);
  assert.deepEqual({ ...s.timeInRange }, { inRange: 100, below: 0, above: 0 });
  assert.equal(s.mean, 120);
  assert.ok(s.cv > 0);
  assert.equal(s.gmi, null); // needs 14 days
  assert.match(s.withheld.join(' '), /GMI needs at least 14 days/);
});

test('GMI appears only with 14+ days at adequate coverage', () => {
  const s = stats.computePeriodStats(cgm(NOW, 14 * 24), periods.resolvePeriod('14d', NOW), target);
  assert.equal(s.gmi, Number((3.31 + 0.02392 * 120).toFixed(1)));
});

test('low coverage withholds time-based metrics and explains why', () => {
  // Three hours of readings inside a 7-day window is about 2% coverage.
  const s = stats.computePeriodStats(cgm(NOW, 3), periods.resolvePeriod('7d', NOW), target);
  assert.equal(s.kind, 'continuous');
  assert.equal(s.interpretable, false);
  assert.equal(s.timeInRange, null);
  assert.equal(s.cv, null);
  assert.equal(s.gmi, null);
  assert.match(s.withheld[0], /need at least 70% coverage/);
});

test('today is partial-day aware and never shows CV or GMI', () => {
  const s = stats.computePeriodStats(cgm(NOW, 15), periods.resolvePeriod('today', NOW), target);
  assert.equal(s.kind, 'continuous');
  assert.equal(s.interpretable, true);
  assert.ok(s.timeInRange);
  assert.equal(s.cv, null);
  assert.equal(s.gmi, null);
});

test('sample, out-of-range, future and duplicate readings are excluded', () => {
  const period = periods.resolvePeriod('7d', NOW);
  const rows = [
    ...manual([100, 1], [110, 2]),
    { value: 100, timestamp: new Date(NOW - 60 * MIN).toISOString() }, // duplicate time
    { value: 999, timestamp: new Date(NOW - 3 * 60 * MIN).toISOString() },
    { value: 5, timestamp: new Date(NOW - 4 * 60 * MIN).toISOString() },
    { value: 120, timestamp: new Date(NOW + 60 * MIN).toISOString() },
    { value: 130, timestamp: new Date(NOW - 8 * DAY).toISOString() },
    { value: 140, timestamp: 'nonsense' },
    { value: 150, timestamp: new Date(NOW - 5 * 60 * MIN).toISOString(), isDemo: true },
  ];
  assert.equal(stats.selectPeriodReadings(rows, period).length, 2);
  assert.equal(stats.selectPeriodReadings(rows, period, true).length, 3);
});

test('line plan breaks at long gaps and falls back to dots for sparse data', () => {
  const t = (m) => m * MIN;
  const split = series.planGlucoseLine([t(0), t(5), t(10), t(60), t(65), t(70)]);
  assert.equal(split.mode, 'segments');
  assert.deepEqual(split.segmentOf, [0, 0, 0, 1, 1, 1]);
  assert.equal(series.planGlucoseLine([t(0), t(300), t(600), t(900)]).mode, 'points');
  assert.equal(series.planGlucoseLine([]).segmentCount, 0);
  const many = Array.from({ length: 300 }, (_, i) => t(i * 25));
  assert.equal(series.planGlucoseLine(many).mode, 'points');
  assert.equal(series.segmentKey(3), 'seg3');
});

test('chart events combine meals, insulin, activity and low treatments within the window only', () => {
  const at = (minutesAgo) => new Date(NOW - minutesAgo * MIN).toISOString();
  const src = {
    meals: [
      { id: 'm1', timestamp: at(60), name: 'Idli and sambar', mealType: 'breakfast', totalCarbs: 45, items: [] },
      { id: 'm2', timestamp: at(30), name: 'Juice', mealType: 'hypo-treatment', totalCarbs: 15, items: [], notes: 'felt shaky' },
      { id: 'm3', timestamp: at(30), name: 'Sample', mealType: 'lunch', totalCarbs: 10, items: [], isDemo: true },
      { id: 'm4', timestamp: at(600), name: 'Old', mealType: 'dinner', totalCarbs: 10, items: [] },
    ],
    insulinLogs: [{ id: 'i1', timestamp: at(50), type: 'rapid', units: 4, brandName: 'Brand' }],
    activityLogs: [{ id: 'a1', timestamp: at(10), type: 'walk', durationMinutes: 20, intensity: 'light' }],
  };
  const list = events.buildChartEvents(src, NOW - 120 * MIN, NOW);
  assert.deepEqual(list.map((e) => e.id), ['meal-m1', 'insulin-i1', 'meal-m2', 'activity-a1']);
  assert.deepEqual(list.map((e) => e.symbol), ['M', 'I', 'L', 'A']);
  assert.equal(list[2].kind, 'hypo-treatment');
  assert.match(list[2].detail, /felt shaky/);
  assert.match(list[1].detail, /Recorded by you: 4 units/);
  assert.equal(events.buildChartEvents(src, NOW - 120 * MIN, NOW, true).length, 5);
  assert.equal(events.nearestIndex([10, 50, 90], 60), 1);
  assert.equal(events.nearestIndex([], 60), -1);
});

test('greeting follows the time of day and supportive copy stays non-judgmental', () => {
  const h = (hour) => new Date(2026, 11, 9, hour);
  assert.equal(greeting.greetingFor(h(7)), 'Good morning');
  assert.equal(greeting.greetingFor(h(13)), 'Good afternoon');
  assert.equal(greeting.greetingFor(h(20)), 'Good evening');
  assert.equal(greeting.greetingFor(h(2)), 'Good evening');
  assert.ok(greeting.SUPPORTIVE_LINES.includes('Every day tells a different glucose story.'));
  for (const line of greeting.SUPPORTIVE_LINES) {
    assert.doesNotMatch(line, /\b(good|bad|success|successful|fail|failed|failure|perfect|poor|great|well-controlled|control)\b/i);
  }
  assert.ok(greeting.SUPPORTIVE_LINES.includes(greeting.supportiveLine(h(9))));
  assert.ok(greeting.dateLine(h(9)).length > 5);
});

test('today log counts entries, excludes samples and other days, and avoids dose totals', () => {
  const now = new Date(2026, 11, 9, 15, 0, 0);
  const at = (h, d = 9) => new Date(2026, 11, d, h).toISOString();
  const s = today.summarizeTodayLog({
    readings: [
      { timestamp: at(7), timeLabel: '', value: 100, source: 'manual' },
      { timestamp: at(8), timeLabel: '', value: 110, source: 'nightscout' },
      { timestamp: at(9), timeLabel: '', value: 120, source: 'manual', isDemo: true },
      { timestamp: at(9, 8), timeLabel: '', value: 120, source: 'manual' },
    ],
    meals: [
      { id: '1', timestamp: at(8), name: 'a', mealType: 'breakfast', totalCarbs: 40.4, items: [] },
      { id: '2', timestamp: at(13), name: 'b', mealType: 'lunch', totalCarbs: 20, items: [] },
      { id: '3', timestamp: at(18), name: 'future', mealType: 'dinner', totalCarbs: 99, items: [] },
    ],
    insulinLogs: [{ id: 'i', timestamp: at(8), type: 'rapid', units: 4 }, { id: 'j', timestamp: at(13), type: 'rapid', units: 6 }],
    activityLogs: [{ id: 'a', timestamp: at(12), type: 'walk', durationMinutes: 25, intensity: 'light' }],
  }, now);
  assert.deepEqual({ ...s }, { mealCount: 2, carbsEstimateGrams: 60, insulinEntryCount: 2, activityMinutes: 25, manualGlucoseChecks: 1, hasAnyLogs: true });
  assert.equal('insulinUnits' in s, false);
  assert.equal(today.summarizeTodayLog({ readings: [], meals: [], insulinLogs: [], activityLogs: [] }, now).hasAnyLogs, false);
  assert.match(today.INCOMPLETE_LOG_NOTE, /may not reflect everything/);
});

test('dense manual, unknown and mixed readings never become time-based sensor statistics', () => {
  const period = periods.resolvePeriod('today', NOW);
  for (const source of ['manual', 'csv', undefined]) {
    const dense = cgm(NOW, 15).map(r => ({ ...r, source }));
    const result = stats.computePeriodStats(dense, period, target);
    assert.equal(result.kind, 'intermittent');
    assert.equal(result.timeInRange, null);
    assert.equal(result.cv, null);
    assert.equal(result.gmi, null);
  }
  const mixed = cgm(NOW, 15);
  mixed[10].source = 'manual';
  assert.equal(stats.computePeriodStats(mixed, period, target).kind, 'intermittent');
});

test('intermittent shares sum to 100 without inventing in-range readings', () => {
  const readings = Array.from({ length: 200 }, (_, i) => ({ value: i < 101 ? 60 : 200, timestamp: new Date(NOW - i * MIN).toISOString(), source: 'manual' }));
  const result = stats.computePeriodStats(readings, periods.resolvePeriod('today', NOW), target);
  assert.equal(result.recordedShare.inRange, 0);
  assert.equal(Object.values(result.recordedShare).reduce((a, b) => a + b), 100);
});

test('time-based buckets honor the selected target even when it crosses fixed severity thresholds', () => {
  const result = stats.computePeriodStats(cgm(NOW, 15, () => 50), periods.resolvePeriod('today', NOW), { low: 40, high: 180 });
  assert.equal(result.timeInRange.inRange, 100);
});
