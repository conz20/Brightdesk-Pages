"use strict";

// While the ribbon is collapsed, a tab opens its commands for a moment over the page, as in Word.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ribbonControls = require("../src/pages-ribbon-controls");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("a tab opens a collapsed ribbon for a moment, and a command, a click outside or Escape closes it", () => {
  assert.equal(ribbonControls.nextPeek(true, false, "tab"), true);
  for (const happening of ["command", "outside", "escape", "toggle"])
    assert.equal(
      ribbonControls.nextPeek(true, true, happening),
      false,
      happening,
    );
  assert.equal(ribbonControls.nextPeek(true, true, "something else"), true);
});

test("a ribbon that is showing is never opened for a moment", () => {
  for (const happening of ["tab", "command", "outside", "escape", "toggle"])
    assert.equal(
      ribbonControls.nextPeek(false, true, happening),
      false,
      happening,
    );
});

test("an opened collapsed ribbon shows its commands, and only in Pages", () => {
  const opened = ribbonControls.getPresentationState("pages", true, true);
  assert.deepEqual(
    { ...opened },
    { collapsed: true, peeking: true, toolbarHidden: false, expanded: false },
  );
  const closed = ribbonControls.getPresentationState("pages", true);
  assert.deepEqual(
    { ...closed },
    { collapsed: true, peeking: false, toolbarHidden: true, expanded: false },
  );
  const showing = ribbonControls.getPresentationState("pages", false, true);
  assert.equal(showing.peeking, false);
  assert.equal(
    ribbonControls.getPresentationState("sheets", true, true).peeking,
    false,
  );
});

test("the window opens the ribbon from a tab and closes it after a command, a click outside or Escape", () => {
  const app = read("app.js");
  assert.match(
    app,
    /state\.ribbonPeek = pagesRibbonControls\.nextPeek\(state\.ribbonCollapsed, state\.ribbonPeek, 'tab'\);\s*renderToolbar\(\);\s*applyPagesRibbonCollapsed\(\);/,
  );
  assert.match(app, /closePagesRibbonPeek\('command'\)/);
  assert.match(app, /closePagesRibbonPeek\('outside'\)/);
  assert.match(app, /closePagesRibbonPeek\('escape'\)/);
  // Buttons that open a menu keep the opened ribbon showing.
  assert.match(
    app,
    /!button\.hasAttribute\('aria-haspopup'\) && !button\.hasAttribute\('aria-expanded'\)/,
  );
  // Collapsing or expanding it closes the moment.
  assert.match(
    app,
    /state\.ribbonCollapsed = !state\.ribbonCollapsed;\s*state\.ribbonPeek = false;/,
  );
});

test("the opened ribbon floats over the page just under the tabs", () => {
  const app = read("app.js");
  assert.match(
    app,
    /workspace\.classList\.toggle\('pages-ribbon-peek', presentation\.peeking\)/,
  );
  assert.match(app, /toolbar\.style\.top = presentation\.peeking/);
  const look = read("pages-look.css");
  assert.match(
    look,
    /\.pages-ribbon-collapsed\.pages-ribbon-peek #toolbar \{\s*position: absolute;/,
  );
});
