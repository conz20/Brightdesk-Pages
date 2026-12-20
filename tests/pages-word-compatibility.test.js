"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const { exportOfficeFile, openOfficeFile } = require("../src/file-service");
const { inspectDocxPackage } = require("../src/docx-package-inspection");

const read = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8");
const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

async function codes(parts) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", "<Types/>");
  for (const [name, xml] of Object.entries(parts)) zip.file(name, xml);
  const { warnings } = await inspectDocxPackage(
    await JSZip.loadAsync(await zip.generateAsync({ type: "nodebuffer" })),
  );
  return warnings.map((item) => item.code);
}

test("opening a Word file puts no notice over the page", () => {
  assert.doesNotMatch(
    read("index.html"),
    /import-warning|IMPORT NOTICE|may not be preserved/i,
  );
  assert.doesNotMatch(
    read("app.js"),
    /renderPagesImportWarning|pages-import-warning/,
  );
});

test("File, Info, Check compatibility lists what a Word file holds, as text only", () => {
  const area = read("frame/file-area.js");
  assert.match(area, /row\('check', 'Check compatibility'/);
  assert.match(area, /make\('li', \{ text \}\)/);
  assert.match(area, /compatibility: product\.compatibility/);
  assert.match(
    read("pages-file.js"),
    /compatibility: \(\) => normalisePagesImportWarnings\(activeDoc\(\)\.importWarnings\)/,
  );
});

test("what was found stays with the document", () => {
  const app = read("app.js");
  assert.match(
    app,
    /importWarnings:normalisePagesImportWarnings\(data\.importWarnings\)/,
  );
  assert.match(
    app,
    /state\.docs\.pages\.importWarnings = normalisePagesImportWarnings/,
  );
});

test("a plain Word file has nothing to report", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-compatibility-"));
  try {
    const file = path.join(folder, "plain.docx");
    await exportOfficeFile(
      {
        kind: "pages",
        title: "Plain",
        rich: [
          { type: "p", runs: [{ text: "Hello", font: "Abel", size: 14 }] },
        ],
        page: { size: "A4" },
      },
      file,
    );
    assert.deepEqual((await openOfficeFile(file)).importWarnings, []);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("parts every Word file carries do not count until something uses them", async () => {
  const body = (inside) =>
    `<w:document ${W}><w:body><w:p>${inside}</w:p></w:body></w:document>`;
  const empty = {
    "word/document.xml": body(""),
    "word/footnotes.xml": `<w:footnotes ${W}><w:footnote w:type="separator" w:id="-1"/><w:footnote w:type="continuationSeparator" w:id="0"/></w:footnotes>`,
    "word/endnotes.xml": `<w:endnotes ${W}><w:endnote w:type="separator" w:id="-1"/></w:endnotes>`,
    "word/comments.xml": `<w:comments ${W}></w:comments>`,
    "word/numbering.xml": `<w:numbering ${W}><w:num w:numId="1"/></w:numbering>`,
  };
  assert.deepEqual(await codes(empty), []);
  const used = {
    "word/document.xml": body(
      '<w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr>',
    ),
    "word/footnotes.xml": `<w:footnotes ${W}><w:footnote w:id="1"/></w:footnotes>`,
    "word/endnotes.xml": `<w:endnotes ${W}><w:endnote w:id="1"/></w:endnotes>`,
    "word/comments.xml": `<w:comments ${W}><w:comment w:id="0"/></w:comments>`,
    "word/numbering.xml": empty["word/numbering.xml"],
  };
  assert.deepEqual((await codes(used)).sort(), [
    "comments",
    "endnotes",
    "footnotes",
    "numbering",
  ]);
});
