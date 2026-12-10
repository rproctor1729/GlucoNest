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

const tl = load('src/lib/timeline/timeline.ts');
const local = load('src/lib/localData.ts');
const backup = load('src/lib/backup/backupFormat.ts');
const dups = load('src/lib/backup/duplicates.ts');

const at = (h, m = 0, day = 9) => new Date(2026, 11, day, h, m).toISOString();
const empty = { readings: [], meals: [], insulinLogs: [], activityLogs: [], notes: [] };
const manual = (id, ts_, value, extra = {}) => ({ id, timestamp: ts_, timeLabel: 'x', value, unit: 'mg/dL', source: 'manual', ...extra });

test('a day is rebuilt in time order from the existing records, matching the brief example', () => {
  const events = tl.buildTimeline({
    readings: [manual('r1', at(7, 30), 110), manual('r2', at(9, 30), 140)],
    meals: [{ id: 'm1', timestamp: at(8), name: 'Idli and sambar', mealType: 'breakfast', totalCarbs: 45, items: [] }],
    insulinLogs: [{ id: 'i1', timestamp: at(8, 10), type: 'rapid', units: 4 }],
    activityLogs: [{ id: 'a1', timestamp: at(17, 30), type: 'walk', durationMinutes: 30, intensity: 'light' }],
    notes: [],
  });
  assert.deepEqual(events.map((e) => e.title), [
    'Glucose reading recorded', 'Breakfast: Idli and sambar', 'Insulin entry recorded', 'Glucose reading recorded', 'Walking activity',
  ]);
  assert.deepEqual(events.map((e) => e.kind), ['glucose', 'meal', 'insulin', 'glucose', 'activity']);
});

test('event ids match the glucose chart markers so the chart can link to the timeline', () => {
  const events = tl.buildTimeline({
    ...empty,
    meals: [{ id: 'm1', timestamp: at(8), name: 'Juice', mealType: 'hypo-treatment', totalCarbs: 15, items: [] }],
    insulinLogs: [{ id: 'i1', timestamp: at(9), type: 'rapid', units: 2 }],
    activityLogs: [{ id: 'a1', timestamp: at(10), type: 'yoga', durationMinutes: 20, intensity: 'light' }],
  });
  assert.deepEqual(events.map((e) => e.id), ['meal-m1', 'insulin-i1', 'activity-a1']);
  assert.equal(events[0].kind, 'hypo-treatment');
  assert.equal(events[0].title, 'Low treatment: Juice');
});

test('sensor readings are grouped per hour while personal readings stay individual', () => {
  const sensor = (min, value) => ({ id: `s${min}`, timestamp: at(10, min), timeLabel: 'x', value, source: 'nightscout' });
  const events = tl.buildTimeline({
    ...empty,
    readings: [sensor(0, 100), sensor(5, 120), sensor(55, 90), { ...sensor(0, 150), id: 's-next', timestamp: at(11, 0) }, manual('mine', at(10, 20), 111)],
  });
  const groups = events.filter((e) => e.glucose?.grouped);
  assert.equal(groups.length, 1);
  assert.deepEqual({ ...groups[0].glucose }, { count: 3, min: 90, max: 120, first: 100, last: 90, grouped: true });
  assert.equal(groups[0].canDelete, false);
  assert.equal(events.filter((e) => e.kind === 'glucose').length, 3); // hour group, single sensor, personal
  const mine = events.find((e) => e.sourceId === 'mine');
  assert.equal(mine.canDelete, true);
  assert.equal(mine.edit, null);
});

test('sample records are hidden by default and are never editable or deletable', () => {
  const src = {
    ...empty,
    meals: [{ id: 'd', timestamp: at(8), name: 'Sample', mealType: 'lunch', totalCarbs: 10, items: [], isDemo: true }],
    insulinLogs: [{ id: 'i', timestamp: at(9), type: 'rapid', units: 1 }],
  };
  assert.deepEqual(tl.buildTimeline(src).map((e) => e.id), ['insulin-i']);
  const withSample = tl.buildTimeline(src, true);
  const sample = withSample.find((e) => e.id === 'meal-d');
  assert.equal(sample.isSample, true);
  assert.equal(sample.edit, null);
  assert.equal(sample.canDelete, false);
  assert.equal(withSample.find((e) => e.id === 'insulin-i').edit, 'quick-log');
});

test('invalid timestamps are skipped rather than shown at a wrong time', () => {
  const events = tl.buildTimeline({ ...empty, meals: [{ id: 'x', timestamp: 'nope', name: 'x', mealType: 'lunch', totalCarbs: 1, items: [] }] });
  assert.equal(events.length, 0);
});

test('notes and sensor changes are separate kinds, editable inline', () => {
  const events = tl.buildTimeline({
    ...empty,
    notes: [
      { id: 'n1', timestamp: at(7), category: 'sleep', content: 'Woke up twice' },
      { id: 'n2', timestamp: at(8), category: 'site-change', content: 'New sensor on left arm' },
    ],
  });
  assert.deepEqual(events.map((e) => e.kind), ['note', 'sensor-change']);
  assert.equal(events[0].title, 'Note: Woke up twice');
  assert.equal(events[1].title, 'Sensor or site change');
  assert.ok(events.every((e) => e.edit === 'inline' && e.canDelete));
});

