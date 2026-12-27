"use strict";

// The window side of imported templates: how they reach the gallery, and that showing one runs and fetches nothing.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) =>
  fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("an imported template is drawn in a frame that runs nothing and fetches nothing", () => {
  const gallery = read("frame/template-gallery.js");
  assert.match(
    gallery,
    /frame\.setAttribute\('sandbox', ''\)/,
    "an empty sandbox: no scripts, no forms, no other origin",
  );
  assert.match(
    gallery,
    /default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:/,
    "the frame fetches nothing from anywhere",
  );
  assert.doesNotMatch(gallery, /allow-scripts|allow-same-origin/);
});

test("the gallery shows the imported templates only where a product gives them", () => {
  const gallery = read("frame/template-gallery.js");
  assert.match(
    gallery,
    /function ownSection\(\) \{\n\s+if \(!own\) return null;/,
  );
  const area = read("frame/file-area.js");
  assert.match(
    area,
    /own: product\.templates\.own && \{ \.\.\.product\.templates\.own, open: id => then\(\(\) => product\.templates\.own\.open\(id\)\)\(\) \}/,
  );
});

test("Pages opens an imported template through its own file opener, as new work", () => {
  const file = read("pages-file.js");
  assert.match(
    file,
    /open: id => openFile\(\(\) => window\.brightdesk\.templates\.open\(id\)\)/,
  );
  const main = read("main.js");
  assert.match(main, /families: \['word'\]/);
  assert.match(main, /open: file => openChosen\(file\)/);
});

test("the window reaches imported templates only by id, never by a file path", () => {
  const preload = read("preload.js");
  const bridge = preload.slice(
    preload.indexOf("templates: Object.freeze({"),
    preload.indexOf("}),", preload.indexOf("templates: Object.freeze({")),
  );
  assert.ok(bridge.length > 0);
  assert.doesNotMatch(bridge, /path|file/i);
  for (const channel of [
    "list",
    "import",
    "open",
    "preview",
    "rename",
    "remove",
    "find-online",
  ])
    assert.match(bridge, new RegExp(`templates:${channel}`));
});
