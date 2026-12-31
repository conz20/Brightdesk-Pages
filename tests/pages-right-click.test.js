"use strict";

// Right-clicking the document works as in Word: the formatting bar above the menu, and Link and New comment in it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs
    .readFileSync(path.join(__dirname, "..", "src", file), "utf8")
    .replace(/"/g, "'");

test("the right-click menu offers Link and New comment after a line, with the ribbon actions", () => {
  const proofing = read("pages-proofing-window.js");
  const menu = proofing.slice(
    proofing.indexOf("function openPagesSpellingMenu"),
    proofing.indexOf("/* ---------- grammar"),
  );
  assert.match(
    menu,
    /choices\.push\(\{ divider: true \}, \{ caption: 'Link', pick: insertPagesLink \}, \{ caption: 'New comment', pick: startPagesComment \}\);/,
  );
  // The chosen words are kept for the link, as the ribbon keeps them.
  assert.match(
    menu,
    /rememberPagesEditorSelection\(true\);\s*choices\.push\(\{ divider: true \}/,
  );
  // The same actions as the ribbon buttons and their shortcuts.
  assert.match(read("pages-ribbon-tabs.js"), /function insertPagesLink\(\)/);
  assert.match(
    read("pages-review-tools.js"),
    /caption: 'New comment',[\s\S]*?action: startPagesComment/,
  );
});

test("the formatting bar shows above the right-click menu", () => {
  const proofing = read("pages-proofing-window.js");
  assert.match(proofing, /pagesMiniToolbar\?\.showAt\(\{ x, y \}\)/);
  assert.match(
    read("app.js"),
    /pagesMiniToolbar = window\.BrightdeskPagesMiniToolbar\.start\(\{/,
  );
  const mini = require("../src/pages-mini-toolbar");
  // A point near the top of the page has room above it; the bar sits above the point.
  const place = mini.placeBar(
    { left: 700, top: 330, width: 0, height: 0 },
    { width: 340, height: 38 },
    { width: 1440, height: 900 },
    170,
  );
  assert.deepEqual(place, { left: 530, top: 284, below: false });
});

test("menus can have a dividing line between groups", () => {
  assert.match(
    read("pages-window.js"),
    /if \(divider\) \{\s*const line = document\.createElement\('hr'\);\s*line\.className = 'pages-menu-divider';/,
  );
  assert.match(
    read("pages-look.css"),
    /html\.pages-window \.pages-menu-divider \{/,
  );
});
