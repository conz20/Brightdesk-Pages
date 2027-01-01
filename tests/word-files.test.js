"use strict";

// Opening Word files with pictures, underlining and deeper headings, and the checker that takes a folder
// of Word files through the real Pages window (scripts/check-word-files.js).

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const docx = require("docx");
const { openOfficeFile } = require("../src/file-service");
const { pictureSizes } = require("../src/word-pictures");
const {
  differences,
  outcome,
  summary,
  markdown,
} = require("../scripts/word-files/compare");
const {
  readContents,
  missingAfterOpening,
} = require("../scripts/word-files/contents");
const {
  findWordFiles,
  checkWordFiles,
} = require("../scripts/check-word-files");

const root = path.join(__dirname, "..");
const samples = path.join(
  path.dirname(require.resolve("mammoth/package.json")),
  "test",
  "test-data",
);
const inWindow = process.env.BRIGHTDESK_OFFLINE_E2E === "1";

async function withFolder(work) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pages-word-files-"));
  try {
    return await work(folder);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

// A real PNG. Random colours cannot be packed small, so its size is known.
function png(width, height) {
  const chunk = (kind, data) => {
    const body = Buffer.concat([Buffer.from(kind, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.concat(
    Array.from({ length: height }, () =>
      Buffer.concat([Buffer.from([0]), crypto.randomBytes(width * 3)]),
    ),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", zlib.deflateSync(rows, { level: 1 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const picture = (data, width, height) =>
  new docx.Paragraph({
    children: [
      new docx.ImageRun({
        type: "png",
        data,
        transformation: { width, height },
      }),
    ],
  });

async function writeWord(file, children) {
  const document = new docx.Document({ sections: [{ children }] });
  fs.writeFileSync(file, await docx.Packer.toBuffer(document));
  return file;
}

test("a picture in a Word file is marked as a Pages picture, in the size Word shows it", () =>
  withFolder(async (folder) => {
    const file = await writeWord(path.join(folder, "picture.docx"), [
      new docx.Paragraph("Before"),
      picture(png(8, 8), 120, 60),
    ]);

    const opened = await openOfficeFile(file, { product: "pages" });

    assert.match(
      opened.html,
      /<img(?=[^>]*class="pages-picture")(?=[^>]*width="120")(?=[^>]*height="60")(?=[^>]*src="data:image\/png;base64,)/,
    );
    assert.equal(opened.pictures, undefined);
  }));

test("a large photo travels beside the page, for the window to make smaller", () =>
  withFolder(async (folder) => {
    const photo = png(700, 600);
    const file = await writeWord(path.join(folder, "photo.docx"), [
      picture(photo, 350, 300),
    ]);

    const opened = await openOfficeFile(file, { product: "pages" });

    assert.match(opened.html, /src="word-picture:0"/);
    assert.deepEqual(opened.pictures, [
      `data:image/png;base64,${photo.toString("base64")}`,
    ]);
  }));

test("a Word file with more than 10 MB of pictures opens", () =>
  withFolder(async (folder) => {
    const photos = Array.from({ length: 12 }, () => png(700, 500));
    const file = await writeWord(path.join(folder, "album.docx"), [
      new docx.Paragraph("Our album"),
      ...photos.map((photo) => picture(photo, 350, 250)),
    ]);

    const opened = await openOfficeFile(file, { product: "pages" });

    assert.ok(fs.statSync(file).size > 10 * 1024 * 1024);
    assert.match(opened.html, /Our album/);
    assert.equal(opened.pictures.length, 12);
  }));

test("underlining and deeper headings in a Word file are kept", () =>
  withFolder(async (folder) => {
    const file = await writeWord(path.join(folder, "looks.docx"), [
      new docx.Paragraph({
        text: "Details",
        heading: docx.HeadingLevel.HEADING_4,
      }),
      new docx.Paragraph({
        children: [new docx.TextRun({ text: "important", underline: {} })],
      }),
    ]);

    const { html } = await openOfficeFile(file, { product: "pages" });

    assert.match(html, /<h3[ >].*Details.*<\/h3>/);
    assert.match(html, /<u>.*important.*<\/u>/);
  }));

test("picture sizes follow the older copy of a drawing, and are left out when they are not clear", () => {
  const drawing = (cx, blips) =>
    `<wp:inline><wp:extent cx="${cx}" cy="952500"/>${"<a:blip r:embed='x'/>".repeat(blips)}</wp:inline>`;

  assert.deepEqual(pictureSizes(drawing(1905000, 1)), [
    { width: "200", height: "100" },
  ]);
  assert.deepEqual(pictureSizes(drawing(1905000, 2)), [null, null]);
  assert.deepEqual(pictureSizes(drawing(0, 1)), [null]);
  assert.deepEqual(
    pictureSizes(
      `<mc:AlternateContent><mc:Choice>${drawing(1905000, 1)}</mc:Choice><mc:Fallback><v:imagedata r:id="x"/></mc:Fallback></mc:AlternateContent>`,
    ),
    [null],
  );
});

const LOOK = {
  words: ["One", "Two"],
  headings: 0,
  listItems: 0,
  cells: 0,
  pictures: 1,
  links: 0,
  notes: 0,
  comments: 0,
  bold: 0,
  italic: 0,
  underline: 0,
  struck: 0,
};

test("the checker names what changed, and nothing when all is kept", () => {
  assert.deepEqual(
    differences(LOOK, { ...LOOK, words: ["One ", "", "Two"] }),
    [],
  );
  assert.deepEqual(
    differences(LOOK, { ...LOOK, words: ["One"], pictures: 0 }),
    [
      'words differ from paragraph 2: "Two" became nothing',
      "pictures: 1 became 0",
    ],
  );
});

test("the checker compares what is shown with the Word file itself", () =>
  withFolder(async (folder) => {
    const file = await writeWord(path.join(folder, "both.docx"), [
      new docx.Paragraph("Fish & chips"),
      picture(png(8, 8), 20, 20),
    ]);

    const contents = await readContents(fs.readFileSync(file));

    const shown = { ...LOOK, words: ["Fish & chips"] };
    assert.deepEqual(missingAfterOpening(contents, shown), []);
    assert.deepEqual(
      missingAfterOpening(contents, { ...shown, words: ["Fish"], pictures: 0 }),
      [
        '1 pieces of text are not shown, starting with "Fish&chips"',
        "pictures: 1 in Word, 0 in Pages",
      ],
    );
  }));

test("the report counts every result and keeps its table whole", () => {
  const files = [
    { name: "a.docx", untouched: { differences: [] } },
    { name: "b|c.docx", rewritten: { differences: ["pictures: 1 became 0"] } },
    { name: "d.docx", refused: "This file is damaged." },
    { name: "e.docx", problem: "No Word file was saved." },
    { name: "f.docx", stopped: "Pages closed (exit 1)." },
  ];

  assert.deepEqual(files.map(outcome), [
    "kept",
    "changed",
    "refused",
    "failed",
    "stopped",
  ]);
  assert.deepEqual(summary(files), {
    kept: 1,
    changed: 1,
    refused: 1,
    failed: 1,
    stopped: 1,
  });
  assert.match(
    markdown(files),
    /\| b\\\|c\.docx \| changed \| Saved as a new Word file: pictures: 1 became 0 \|/,
  );
});

test("the checker finds Word files in folders inside, and skips Word's own lock files", () =>
  withFolder((folder) => {
    fs.mkdirSync(path.join(folder, "more"));
    for (const name of ["b.DOCX", "~$b.docx", "notes.txt", "more/a.docx"])
      fs.writeFileSync(path.join(folder, name), "");

    assert.deepEqual(
      findWordFiles(folder).map((file) => file.name),
      ["b.DOCX", "more/a.docx"],
    );
  }));

test(
  "Word files keep what they hold through the real Pages window",
  { skip: !inWindow && "set BRIGHTDESK_OFFLINE_E2E=1 to run it" },
  () =>
    withFolder(async (folder) => {
      await writeWord(path.join(folder, "photo.docx"), [
        new docx.Paragraph({
          text: "Holiday",
          heading: docx.HeadingLevel.HEADING_4,
        }),
        new docx.Paragraph({
          children: [
            new docx.TextRun("A "),
            new docx.TextRun({ text: "very", underline: {} }),
            new docx.TextRun(" large photo"),
          ],
        }),
        picture(png(1600, 900), 400, 225),
      ]);
      fs.writeFileSync(path.join(folder, "damaged.docx"), "not a Word file");
      const names = [
        "simple-list",
        "strikethrough",
        "tables",
        "tiny-picture",
        "underline",
        "footnotes",
        "comments",
      ];
      for (const name of names)
        fs.copyFileSync(
          path.join(samples, `${name}.docx`),
          path.join(folder, `${name}.docx`),
        );

      const results = checkWordFiles(findWordFiles(folder));

      assert.equal(results.length, names.length + 2);
      for (const file of results)
        assert.equal(
          outcome(file),
          file.name === "damaged.docx" ? "refused" : "kept",
          markdown([file]),
        );
      const photo = results.find((file) => file.name === "photo.docx");
      assert.equal(photo.opened.pictures, 1);
      assert.equal(photo.untouched.sameBytes, true);
      assert.equal(photo.edited.originalKept, true);
      // Changing a word keeps the original file, comments and all.
      const notes = results.find((file) => file.name === "comments.docx");
      assert.equal(notes.opened.comments, 2);
      assert.equal(notes.edited.originalKept, true);
    }),
);

test("the checker is not part of the installed program", () => {
  const { build } = require(path.join(root, "package.json"));
  assert.ok(!build.files.some((pattern) => /^scripts/.test(pattern)));
});
