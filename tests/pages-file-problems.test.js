"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { openOfficeFile } = require("../src/file-service");

const src = path.join(__dirname, "..", "src");
const read = (...parts) => fs.readFileSync(path.join(src, ...parts), "utf8");
const window = {};
vm.runInNewContext(read("pages-file-problems.js"), { window });
const { opening, saving } = window.BrightdeskFileProblems;
// The words Electron puts in front of a problem from the main process.
const remote = (message) =>
  new Error(`Error invoking remote method 'file:open': Error: ${message}`);

test("damaged files get plain words, whatever is wrong inside them", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-file-problems-"));
  try {
    for (const [name, content] of [
      ["words.docx", "not a Word document"],
      ["empty.docx", ""],
      ["project.bdesk", '{"docs":'],
      ["list.bdesk", "[]"],
    ]) {
      const file = path.join(folder, name);
      fs.writeFileSync(file, content);
      const error = await openOfficeFile(file).then(
        () => assert.fail(`${name} opened`),
        (problem) => problem,
      );
      assert.match(
        opening("Could not open file", remote(error.message)),
        /^This file is damaged/,
        `${name}: ${error.message}`,
      );
    }
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("size, missing, locked and full-disk problems say what to do", () => {
  assert.match(
    opening(
      "Could not open file",
      remote("This file is over the 50 MB import limit."),
    ),
    /^This file is too large/,
  );
  assert.match(
    opening(
      "Could not open file",
      remote("ENOENT: no such file or directory, open 'a.docx'"),
    ),
    /^This file could not be found/,
  );
  for (const code of ["EACCES", "EPERM", "EBUSY", "EROFS"])
    assert.match(
      saving("Export failed", remote(`${code}: refused, open 'a.docx'`)),
      /^This file is being used/,
    );
  assert.match(
    saving("Export failed", remote("ENOSPC: no space left on device, write")),
    /^There is not enough space/,
  );
});

test("other problems keep their own words without the technical start", () => {
  assert.equal(
    opening("Could not open file", remote("Choose the file again.")),
    "Could not open file: Choose the file again.",
  );
  assert.equal(
    saving("Export failed", new TypeError("Something else")),
    "Export failed: Something else",
  );
  // A document being saved is never called a damaged file.
  assert.equal(
    saving(
      "Export failed",
      remote("The DOCX package contains an invalid package part name."),
    ),
    "Export failed: The DOCX package contains an invalid package part name.",
  );
});

test("every plain message has words in every language", () => {
  const messages = [
    ...read("pages-file-problems.js").matchAll(/^ {4}['"](.+)['"];$/gm),
  ].map((match) => match[1]);
  assert.equal(messages.length, 5);
  for (const file of fs.readdirSync(path.join(src, "window-words"))) {
    const words = JSON.parse(read("window-words", file));
    assert.deepEqual(
      messages.filter((message) => !words[message]),
      [],
      file,
    );
  }
});
