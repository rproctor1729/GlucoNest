const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { JSDOM } = require('jsdom');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return originalResolve.call(this, request.startsWith('@/') ? path.resolve('src', request.slice(2)) : request, ...args);
};
for (const extension of ['.tsx', '.ts']) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(outputText, filename);
  };
}
require.extensions['.css'] = module => { module.exports = {}; };

test.before(async () => {
  const icons = await import('lucide-react');
  const load = Module._load;
  Module._load = function (request, ...args) {
    return request === 'lucide-react' ? icons : load.call(this, request, ...args);
  };
});


const { getPublishedMembers } = require('../src/data/teamMembers.ts');
const member = {
  id: 'example', firstName: 'Example', tagline: 'Example community story', role: 'Builder',
  diagnosedNote: 'Example diagnosis note', consent: true,
  story: { whoIAm: 'First part', myJourney: 'Second part', whatHelped: 'Third part', adviceForNewlyDiagnosed: 'Fourth part' },
};

test('only explicitly consented stories enter the public list', () => {
  assert.deepEqual(getPublishedMembers(), [], 'no draft people should publish');
  assert.deepEqual(getPublishedMembers([member, { ...member, consent: false }, { ...member, consent: undefined },
    { ...member, tagline: 'Add tagline here' },
    { ...member, diagnosedNote: 'Diagnosed at ___' },
    { ...member, story: { ...member.story, whoIAm: 'Add story here' } },
    { ...member, story: { ...member.story, myJourney: ' ' } }]), [member]);
});

test('About shows the team heading without the introductory panels', () => {
  const { renderToStaticMarkup } = require('react-dom/server');
  const { AppProvider } = require('../src/context/AppContext.tsx');
  const About = require('../src/components/about/AboutSection.tsx').default;
  const html = renderToStaticMarkup(React.createElement(AppProvider, { teamMembers: [member] }, React.createElement(About)));
  const page = new JSDOM(html).window.document;
  assert.equal(page.querySelector('h2').textContent, 'Built with people who live with type 1.');
  assert.equal(page.querySelector('h2 em').textContent, 'live with type 1');
  assert.doesNotMatch(page.body.textContent, /Life first|A gentler kind of tracking|Share an idea/i);
});

test('story cards, modal navigation, keyboard focus and dismissal', async t => {
  const dom = new JSDOM('<html lang="en"><head><title>Stories</title></head><body><main id="root"></main></body></html>', {
    url: 'https://gluconest.test/#about', pretendToBeVisual: true, runScripts: 'outside-only',
  });
  global.window = dom.window;
  Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
  global.document = window.document;
  global.HTMLElement = window.HTMLElement;
  global.Node = window.Node;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  global.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  const motion = new window.EventTarget();
  motion.matches = true;
  window.matchMedia = () => motion;
  // jsdom has no layout. The focus hook checks the visibility of controls.
  window.HTMLElement.prototype.getClientRects = () => [{ width: 44, height: 44 }];
  const root = require('react-dom/client').createRoot(document.querySelector('main'));
  t.after(async () => { await React.act(async () => root.unmount()); dom.window.close(); });
  const Team = require('../src/components/about/TeamSection.tsx').default;
  const render = members => React.act(async () => root.render(React.createElement(Team, { members })));
  const click = element => React.act(async () => element.click());
  const key = (key, shiftKey = false) => React.act(async () =>
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })));
  const cards = () => document.querySelectorAll('button[aria-haspopup="dialog"]');
  const dialog = () => document.querySelector('[role="dialog"]');
  await render([]);
  assert.ok(!document.querySelector('section'), 'no empty team section');
  await render([{ ...member, photo: '/example-portrait.jpg' }]);
  const portrait = document.querySelector('article img');
  assert.equal(portrait.alt, 'Portrait of Example');
  await React.act(async () => portrait.dispatchEvent(new window.Event('error')));
  assert.ok(!document.querySelector('article img'), 'failed photo should be removed');
  assert.equal(document.querySelector('article span[aria-hidden="true"]').textContent, 'E');
  // The single member is the centre card of the carousel.
  const card = document.querySelector('article');
  assert.equal(card.hasAttribute('data-centre'), true);
  assert.equal(card.getAttribute('aria-roledescription'), 'slide');
  await render([member]);
  await click(cards()[0]);
  assert.ok(!dialog().querySelector('nav'), 'single member needs no story navigation');
  await click(dialog().querySelector('button[aria-label="Close story"]'));
  for (const count of [5, 6, 8]) {
    await render(Array.from({ length: count }, (_, i) => ({ ...member, id: String(i), firstName: 'Member ' + (i + 1) })));
    // Every profile renders as a slide, but only the centre slide carries the Story button.
    assert.equal(document.querySelectorAll('article').length, count);
    assert.equal(cards().length, 1);
  }
  await click(document.querySelector('button[aria-label="Show Member 8"]'));
  const trigger = cards()[0];
  await click(trigger);
  await React.act(async () => { await new Promise(resolve => window.requestAnimationFrame(resolve)); });
  const close = dialog().querySelector('button');
  const next = dialog().querySelector('nav button:last-child');
  assert.ok(document.activeElement === close, "Expected focus: close");
  assert.equal(document.body.style.overflow, 'hidden');
  await key('Tab', true);
  assert.ok(document.activeElement === next, "Expected focus: next");
  await key('Tab');
  assert.ok(document.activeElement === close, "Expected focus: close");
  await click(next);
  assert.match(document.getElementById(dialog().getAttribute('aria-labelledby')).textContent, /Member 1/);
  await click(dialog().querySelector('nav button'));
  assert.match(dialog().textContent, /Member 8/);
  for (const value of Object.values(member.story)) assert.ok(dialog().textContent.includes(value));
  assert.equal(dialog().querySelector('blockquote').textContent, member.story.adviceForNewlyDiagnosed);
  await key('Escape');
  assert.ok(!dialog(), 'dialog should close');
  assert.ok(document.activeElement === trigger, "Expected focus: trigger");
  assert.equal(document.body.style.overflow, '');
  await click(trigger);
  await click(dialog().querySelector('blockquote'));
  assert.ok(dialog());
  await click(dialog().parentElement);
  assert.ok(!dialog(), 'dialog should close');
  assert.ok(document.activeElement === trigger, "Expected focus: trigger");
});
