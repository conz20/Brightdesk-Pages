"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  PAGES_FILE_TYPES,
  findFile,
  createWaitingFile,
} = require("../src/open-from-computer");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const here = path.resolve("some folder");

test("the file is found between the other start words, in any way it can be written", () => {
  const file = path.join(here, "My letter ä.docx");
  assert.equal(findFile([".", "--disable-gpu", file]), file);
  assert.equal(findFile(["My letter ä.docx"], here), file);
  assert.equal(findFile([pathToFileURL(file).href]), file);
  assert.equal(
    findFile([path.join(here, "LETTER.DOCX")]),
    path.join(here, "LETTER.DOCX"),
  );
  assert.equal(
    findFile([path.join(here, "a.docx"), path.join(here, "b.md")]),
    path.join(here, "b.md"),
  );
});

test("anything that is not a file for Pages is left alone", () => {
  for (const value of [
    "--file=a.docx",
    "-a.docx",
    "https://example.com/a.docx",
    "brightdesk://open/a.docx",
    "file://%zz/a.docx",
    "a.docx\0.md",
    "a.xlsx",
    "a.exe",
    "docx",
    "",
    "a".repeat(40_000) + ".docx",
    null,
    7,
    {},
  ])
    assert.equal(findFile([value], here), null, String(value).slice(0, 40));
  assert.equal(findFile(undefined), null);
});

test("a waiting file is given once, and the newest one counts", () => {
  const waiting = createWaitingFile();
  assert.equal(waiting.isWaiting(), false);
  waiting.ask(["a.docx"], here);
  waiting.ask([undefined], here);
  assert.equal(
    waiting.isWaiting(),
    true,
    "starting Pages again without a file does not forget it",
  );
  waiting.ask(["b.docx"], here);
  assert.equal(waiting.take(), path.join(here, "b.docx"));
  assert.equal(waiting.take(), null);
});

test("a second copy stops before it touches any work", () => {
  const main = read("src/main.js");
  const ready = main.indexOf("app.whenReady()");
  assert.ok(main.indexOf("app.requestSingleInstanceLock(") < ready);
  assert.match(
    main.slice(ready),
    /^app\.whenReady\(\)\.then\(async \(\) => \{ if \(!isOnlyCopy\) return;/,
  );
});

test("the installers offer Pages for the same files on all three systems", () => {
  process.env.BRIGHTDESK_APP_ID = "pages";
  const {
    nsis,
    mac,
    linux,
    win,
    fileAssociations,
  } = require("../electron-builder.app.config.js");
  // These would make Pages the program for Word files in Windows without asking.
  assert.equal(
    fileAssociations ?? win.fileAssociations ?? nsis.fileAssociations,
    undefined,
  );
  const types = linux.fileAssociations.map(({ ext }) => ext);
  assert.deepEqual(
    mac.fileAssociations.map(({ ext }) => ext),
    types,
  );
  for (const type of types) assert.ok(PAGES_FILE_TYPES.includes(type), type);
  assert.ok(linux.fileAssociations.every(({ mimeType }) => mimeType));
  assert.ok(
    mac.fileAssociations.every(
      ({ ext, rank }) => rank === (ext === "bdesk" ? "Default" : "Alternate"),
    ),
  );

  const script = read(nsis.include);
  const named = (macro) =>
    [
      ...script.matchAll(
        new RegExp(`insertmacro ${macro} "(\\w+)" "(\\w+)"`, "g"),
      ),
    ].map((match) => match.slice(1, 3).join(" "));
  assert.deepEqual(
    named("offerPagesFor").map((pair) => pair.split(" ")[0]),
    types,
  );
  assert.deepEqual(
    named("forgetPagesFor"),
    named("offerPagesFor"),
    "uninstalling removes everything that was added",
  );
  assert.doesNotMatch(script, /UserChoice/);
});
