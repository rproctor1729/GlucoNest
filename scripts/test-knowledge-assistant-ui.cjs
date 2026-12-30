const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs');
const ui = fs.readFileSync('src/components/knowledge/KnowledgeAssistant.tsx', 'utf8');
const hub = fs.readFileSync('src/components/knowledge/KnowledgeHub.tsx', 'utf8');
test('assistant is on the hub landing page only', () => { assert.match(hub, /!listing && !kind && <KnowledgeAssistant \/>/); });
test('assistant is local, announces results, and can open Hypo SOS', () => {
  assert.match(ui, /aria-live="polite"/); assert.match(ui, /setIsHypoModalOpen\(true\)/);
  assert.doesNotMatch(ui, /fetch\(|XMLHttpRequest|sendBeacon/);
  assert.match(ui, /not sent anywhere/);
});
