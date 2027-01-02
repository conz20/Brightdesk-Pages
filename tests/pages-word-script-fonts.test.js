"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const { openOfficeFile, exportOfficeFile } = require("../src/file-service");
const { withoutSpacing } = require("./without-spacing");
const {
  wordprocessingModelToHtml,
} = require("../src/docx-wordprocessing-html");

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const OFFICE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

const theme = (
  minor = "",
) => `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:fontScheme name="Office">
  <a:majorFont><a:latin typeface="Aptos Display"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/>${minor}</a:minorFont>
</a:fontScheme></a:themeElements></a:theme>`;
// Word's own way: each script has its font in the defaults, and styles build on them.
const styles = (defaults) => `<w:styles ${W}>
  <w:docDefaults><w:rPrDefault><w:rPr>${defaults}</w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="Letter"><w:name w:val="Letter"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:customStyle="1" w:styleId="Chinese"><w:name w:val="Chinese"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:eastAsia="SimSun"/></w:rPr></w:style>
</w:styles>`;
const SCRIPT_DEFAULTS =
  '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="MS Mincho" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="28"/>';
const words = (text, rPr = "") =>
  `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (style, inside) =>
  `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${inside}</w:p>`;
const span = (font, size, text) =>
  `<span style="font-family: &quot;${font}&quot;; font-size: ${size}pt">${text}</span>`;

async function withFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-word-scripts-"));
  try {
    return await work(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

async function open(body, { defaults = SCRIPT_DEFAULTS, minor = "" } = {}) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
    <Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/theme" Target="theme/theme1.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<w:document ${W}><w:body>${body}</w:body></w:document>`,
  );
  zip.file("word/styles.xml", styles(defaults));
  zip.file("word/theme/theme1.xml", theme(minor));
  return withFolder(async (folder) => {
    const file = path.join(folder, "scripts.docx");
    fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
    let model;
    const result = await openOfficeFile(file, {
      retainDocxPackage: async () => "a".repeat(64),
      retainDocxModel: async (_, source) => {
        model = source;
      },
    });
    return { html: withoutSpacing(result.html), model };
  });
}

test("Japanese words use the East Asian font while the Latin words keep theirs", async () => {
  const { html } = await open(para("", words("Hello 日本語です。")));
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "Hello ")}${span("MS Mincho", 11, "日本語です。")}</p>`,
  );
});

test("Arabic and Hindi words use the complex-script font and size", async () => {
  const { html } = await open(para("", words("Hi مرحبا بكم and नमस्ते")));
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "Hi ")}${span("Arial", 14, "مرحبا بكم ")}${span("Calibri", 11, "and ")}${span("Arial", 14, "नमस्ते")}</p>`,
  );
});

test("a style that sets only the Latin font keeps the East Asian font it inherits", async () => {
  const { html } = await open(para("Letter", words("Dear 田中さん")));
  assert.equal(
    html,
    `<p>${span("Georgia", 11, "Dear ")}${span("MS Mincho", 11, "田中さん")}</p>`,
  );
});

test("the theme gives the East Asian and complex-script fonts, chosen by the language where the theme names one", async () => {
  const defaults =
    '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:eastAsiaTheme="minorEastAsia" w:cstheme="minorBidi"/><w:sz w:val="24"/>';
  const plain = await open(para("", words("A 漢字 שלום")), {
    defaults,
    minor:
      '<a:ea typeface="Yu Mincho"/><a:cs typeface="David"/><a:font script="Hans" typeface="DengXian"/>',
  });
  assert.equal(
    plain.html,
    `<p>${span("Aptos", 12, "A ")}${span("Yu Mincho", 12, "漢字 ")}${span("David", 12, "שלום")}</p>`,
  );
  const chinese = await open(
    para("", words("A 漢字", '<w:lang w:eastAsia="zh-CN"/>')),
    {
      defaults,
      minor:
        '<a:ea typeface="Yu Mincho"/><a:font script="Hans" typeface="DengXian"/>',
    },
  );
  assert.equal(
    chinese.html,
    `<p>${span("Aptos", 12, "A ")}${span("DengXian", 12, "漢字")}</p>`,
  );
  // Word's own theme leaves the plain East Asian font empty: without a language there is no font to use.
  const empty = await open(para("", words("A 漢字")), {
    defaults,
    minor: '<a:ea typeface=""/><a:font script="Jpan" typeface="Yu Gothic"/>',
  });
  assert.equal(empty.html, `<p>${span("Aptos", 12, "A 漢字")}</p>`);
});

test("a font chosen for the words goes over the East Asian font of their style", async () => {
  const { html } = await open(
    para(
      "Chinese",
      words("一 ") +
        words("二 ", '<w:rFonts w:eastAsia="KaiTi"/>') +
        words("Latin 三", '<w:rFonts w:ascii="Abel"/>'),
    ),
  );
  assert.equal(
    html,
    `<p>${span("SimSun", 11, "一 ")}${span("KaiTi", 11, "二 ")}${span("Abel", 11, "Latin ")}${span("SimSun", 11, "三")}</p>`,
  );
});

