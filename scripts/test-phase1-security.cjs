const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { JSDOM } = require('jsdom');
const { act } = React;

const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(this, name.startsWith('@/') ? path.resolve('src', name.slice(2)) : name, ...args);
};
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (mod, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    mod._compile(outputText, filename);
  };
}
require.extensions['.css'] = mod => { mod.exports = {}; };

test.before(async () => {
  const icons = await import('lucide-react');
  const load = Module._load;
  Module._load = function (name, ...args) { return name === 'lucide-react' ? icons : load.call(this, name, ...args); };
});

async function mount(t, children, seed = () => {}) {
  const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', {
    url: 'https://gluconest.test/#my-day', pretendToBeVisual: true, runScripts: 'outside-only',
  });
  global.window = dom.window;
  global.document = dom.window.document;
  Object.defineProperty(global, 'navigator', { configurable: true, value: window.navigator });
  global.HTMLElement = window.HTMLElement;
  global.Node = window.Node;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  global.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  window.matchMedia = () => ({ matches: false });
  window.scrollTo = () => {};
  seed(window.localStorage);
  const { AppProvider, useApp } = require('../src/context/AppContext.tsx');
  const root = require('react-dom/client').createRoot(document.querySelector('main'));
  let state;
  function Observe() { state = useApp(); return children(); }
  t.after(async () => { await act(async () => root.unmount()); dom.window.close(); });
  await act(async () => root.render(React.createElement(AppProvider, null, React.createElement(Observe))));
  return { state: () => state };
}
const click = element => act(async () => {
  assert.ok(element, 'expected an interactive element');
  element.click();
});
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text);
const type = (input, value) => act(async () => {
  assert.ok(input);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
});
const waitFor = async predicate => {
  for (let i = 0; i < 150; i++) {
    if (predicate()) return;
    await act(async () => { await new Promise(resolveDelay => setTimeout(resolveDelay, 20)); });
  }
  assert.ok(predicate(), 'timed out waiting for operation');
};

test('pending SOS hides draft instructions and timer, and can be reached during onboarding', async t => {
  const Hypo = require('../src/components/hypo/HypoEmergencyModal.tsx').default;
  const Onboarding = require('../src/components/layout/OnboardingDialog.tsx').default;
  await mount(t, () => React.createElement(React.Fragment, null, React.createElement(Onboarding), React.createElement(Hypo)));
  assert.ok(document.querySelector('#onboarding-title'));
  await click(document.querySelector('button[aria-label="Open Hypo SOS"]'));
  const dialog = document.querySelector('[role="dialog"]');
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
  assert.ok(dialog.querySelector('a[href="tel:112"]'));
  assert.match(dialog.textContent, /awaiting review/);
  assert.match(dialog.textContent, /unavailable until review is complete/);
  assert.doesNotMatch(dialog.textContent, /Take fast-acting carbohydrate|Start 15 min timer|Give glucagon/);
  assert.equal(dialog.querySelector('[role="timer"]'), null);
  assert.equal(document.querySelector('#onboarding-title'), null);
  await click(dialog.querySelector('button[aria-label="Close Hypo SOS"]'));
  assert.ok(document.querySelector('#onboarding-title'), 'onboarding resumes');
});