test('day filtering, navigation and kind filters', () => {
  const events = tl.buildTimeline({
    ...empty,
    readings: [manual('a', at(8, 0, 8), 100), manual('b', at(8, 0, 9), 110), manual('c', at(23, 59, 9), 120)],
    insulinLogs: [{ id: 'i', timestamp: at(9, 0, 9), type: 'rapid', units: 3 }],
  });
  assert.equal(tl.localDateKey(new Date(2026, 11, 9, 12).getTime()), '2026-12-09');
  assert.deepEqual(tl.eventsForDay(events, '2026-12-09').map((e) => e.sourceId), ['b', 'i', 'c']);
  assert.equal(tl.eventsForDay(events, '2026-12-10').length, 0);
  assert.deepEqual(tl.filterByKinds(events, new Set(['glucose'])).map((e) => e.kind), ['insulin']);
  assert.equal(tl.filterByKinds(events, new Set()).length, 4);
  assert.equal(tl.latestDateWithEvents(events, '2026-12-09'), '2026-12-09');
  assert.equal(tl.latestDateWithEvents(events, '2026-12-08'), '2026-12-08');
  assert.equal(tl.latestDateWithEvents(events, '2026-12-01'), null);
  assert.equal(tl.eventCountsByDate(events).get('2026-12-09'), 3);
});

test('date arithmetic is calendar based and tolerant of bad input', () => {
  assert.equal(tl.shiftDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(tl.shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(tl.shiftDateKey('2024-03-01', -1), '2024-02-29');
  assert.equal(tl.shiftDateKey('2026-03-08', 1), '2026-03-09');
  assert.equal(tl.shiftDateKey('garbage', 1), 'garbage');
  assert.equal(tl.parseDateKey('2026-02-31'), null);
  assert.equal(tl.timestampFromDateAndTime('2026-12-09', '07:30'), new Date(2026, 11, 9, 7, 30).toISOString());
  for (const bad of [['2026-12-09', '25:00'], ['2026-12-09', '7:30'], ['2026-13-01', '07:30'], ['x', '07:30']]) {
    assert.equal(tl.timestampFromDateAndTime(...bad), null);
  }
});

test('note validation rejects empty, oversized, sample and unknown-category notes', () => {
  const ok = { id: 'n', timestamp: at(7), category: 'general', content: 'Felt tired' };
  assert.equal(local.isNoteLogEntry(ok), true);
  assert.equal(local.isNoteLogEntry({ ...ok, content: '   ' }), false);
  assert.equal(local.isNoteLogEntry({ ...ok, content: 'x'.repeat(1001) }), false);
  assert.equal(local.isNoteLogEntry({ ...ok, category: 'secret' }), false);
  assert.equal(local.isNoteLogEntry({ ...ok, isDemo: true }), false);
  assert.equal(local.isNoteLogEntry({ ...ok, timestamp: 'bad' }), false);
  assert.equal(local.isNoteLogEntry({ ...ok, id: '' }), false);
  assert.equal(local.LOCAL_DATA_KEYS.notes, 'gluconest_notes');
});

test('notes travel in backups, older backups still restore, invalid notes are rejected', () => {
  const data = { manualReadings: [], meals: [], insulinLogs: [], activityLogs: [], feedbackList: [] };
  const note = { id: 'n1', timestamp: at(7), category: 'general', content: 'Felt tired' };
  const sample = { ...note, id: 'n2', isDemo: true };
  const b = backup.createBackupV2(data, [note, sample]);
  assert.equal(b.recordCounts.notes, 2);
  assert.deepEqual(b.notes.map((n) => n.id), ['n1']);
  const parsed = backup.parseBackup(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(parsed.notes.map((n) => n.id), ['n1']);
  const withoutNotes = JSON.parse(JSON.stringify(b));
  delete withoutNotes.notes;
  assert.deepEqual(backup.parseBackup(withoutNotes).notes, []);
  assert.throws(() => backup.parseBackup({ ...JSON.parse(JSON.stringify(b)), notes: [{ id: 'x' }] }), /invalid note records/);
  assert.throws(() => backup.parseBackup({ ...JSON.parse(JSON.stringify(b)), notes: 'nope' }), /invalid note records/);
});

test('duplicate notes under another id are skipped; same-id notes update', () => {
  const base = { timestamp: at(7), category: 'general', content: 'Felt tired' };
  const { notes, duplicates } = dups.removeDuplicateNotes(
    [{ id: 'a', ...base }],
    [{ id: 'b', ...base, content: '  felt tired ' }, { id: 'a', ...base, content: 'Edited' }, { id: 'c', ...base, content: 'Other' }]
  );
  assert.deepEqual(notes.map((n) => n.id), ['a', 'c']);
  assert.equal(duplicates, 1);
});
