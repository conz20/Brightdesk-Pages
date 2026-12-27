"use strict";

// The ribbon gets smaller instead of scrolling sideways when the window is narrow.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  applyUntilFits,
  fitToWidth,
  watch,
  GALLERY_KEEPS,
} = require("../src/pages-ribbon-fit");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("steps are applied in order only until the ribbon fits", () => {
  let width = 1000;
  const applied = [];
  const steps = [300, 200, 400, 100].map((saves, index) => () => {
    applied.push(index);
    width -= saves;
  });
  assert.equal(
    applyUntilFits(() => width > 520, steps),
    2,
  );
  assert.deepEqual(applied, [0, 1]);
});

test("nothing changes when the ribbon already fits", () => {
  let called = false;
  assert.equal(
    applyUntilFits(() => false, [() => (called = true)]),
    0,
  );
  assert.equal(called, false);
});

test("when every step is used the ribbon keeps its last resort instead of looping", () => {
  let used = 0;
  assert.equal(
    applyUntilFits(() => true, [() => used++, () => used++]),
    2,
  );
  assert.equal(used, 2);
});

test("galleries keep a few samples, and a missing ribbon is ignored", () => {
  assert.equal(GALLERY_KEEPS, 3);
  assert.equal(fitToWidth(null), 0);
  assert.doesNotThrow(() => watch(null));
});

test("the order is galleries, then icon-only small buttons, then groups folded from the right, never the first", () => {
  const source = read("pages-ribbon-fit.js");
  const gallery = source.indexOf(".pages-style-preview, .pages-design-card");
  const icons = source.indexOf('toolbar.classList.add("ribbon-fit-icons")');
  const folds = source.search(
    /index >= 1; index -= 1\)\s*steps\.push\(\(\) => fold\(/,
  );
  assert.ok(gallery > 0 && icons > gallery && folds > icons, "steps in order");
});

test("Pages loads the ribbon fit and runs it after drawing each tab", () => {
  const page = read("index.html");
  assert.ok(
    page.indexOf('src="pages-ribbon-fit.js"') > 0 &&
      page.indexOf('src="pages-ribbon-fit.js"') < page.indexOf('src="app.js"'),
  );
  const app = read("app.js");
  assert.match(
    app,
    /ribbonFit\.watch\(toolbar\);\s*ribbonFit\.fitToWidth\(toolbar\);/,
  );
});

test("hidden button names stay readable to screen readers and an opened group shows everything", () => {
  const look = read("pages-look.css");
  assert.match(
    look,
    /ribbon-fit-icons \.pages-tool-small \.tool-caption \{\s*position: absolute;[^}]*clip-path: inset\(50%\)/,
  );
  assert.match(
    look,
    /\.ribbon-group\.is-folded > \.pages-ribbon-folded-row \{ display: none; \}/,
  );
  assert.match(
    look,
    /\.ribbon-group\.is-folded\.is-open > \.pages-ribbon-folded-row \{\s*position: fixed;/,
  );
  assert.match(
    look,
    /\.ribbon-group\.is-open \.is-squeezed \{ display: flex; \}/,
  );
  const source = read("pages-ribbon-fit.js");
  assert.match(source, /setAttribute\("aria-expanded", "true"\)/);
  assert.match(source, /event\.key === "Escape"/);
});

test("after folding, folded groups open again wherever they now fit, so no space is left empty", () => {
  const source = read("pages-ribbon-fit.js");
  assert.match(source, /const used = applyUntilFits\(overflows, stepsFor\(toolbar\)\);\s*refill\(toolbar, overflows\);/);
  assert.match(source, /unfold\(group\);\s*if \(overflows\(\)\) fold\(group\);/);
});
