"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const JSZip = require("jszip");
const { exportOfficeFile, openOfficeFile } = require("../src/file-service");
const { withoutSpacing } = require("./without-spacing");
const { createWordFontCarrier } = require("../src/word-fonts");
const {
  wordprocessingModelToHtml,
} = require("../src/docx-wordprocessing-html");

async function roundTrip(rich, change) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-word-fonts-"));
  try {
    const file = path.join(folder, "fonts.docx");
    await exportOfficeFile(
      { kind: "pages", title: "Fonts", rich, page: { size: "A4" } },
      file,
    );
    if (change) {
      const zip = await JSZip.loadAsync(fs.readFileSync(file));
      zip.file(
        "word/document.xml",
        change(await zip.file("word/document.xml").async("string")),
      );
      fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
    }
    const opened = await openOfficeFile(file);
    return { ...opened, html: withoutSpacing(opened.html) };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const paragraph = (...runs) => [{ type: "p", runs }];

test('fonts and sizes come back when a Word file is opened, in any language', async () => {
  const { html } = await roundTrip(paragraph(
    { text: 'Plain ' },
    { text: 'Latin ', font: 'Abel', size: 18, bold: true },
    { text: 'नमस्ते ', font: 'Noto Sans Devanagari', size: 14 },
    { text: 'مرحبا ', font: 'Noto Naskh Arabic', size: 10.5 },
    { text: '漢字', font: 'Noto Sans JP' }
  ));
  // Words with nothing chosen use the file's own default, as in Word.
  assert.equal(html, '<p><span style="font-family: &quot;Calibri&quot;; font-size: 11pt">Plain </span>'
    + '<strong><span style="font-family: &quot;Abel&quot;; font-size: 18pt">Latin </span></strong>'
    + '<span style="font-family: &quot;Noto Sans Devanagari&quot;; font-size: 14pt">नमस्ते </span>'
    + '<span style="font-family: &quot;Noto Naskh Arabic&quot;; font-size: 10.5pt">مرحبا </span>'
    + '<span style="font-family: &quot;Noto Sans JP&quot;; font-size: 11pt">漢字</span></p>');
});

test("a font name cannot carry anything but a name, and words that look like code stay words", async () => {
  const words = '<span class="brightdesk-word-font-0">x</span>';
  const { html } = await roundTrip(
    paragraph({ text: words, font: "Abel", size: 12 }),
    (xml) =>
      xml.replaceAll(
        '"Abel"',
        '"x&quot;; background: url(https://example.com)"',
      ),
  );
  assert.doesNotMatch(html, /url\(|background|font-family/);
  assert.match(html, /<span style="font-size: 12pt">&lt;span class=/);
});

test('fonts are left out, and the words kept, when they would take a document over its limit', () => {
  const { options, finish } = createWordFontCarrier({ styles: [] });
  options.transformDocument({ type: 'document', children: [{ type: 'paragraph', children: [{ type: 'run', font: 'Abel', children: [{ type: 'text', value: 'words' }] }] }] });
  const html = '<p><span class="brightdesk-word-font-0">words</span></p>';
  assert.equal(finish(html, 1000), '<p><span style="font-family: &quot;Abel&quot;">words</span></p>');
  assert.equal(finish(html, 20), '<p>words</p>');
});

test("the simplified Word preview keeps fonts and sizes too", () => {
  const html = wordprocessingModelToHtml({
    schemaVersion: 1,
    conformance: "strict",
    mainDocumentPart: "word/document.xml",
    styles: [],
    relationships: [],
    numbering: { abstractNumbers: [], instances: [] },
    body: {
      sections: [],
      blocks: [
        {
          kind: "paragraph",
          inlines: [
            {
              kind: "run",
              properties: {
                italic: true,
                fonts: { hAnsi: "Lato" },
                fontSizeHalfPoints: 26,
              },
              items: [{ kind: "text", text: "Hi" }],
            },
          ],
        },
      ],
    },
  });
  assert.equal(
    html,
    '<p><em><span style="font-family: &quot;Lato&quot;; font-size: 13pt">Hi</span></em></p>',
  );
});

test("the editor accepts every size a Word file can bring, within reason", () => {
  const app = fs.readFileSync(path.join(__dirname, "../src/app.js"), "utf8");
  const rule = app.match(/const PAGES_FONT_POINTS = .*;/)[0];
  const allowed = vm.runInNewContext(`${rule} PAGES_FONT_POINTS`);
  for (const size of ["1pt", "10.5pt", "13pt", "400pt"])
    assert.ok(allowed.test(size), size);
  for (const size of ["0pt", "401pt", "999pt", "10.25pt", "12px", "12pt;x"])
    assert.ok(!allowed.test(size), size);
});