test('encrypted export and restore safety copy are defaults; plaintext needs explicit consent', async t => {
  const Privacy = require('../src/components/privacy/PrivacyDataSection.tsx').default;
  const { LOCAL_DATA_KEYS } = require('../src/lib/localData.ts');
  const { createBackupV2 } = require('../src/lib/backup/backupFormat.ts');
  const { encryptBackup, decryptBackup } = require('../src/lib/backup/backupCrypto.ts');
  const reading = (id, value) => ({ id, value, timestamp: '2026-01-01T00:00:00Z', timeLabel: '00:00', source: 'manual', unit: 'mg/dL' });
  const original = reading('synthetic-original', 101);
  const incoming = reading('synthetic-incoming', 102);
  const empty = { manualReadings: [], meals: [], insulinLogs: [], activityLogs: [], feedbackList: [] };
  const questions = [{ id: 'synthetic-q', text: 'Synthetic question', createdAt: '2026-01-01T00:00:00Z' }];
  const kit = [{ id: 'synthetic-k', label: 'Synthetic item', packed: false }];
  const view = await mount(t, () => React.createElement(Privacy), storage => {
    storage.setItem(LOCAL_DATA_KEYS.readings, JSON.stringify([original]));
    storage.setItem(LOCAL_DATA_KEYS.appointmentQuestions, JSON.stringify(questions));
    storage.setItem(LOCAL_DATA_KEYS.kit, JSON.stringify(kit));
  });

  const downloads = [];
  const blobs = new Map();
  const createUrl = URL.createObjectURL;
  const revokeUrl = URL.revokeObjectURL;
  const linkClick = window.HTMLAnchorElement.prototype.click;
  URL.createObjectURL = blob => { const url = 'blob:test/' + blobs.size; blobs.set(url, blob); return url; };
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ name: this.download, blob: blobs.get(this.href) }); };
  t.after(() => { URL.createObjectURL = createUrl; URL.revokeObjectURL = revokeUrl; window.HTMLAnchorElement.prototype.click = linkClick; });

  const exportSection = () => document.querySelector('section[aria-labelledby="export-heading"]');
  assert.equal(exportSection().querySelector('input[type="checkbox"]').checked, true);
  assert.equal(button('Export encrypted backup').disabled, true);
  await type(exportSection().querySelector('input[type="password"]'), 'test passphrase');
  await click(button('Export encrypted backup'));
  await waitFor(() => downloads.length === 1 && button('Export encrypted backup').disabled);
  assert.match(downloads[0].name, /\.encrypted\.json$/);
  const firstFile = JSON.parse(await downloads[0].blob.text());
  assert.equal(firstFile.encrypted, true);
  const firstBackup = JSON.parse(await decryptBackup(firstFile, 'test passphrase'));
  assert.equal(firstBackup.data.manualReadings[0].id, original.id);
  assert.equal(firstBackup.schemaVersion, 3);
  assert.deepEqual(firstBackup.extras.appointmentQuestions, questions);
  assert.deepEqual(firstBackup.extras.kit, kit);
  assert.equal(exportSection().querySelector('input[type="password"]').value, '');

  await click(exportSection().querySelector('input[type="checkbox"]'));
  assert.equal(button('Export unencrypted backup').disabled, true);
  await click(exportSection().querySelectorAll('input[type="checkbox"]')[1]);
  assert.equal(button('Export unencrypted backup').disabled, false);
  await click(button('Export unencrypted backup'));
  await waitFor(() => downloads.length === 2);
  assert.doesNotMatch(downloads[1].name, /\.encrypted\.json$/);
  assert.equal(JSON.parse(await downloads[1].blob.text()).data.manualReadings[0].id, original.id);
  assert.equal(exportSection().querySelector('input[type="checkbox"]').checked, true);

  const incomingFile = await encryptBackup(JSON.stringify(createBackupV2({ ...empty, manualReadings: [incoming] })), 'incoming passphrase');
  const fileInput = document.querySelector('input[type="file"]');
  const content = JSON.stringify(incomingFile);
  Object.defineProperty(fileInput, 'files', { configurable: true, value: [{ size: content.length, text: async () => content }] });
  await act(async () => fileInput.dispatchEvent(new window.Event('change', { bubbles: true })));
  const restoreSection = () => document.querySelector('section[aria-labelledby="restore-heading"]');
  await type(restoreSection().querySelector('input[type="password"]'), 'incoming passphrase');
  await click(button('Unlock backup'));
  await waitFor(() => Boolean(button('Confirm restore')));
  assert.equal(button('Confirm restore').disabled, true);
  assert.equal(restoreSection().querySelector('input[type="checkbox"]').checked, true);
  assert.equal(downloads.length, 2, 'unlocking never exports anything');
  await type(restoreSection().querySelector('input[type="password"]'), 'safety passphrase');
  await click(button('Confirm restore'));
  await waitFor(() => downloads.length === 3 && !button('Confirm restore'));
  assert.match(downloads[2].name, /^GlucoNest-before-restore-.*\.encrypted\.json$/);
  const safety = JSON.parse(await decryptBackup(JSON.parse(await downloads[2].blob.text()), 'safety passphrase'));
  assert.deepEqual(safety.data.manualReadings.map(r => r.id), [original.id]);
  assert.deepEqual(safety.extras.appointmentQuestions, questions);
  assert.deepEqual(safety.extras.kit, kit);
  assert.deepEqual(view.state().appointmentQuestions, questions);
  assert.deepEqual(view.state().kitItems, kit);
  assert.deepEqual(view.state().manualReadings.map(r => r.id).sort(), [incoming.id, original.id].sort());
});

test('production headers restrict images, retain configurable Nightscout HTTPS, and enable HSTS', async () => {
  const config = (await import('../next.config.mjs')).default;
  assert.equal(config.poweredByHeader, false);
  const before = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    const rules = await config.headers();
    const headers = Object.fromEntries(rules.find(rule => rule.source === '/:path*').headers.map(h => [h.key, h.value]));
    assert.equal(headers['Strict-Transport-Security'], 'max-age=31536000');
    assert.match(headers['Content-Security-Policy'], /img-src 'self' data: blob:;/);
    assert.match(headers['Content-Security-Policy'], /connect-src 'self' https:;/);
    assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-eval/);
  } finally {
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
});