test("the fonts of each script come back after saving to Word and opening again", async () => {
  const rich = [
    {
      type: "p",
      runs: [
        { text: "Hello ", font: "Calibri", size: 11 },
        { text: "日本語", font: "MS Mincho", size: 11 },
        { text: " مرحبا", font: "Arial", size: 14 },
      ],
    },
  ];
  const { html, xml } = await withFolder(async (folder) => {
    const file = path.join(folder, "saved.docx");
    await exportOfficeFile(
      { kind: "pages", title: "Scripts", rich, page: { size: "A4" } },
      file,
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    return {
      html: withoutSpacing((await openOfficeFile(file)).html),
      xml: await zip.file("word/document.xml").async("string"),
    };
  });
  assert.match(xml, /w:eastAsia="MS Mincho"/);
  assert.match(xml, /w:cs="Arial"/);
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "Hello ")}${span("MS Mincho", 11, "日本語")}${span("Arial", 14, " مرحبا")}</p>`,
  );
});

test("a document without fonts for other scripts is shown as before", async () => {
  const { html } = await open(
    para("", words("Hello 日本語 مرحبا")) + para("Letter", words("Dear")),
    { defaults: '<w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/>' },
  );
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "Hello 日本語 مرحبا")}</p><p>${span("Georgia", 11, "Dear")}</p>`,
  );
});

test("the simplified Word preview gives each script its font too", () => {
  const html = wordprocessingModelToHtml({
    schemaVersion: 1,
    conformance: "strict",
    mainDocumentPart: "word/document.xml",
    styles: [],
    relationships: [],
    numbering: { abstractNumbers: [], instances: [] },
    defaults: {
      runProperties: {
        fonts: { ascii: "Lato", eastAsia: "Noto Sans JP" },
        fontSizeHalfPoints: 24,
      },
      themeFonts: {},
    },
    body: {
      sections: [],
      blocks: [
        {
          kind: "paragraph",
          inlines: [
            {
              kind: "run",
              properties: { bold: true },
              items: [
                { kind: "text", text: "Hi <" },
                { kind: "tab" },
                { kind: "text", text: "こんにちは" },
              ],
            },
          ],
        },
      ],
    },
  });
  assert.equal(
    html,
    `<p><strong>${span("Lato", 12, "Hi &lt;&#9;")}${span("Noto Sans JP", 12, "こんにちは")}</strong></p>`,
  );
});

test("a hint of eastAsia gives curly quotes, dashes and accented letters the East Asian font, as Word does", async () => {
  const hint = '<w:rFonts w:hint="eastAsia"/>';
  const { html } = await open(
    para("", words("Say “日本”—café", hint)) +
      para("", words("Say “日本”—café")),
  );
  // Basic Latin letters keep the Latin font whatever the hint, so only the é of café changes.
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "Say ")}${span("MS Mincho", 11, "“日本”—")}${span("Calibri", 11, "caf")}${span("MS Mincho", 11, "é")}</p>` +
      `<p>${span("Calibri", 11, "Say “")}${span("MS Mincho", 11, "日本”—")}${span("Calibri", 11, "café")}</p>`,
  );
});

test("a hint of cs gives those characters the complex-script font and size", async () => {
  const { html } = await open(
    para("", words("A «é» B", '<w:rFonts w:hint="cs"/>')),
  );
  assert.equal(
    html,
    `<p>${span("Calibri", 11, "A ")}${span("Arial", 14, "«é» ")}${span("Calibri", 11, "B")}</p>`,
  );
});

test("the simplified Word preview follows the hint too", () => {
  const html = wordprocessingModelToHtml({
    schemaVersion: 1,
    conformance: "strict",
    mainDocumentPart: "word/document.xml",
    styles: [],
    relationships: [],
    numbering: { abstractNumbers: [], instances: [] },
    defaults: {
      runProperties: {
        fonts: { ascii: "Lato", eastAsia: "Noto Sans JP" },
        fontSizeHalfPoints: 24,
      },
      themeFonts: {},
    },
    body: {
      sections: [],
      blocks: [
        {
          kind: "paragraph",
          inlines: [
            {
              kind: "run",
              properties: { fonts: { hint: "eastAsia" } },
              items: [{ kind: "text", text: "Hi “x” 日" }],
            },
          ],
        },
      ],
    },
  });
  assert.equal(
    html,
    `<p>${span("Lato", 12, "Hi ")}${span("Noto Sans JP", 12, "“")}${span("Lato", 12, "x")}${span("Noto Sans JP", 12, "” 日")}</p>`,
  );
});
