const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

const code = ts.transpileModule(fs.readFileSync('src/utils/carousel.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const loaded = { exports: {} };
new Function('exports', 'require', 'module', code)(loaded.exports, require, loaded);
const { carouselIndex, canRotateCarousel } = loaded.exports;

test('carousel wraps forwards and backwards without an invalid slide', () => {
  assert.equal(carouselIndex(3, 3), 0);
  assert.equal(carouselIndex(-1, 3), 2);
  assert.equal(carouselIndex(7, 3), 1);
  assert.equal(carouselIndex(2, 0), 0);
  assert.equal(carouselIndex(NaN, 3), 0);
});

test('autoplay waits for visible, loaded images and stops for pause or hover', () => {
  const ready = { requested: true, hovered: false, visible: true, inView: true, ready: true };
  assert.equal(canRotateCarousel(ready), true);
  for (const state of [
    { requested: false }, { hovered: true }, { visible: false }, { inView: false }, { ready: false },
  ]) assert.equal(canRotateCarousel({ ...ready, ...state }), false);
});
