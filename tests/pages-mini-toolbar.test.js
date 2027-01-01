"use strict";

// A small formatting bar appears just above text selected with the mouse, as in Word.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const mini = require("../src/pages-mini-toolbar");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");
const screen = { width: 1440, height: 900 };
const bar = { width: 340, height: 38 };

test("the bar sits centred just above the selection", () => {
  const place = mini.placeBar(
    { left: 600, top: 400, width: 80, height: 20 },
    bar,
    screen,
    170,
  );
  assert.deepEqual(place, { left: 470, top: 354, below: false });
});

test("the bar never covers the ribbon: without room above it goes below the selection", () => {
  const place = mini.placeBar(
    { left: 600, top: 190, width: 80, height: 20 },
    bar,
    screen,
    170,
  );
  assert.deepEqual(place, { left: 470, top: 218, below: true });
});

test("the bar stays inside the window at the edges", () => {
  assert.equal(
    mini.placeBar({ left: 2, top: 400, width: 20, height: 20 }, bar, screen, 0)
      .left,
    8,
  );
  assert.equal(
    mini.placeBar(
      { left: 1420, top: 400, width: 18, height: 20 },
      bar,
      screen,
      0,
    ).left,
    1440 - 340 - 8,
  );
  const low = mini.placeBar(
    { left: 600, top: 880, width: 40, height: 18 },
    bar,
    { width: 1440, height: 900 },
    870,
  );
  assert.ok(
    low.top + bar.height <= 900 - 8 + 1,
    `bottom ${low.top + bar.height}`,
  );
});

test("it offers the formatting Word keeps at hand, in Word order, named as on the ribbon", () => {
  const word = (key) =>
    ({
      bold: "Bold",
      italic: "Italic",
      underline: "Underline",
      bullets: "Bullets",
      numbering: "Numbering",
    })[key];
  const names = mini.buttonsFor(word).map((entry) => entry.caption);
  assert.deepEqual(names, [
    "Larger text",
    "Smaller text",
    "Format painter",
    "Bold",
    "Italic",
    "Underline",
    "Highlight colour",
    "Text colour",
    "Bullets",
    "Numbering",
    "Clear formatting",
  ]);
  // The colour buttons open their menu from the bar itself.
  assert.deepEqual(
    mini
      .buttonsFor(word)
      .filter((entry) => entry.menu)
      .map((entry) => entry.caption),
    ["Highlight colour", "Text colour"],
  );
});

test("its buttons run the same actions as the ribbon, so selection, track changes and undo behave the same", () => {
  const source = read("pages-mini-toolbar.js");
  for (const call of [
    "changePagesText('bold')",
    "changePagesText('italic')",
    "changePagesText('underline')",
    "changePagesText('insertUnorderedList')",
    "changePagesText('insertOrderedList')",
    "changePagesText('removeFormat')",
    "stepPagesFontSize(1)",
    "stepPagesFontSize(-1)",
    "togglePagesPainter",
    "applyPagesInlineFormat(property, value)",
  ])
    assert.ok(source.replace(/"/g, "'").includes(call), call);
  // Made by the ribbon's own pagesTool, which keeps the selection when a button is used.
  assert.match(source, /pagesTool\(index < TOP_ROW \? top : bottom, \{/);
});

test("it goes away with the selection, on typing, scrolling, a click elsewhere, resizing or leaving the window", () => {
  const source = read("pages-mini-toolbar.js").replace(/"/g, "'");
  assert.match(source, /addEventListener\('selectionchange'/);
  assert.match(source, /addEventListener\(\s*'pointerdown'/);
  assert.match(source, /addEventListener\('keydown'/);
  assert.match(source, /addEventListener\('scroll', hide/);
  assert.match(source, /addEventListener\('resize', hide\)/);
  assert.match(source, /addEventListener\('blur', hide\)/);
});

test("it starts only in the Pages window, keeps clear of the ribbon, and is translated", () => {
  const app = read("app.js");
  assert.ok(app.includes("arrangePagesWindow();startPagesMiniToolbar();"));
  assert.match(
    app,
    /function startPagesMiniToolbar\(\) \{\s*if \(launchAppId !== 'pages'/,
  );
  assert.match(app, /\['ribbon-tabs', 'toolbar'\]/);
  const page = read("index.html");
  assert.ok(
    page.indexOf('src="pages-mini-toolbar.js"') >
      page.indexOf('src="pages-window.js"'),
  );
  assert.match(
    read("pages-mini-toolbar.js"),
    /BrightdeskWindowWords\?\.show\(bar\)/,
  );
  const folder = path.join(__dirname, "..", "src", "window-words");
  for (const name of fs
    .readdirSync(folder)
    .filter((file) => file.endsWith(".json") && !file.startsWith("en-"))) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
    assert.ok(
      words[mini.LABEL] && words[mini.LABEL] !== mini.LABEL,
      `${name} lacks the bar's name`,
    );
  }
});

test("the bar uses the Pages colours, fades in gently, and keeps still for people who prefer less motion", () => {
  const look = read("pages-look.css");
  assert.match(
    look,
    /html\.pages-window \.pages-mini-toolbar \{[^}]*background: var\(--pl-ribbon\)/,
  );
  assert.match(
    look,
    /@starting-style \{\s*html\.pages-window \.pages-mini-toolbar \{ opacity: 0;/,
  );
  assert.match(
    look,
    /prefers-reduced-motion: reduce\) \{ html\.pages-window \.pages-mini-toolbar \{ transition: none; \}/,
  );
});
