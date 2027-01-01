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
  const localRequire = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(process.cwd(), path.resolve(path.dirname(full), request)) + '.ts');
  };
  new Function('exports', 'require', 'module', js)(mod.exports, localRequire, mod);
  return mod.exports;
}

const format = load('src/lib/backup/backupFormat.ts');
const crypto = load('src/lib/backup/backupCrypto.ts');
const dup = load('src/lib/backup/duplicates.ts');

const reading = (id, ts, value) => ({ id, timestamp: ts, timeLabel: 'x', value, unit: 'mg/dL', source: 'manual', isDemo: false });
const empty = { manualReadings: [], meals: [], insulinLogs: [], activityLogs: [], feedbackList: [] };

test('v2 backups round-trip and exclude sample data', () => {
  const b = format.createBackupV2({ ...empty, manualReadings: [reading('a', '2026-11-01T08:00:00Z', 110)] });
  assert.equal(b.schemaVersion, 2);
  assert.equal(b.recordCounts.manualReadings, 1);
  const parsed = format.parseBackup(JSON.parse(JSON.stringify(b)));
  assert.equal(parsed.sourceVersion, 2);
  assert.equal(parsed.backup.data.manualReadings.length, 1);
  assert.deepEqual(parsed.warnings, []);
});

test('v1 backups remain importable', () => {
  const v1 = { app: 'GlucoNest', schemaVersion: 1, exportedAt: '2026-11-01T00:00:00Z', data: { ...empty, manualReadings: [reading('a', '2026-11-01T08:00:00Z', 110)] } };
  const parsed = format.parseBackup(v1);
  assert.equal(parsed.sourceVersion, 1);
  assert.equal(parsed.backup.data.manualReadings.length, 1);
});

test('newer, foreign and invalid files are rejected with clear messages', () => {
  assert.throws(() => format.parseBackup({ app: 'GlucoNest', schemaVersion: 4 }), /newer version/);
  assert.throws(() => format.parseBackup({ app: 'Other', schemaVersion: 2 }), /not a supported/);
  assert.throws(() => format.parseBackup(null), /not a supported/);
  assert.throws(() => format.parseBackup({ app: 'GlucoNest', schemaVersion: 2, exportedAt: '2026-11-01T00:00:00Z', data: { ...empty, meals: [{ id: 'x' }] } }), /invalid records/);
});

test('out-of-range glucose is excluded and future dates are reported', () => {
  const now = Date.parse('2026-12-01T00:00:00Z');
  const b = format.createBackupV2({ ...empty, manualReadings: [
    reading('ok', '2026-11-30T08:00:00Z', 120),
    reading('low', '2026-11-30T09:00:00Z', 5),
    reading('hi', '2026-11-30T10:00:00Z', 900),
    reading('future', '2027-02-01T08:00:00Z', 130),
  ] });
  const parsed = format.parseBackup(b, now);
  assert.deepEqual(parsed.backup.data.manualReadings.map((r) => r.id), ['ok', 'future']);
  assert.equal(parsed.warnings.length, 2);
  assert.match(parsed.warnings[0], /2 glucose readings were excluded/);
  assert.match(parsed.warnings[1], /future/);
});

test('tampered record counts produce a warning', () => {
  const b = format.createBackupV2({ ...empty, manualReadings: [reading('a', '2026-11-01T08:00:00Z', 110)] });
  b.recordCounts.manualReadings = 9;
  assert.match(format.parseBackup(b).warnings[0], /do not match/);
});

test('encrypted backup round-trips and rejects a wrong password', async () => {
  const text = JSON.stringify(format.createBackupV2(empty));
  const file = await crypto.encryptBackup(text, 'correct horse');
  assert.equal(crypto.isEncryptedBackupFile(file), true);
  assert.ok(!text.includes(file.ciphertext));
  assert.equal(await crypto.decryptBackup(file, 'correct horse'), text);
  await assert.rejects(() => crypto.decryptBackup(file, 'wrong password'), /could not be decrypted/);
  const damaged = { ...file, ciphertext: file.ciphertext.slice(0, -4) + 'AAAA' };
  await assert.rejects(() => crypto.decryptBackup(damaged, 'correct horse'), /could not be decrypted/);
  await assert.rejects(() => crypto.encryptBackup(text, 'short'), /at least 8/);
  await assert.rejects(() => crypto.decryptBackup({ ...file, iterations: 1 }, 'correct horse'), /unsupported/);
});

test('duplicates under a different id are dropped; same-id updates are kept', () => {
  const existing = { ...empty, manualReadings: [reading('csv-1', '2026-11-01T08:00:00Z', 110)] };
  const incoming = { ...empty, manualReadings: [
    reading('bk-1', '2026-11-01T08:00:00Z', 110), // duplicate of csv-1
    reading('csv-1', '2026-11-01T08:00:00Z', 112), // same id: update
    reading('bk-2', '2026-11-01T09:00:00Z', 140), // new
    reading('bk-3', '2026-11-01T09:00:00Z', 140), // duplicate within the file
  ] };
  const { data, duplicates } = dup.removeDuplicateRecords(existing, incoming);
  assert.deepEqual(data.manualReadings.map((r) => r.id), ['csv-1', 'bk-2']);
  assert.equal(duplicates.manualReadings, 2);
  assert.equal(duplicates.total, 2);
});

test('v3 backups round-trip questions, kit and target range without losing compatibility', async () => {
  const extras = {
    appointmentQuestions: [{ id: 'q1', text: 'Synthetic question', createdAt: '2026-11-01T12:00:00Z' }],
    kit: [{ id: 'k1', label: 'Synthetic item', packed: true, expiry: '2027-05-01' }],
    targetRange: { low: 80, high: 170 },
  };
  const backup = format.createBackupV3(empty, [], extras);
  assert.equal(backup.schemaVersion, 3);
  assert.equal(backup.recordCounts.kit, 1);
  assert.equal(backup.recordCounts.appointmentQuestions, 1);
  const encrypted = await crypto.encryptBackup(JSON.stringify(backup), 'synthetic password');
  const restored = format.parseBackup(JSON.parse(await crypto.decryptBackup(encrypted, 'synthetic password')));
  assert.deepEqual(restored.extras, extras);
  assert.equal(format.parseBackup(format.createBackupV2(empty)).extras, undefined);
  for (const invalid of [
    { ...extras, kit: [{ id: 'bad', label: 'invalid', packed: 'true' }] },
    { ...extras, appointmentQuestions: [...extras.appointmentQuestions, ...extras.appointmentQuestions] },
    { ...extras, targetRange: { low: 180, high: 80 } },
  ]) {
    assert.throws(() => format.parseBackup({ ...backup, extras: invalid }), /invalid appointment/);
  }
});
