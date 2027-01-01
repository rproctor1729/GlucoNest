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

const ns = load('src/lib/integrations/nightscout.ts');
const status = load('src/lib/integrations/nightscoutStatus.ts');
const timer = load('src/utils/wallClockTimer.ts');

const NOW = Date.parse('2026-12-08T12:00:00Z');
const iso = (minutesAgo) => new Date(NOW - minutesAgo * 60000).toISOString();

test('diagnostics count every kind of rejected entry and exclude future readings', () => {
  const payload = [
    { sgv: 110, dateString: iso(5), _id: 'a' },
    { sgv: 110, dateString: iso(5), _id: 'dup' },            // duplicate timestamp
    { sgv: 130, dateString: iso(-60) },                      // 1 hour in the future
    { sgv: 130 },                                            // no timestamp
    { sgv: 5, dateString: iso(10) },                         // invalid value
    { sgv: 'abc', dateString: iso(15) },                     // invalid value
    null,                                                    // malformed
    { sgv: 100, dateString: iso(20), _id: 'b' },
  ];
  const { readings, diagnostics } = ns.parseNightscoutEntriesDetailed(payload, NOW);
  assert.deepEqual(readings.map((r) => r.id), ['b', 'a']);
  assert.deepEqual(
    { ...diagnostics },
    { received: 8, accepted: 2, malformed: 1, missingTimestamp: 1, invalidValue: 2, futureDated: 1, duplicates: 1, reordered: false }
  );
});

test('a small clock skew is tolerated but out-of-order responses are flagged and sorted', () => {
  const payload = [
    { sgv: 100, dateString: iso(-3) },   // 3 min ahead: within tolerance
    { sgv: 120, dateString: iso(30) },
    { sgv: 110, dateString: iso(10) },   // breaks the descending order
  ];
  const { readings, diagnostics } = ns.parseNightscoutEntriesDetailed(payload, NOW);
  assert.equal(diagnostics.futureDated, 0);
  assert.equal(diagnostics.reordered, true);
  assert.deepEqual(readings.map((r) => r.value), [120, 110, 100]);
});

test('freshness never presents an old reading as current', () => {
  assert.equal(status.describeFreshness(iso(2), NOW).level, 'current');
  assert.equal(status.describeFreshness(iso(10), NOW).level, 'current');
  assert.equal(status.describeFreshness(iso(11), NOW).level, 'delayed');
  assert.equal(status.describeFreshness(iso(31), NOW).level, 'stale');
  assert.match(status.describeFreshness(iso(125), NOW).label, /Not your current glucose/);
  assert.equal(status.describeFreshness(null, NOW).level, 'unavailable');
  assert.equal(status.describeFreshness('not a date', NOW).level, 'unavailable');
  assert.equal(status.describeFreshness(iso(-2), NOW).ageMinutes, null);
  assert.equal(status.describeFreshness(iso(-2), NOW).level, 'unavailable');
});

test('coverage summarises count and span; diagnostics notes are only produced when needed', () => {
  const c = status.describeCoverage([{ timestamp: iso(0) }, { timestamp: iso(180) }, { timestamp: 'bad' }]);
  assert.equal(c.count, 2);
  assert.equal(c.spanHours, 3);
  assert.equal(status.describeCoverage([]).count, 0);
  const clean = { malformed: 0, missingTimestamp: 0, invalidValue: 0, futureDated: 0, duplicates: 0, reordered: false };
  assert.deepEqual(status.describeDiagnostics(clean), []);
  assert.equal(status.describeDiagnostics({ ...clean, futureDated: 2, reordered: true }).length, 2);
});

test('wall-clock timer stays correct when ticks are skipped', () => {
  let state = timer.startCountdown(timer.createCountdown(15 * 60 * 1000), 1000);
  assert.equal(timer.remainingSeconds(state, 1000), 900);
  // The tab was suspended for 10 minutes: no ticks, but elapsed time is respected.
  assert.equal(timer.remainingSeconds(state, 1000 + 10 * 60 * 1000), 300);
  assert.equal(timer.hasFinished(state, 1000 + 14 * 60 * 1000), false);
  assert.equal(timer.hasFinished(state, 1000 + 15 * 60 * 1000), true);
  assert.equal(timer.remainingSeconds(state, 1000 + 99 * 60 * 1000), 0);
  // Pause keeps what is left; resume continues from it.
  state = timer.pauseCountdown(state, 1000 + 5 * 60 * 1000);
  assert.equal(timer.isRunning(state), false);
  assert.equal(timer.remainingSeconds(state, 999999999), 600);
  state = timer.startCountdown(state, 50_000_000);
  assert.equal(timer.remainingSeconds(state, 50_000_000 + 60_000), 540);
  // Starting a finished countdown restarts it; reset restores the full duration.
  const done = { durationMs: 900000, endsAt: null, remainingMs: 0 };
  assert.equal(timer.remainingSeconds(timer.startCountdown(done, 0), 0), 900);
  assert.equal(timer.remainingSeconds(timer.resetCountdown(state), 0), 900);
  assert.equal(timer.formatClock(905), '15:05');
  assert.equal(timer.formatClock(-4), '00:00');
});
