const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.resolve('src', request.slice(2)) : request, ...args);
};
for (const extension of ['.ts', '.tsx', '.jsx']) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    module._compile(outputText, filename);
  };
}
require.extensions['.css'] = (module, filename) => {
  module.exports = Object.fromEntries([...fs.readFileSync(filename, 'utf8').matchAll(/\.([a-zA-Z][\w-]*)/g)].map(match => [match[1], match[1]]));
};

test('Home server-renders one responsive photograph and accessible controls', async () => {
  // Use the package's ESM export; its current CJS entry is marked as ESM under Node 26.
  const icons = await import('lucide-react');
  const originalLoad = Module._load;
  Module._load = function (request, ...args) {
    return request === 'lucide-react' ? icons : originalLoad.call(this, request, ...args);
  };
  const HeroCarousel = require(path.resolve('src/components/home/HeroCarousel.tsx')).default;
  const render = () => renderToStaticMarkup(React.createElement(HeroCarousel));
  const first = render();
  assert.equal(render(), first);
  assert.match(first, /aria-roledescription="carousel"/);
  assert.equal((first.match(/aria-roledescription="slide"/g) || []).length, 1);
  assert.equal((first.match(/<img /g) || []).length, 1);
  assert.match(first, /Play slideshow/);
  assert.match(first, /Previous photo/);
  assert.match(first, /Next photo/);
  assert.match(first, /insulin-720\.webp 720w/);
  assert.match(first, /insulin-1080\.webp 1080w/);
  assert.match(first, /fetchPriority="high"/i);
  assert.doesNotMatch(first, /checking-\d+\.webp|meter-\d+\.webp/);
  assert.doesNotMatch(first, /Illustrative reading|THE UNICORN MOMENT/);
});

test('all six responsive hero assets are valid small WebP files', () => {
  for (const photo of ['insulin', 'checking', 'meter']) {
    for (const width of [720, 1080]) {
      const bytes = fs.readFileSync(path.resolve(`public/images/hero/${photo}-${width}.webp`));
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
      assert.ok(bytes.length <= 90 * 1024, `${photo}-${width}: ${bytes.length} bytes`);
    }
  }
});
