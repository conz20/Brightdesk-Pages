"use strict";

// The formatting bar over selected text has Word's Font and Font size boxes on its top row.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mini = require("../src/pages-mini-toolbar");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("sizes read as Word shows them: halves stay, the rest is rounded", () => {
  assert.equal(mini.sizeLabel(11), "11");
  assert.equal(mini.sizeLabel(10.5), "10.5");
  assert.equal(mini.sizeLabel(11.9999), "12");
  assert.equal(mini.sizeLabel(8.25), "8");
  assert.equal(mini.sizeLabel(0), "");
  assert.equal(mini.sizeLabel(Number.NaN), "");
});

test("the top row holds the font boxes with Larger, Smaller and Format painter, as in Word", () => {
  const word = (key) => key;
  const top = mini
    .buttonsFor(word)
    .slice(0, mini.TOP_ROW)
    .map((entry) => entry.caption);
  assert.deepEqual(top, ["Larger text", "Smaller text", "Format painter"]);
  const source = read("pages-mini-toolbar.js");
  assert.match(source, /fontBoxes\(top, say\)/);
  assert.match(source, /index < TOP_ROW \? top : bottom/);
});

test("the boxes offer the ribbon's own choices and apply them the ribbon's way", () => {
  const source = read("pages-mini-toolbar.js");
  assert.match(source, /Object\.keys\(SAFE_PAGES_FONT_FAMILIES\)/);
  assert.match(source, /\[\.\.\.SAFE_PAGES_FONT_SIZES\]/);
  assert.match(source, /applyPagesInlineFormat\(property, value\)/);
  assert.match(source, /rememberPagesEditorSelection\(\)/);
  // Their names are the ribbon's, which every window-words file already translates.
  for (const name of ["Font family", "Font size"]) {
    assert.match(source, new RegExp(`"${name}"`));
  }
  const words = fs.readdirSync(
    path.join(__dirname, "..", "src", "window-words"),
  );
  for (const file of words.filter((name) => name.endsWith(".json"))) {
    const text = read(path.join("window-words", file));
    assert.ok(
      text.includes('"Font family"') && text.includes('"Font size"'),
      file,
    );
  }
});

test("typing in a font box does not close the bar, but Escape still does", () => {
  const source = read("pages-mini-toolbar.js");
  assert.match(
    source,
    /if \(bar\.contains\(event\.target\) && event\.key !== "Escape"\) return;/,
  );
});

test("the bar is laid out in two rows, styled only inside the Pages window", () => {
  const css = read("pages-look.css");
  assert.match(css, /\.pages-mini-toolbar \{[^}]*flex-direction: column/);
  assert.match(
    css,
    /html\.pages-window \.pages-mini-toolbar \.pages-mini-row \{ display: flex;/,
  );
  assert.match(
    css,
    /html\.pages-window \.pages-mini-toolbar \.pages-mini-font-family \{/,
  );
});
