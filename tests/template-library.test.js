"use strict";

// Importing templates into Pages: the safety checks, the user-data storage and the template list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const JSZip = require("jszip");
const { Document, Packer, Paragraph, TextRun } = require("docx");
const { openOfficeFile } = require("../src/file-service");
const { TemplateLibrary, signatureOf } = require("../src/template-library");
const { findScanner, scanFile } = require("../src/template-virus-scan");

const clean = async () => ({
  status: "clean",
  scanner: "Test scanner",
  detail: "Test scanner found nothing.",
});
const noScanner = async () => ({
  status: "unavailable",
  scanner: null,
  detail: "No virus scanner was found on this computer.",
});

async function tempFolder() {
  return fs.mkdtemp(path.join(os.tmpdir(), "bd-template-library-"));
}

async function wordBytes(text = "Quarterly report") {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text, bold: true })] }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

// A Word template is a Word package whose main part is marked as a template.
async function wordTemplateBytes(text) {
  const zip = await JSZip.loadAsync(await wordBytes(text));
  const types = await zip.file("[Content_Types].xml").async("string");
  zip.file(
    "[Content_Types].xml",
    types.replace(
      "wordprocessingml.document.main+xml",
      "wordprocessingml.template.main+xml",
    ),
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function withExtra(bytes, name, content) {
  const zip = await JSZip.loadAsync(bytes);
  zip.file(name, content);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

async function writeFile(folder, name, bytes) {
  const file = path.join(folder, name);
  await fs.writeFile(file, bytes);
  return file;
}

function library(folder, scan = clean) {
  return new TemplateLibrary(path.join(folder, "user-data"), {
    convert: (file) => openOfficeFile(file),
    scan,
  });
}

test("a Word template is imported, listed, opened as a document and removed", async () => {
  const folder = await tempFolder();
  const file = await writeFile(
    folder,
    "Monthly Newsletter.dotx",
    await wordTemplateBytes("Monthly newsletter heading"),
  );
  const templates = library(folder);

  const record = await templates.importFile(file);
  assert.equal(record.name, "Monthly Newsletter");
  assert.equal(record.format, "dotx");
  assert.equal(record.scan.status, "clean");

  const listed = await templates.list();
  assert.deepEqual(
    listed.map((item) => item.id),
    [record.id],
  );

  const opened = await templates.open(record.id);
  assert.match(opened.html, /Monthly newsletter heading/);
  assert.match(opened.html, /<strong>/);

  // Kept in the person's own data folder, with the original file alongside the Pages version.
  const kept = await fs.readdir(
    path.join(folder, "user-data", "imported-templates", record.id),
  );
  assert.deepEqual(kept.sort(), [
    "info.json",
    "original.dotx",
    "template.json",
  ]);

  await templates.remove(record.id);
  assert.deepEqual(await templates.list(), []);
});

test("imported templates are still there after Pages starts again", async () => {
  const folder = await tempFolder();
  const file = await writeFile(
    folder,
    "Letter.docx",
    await wordBytes("Dear reader"),
  );
  const record = await library(folder).importFile(file);
  const again = library(folder);
  assert.equal((await again.list())[0].id, record.id);
  assert.match((await again.open(record.id)).html, /Dear reader/);
});

test("a file named as Word but holding something else is refused", async () => {
  const folder = await tempFolder();
  const file = await writeFile(
    folder,
    "invoice.docx",
    Buffer.from("MZ\x90\x00 this is really a program"),
  );
  await assert.rejects(
    library(folder).importFile(file),
    (error) => error.reason === "wrong-kind",
  );
  assert.deepEqual(await library(folder).list(), []);
});

test("a Word package with a program hidden inside is refused", async () => {
  const folder = await tempFolder();
  const bytes = await withExtra(
    await wordBytes(),
    "word/media/setup.exe",
    Buffer.from("MZ program"),
  );
  const file = await writeFile(folder, "brochure.dotx", bytes);
  await assert.rejects(
    library(folder).importFile(file),
    (error) => error.reason === "program-inside",
  );
});

test("a ZIP bomb is refused before it is unpacked", async () => {
  const folder = await tempFolder();
  const bytes = await withExtra(
    await wordBytes(),
    "word/media/filler.bin",
    Buffer.alloc(40 * 1024 * 1024),
  );
  const file = await writeFile(folder, "bomb.docx", bytes);
  await assert.rejects(
    library(folder).importFile(file),
    (error) => error.reason === "zip-bomb",
  );
});

test("macros are never kept, and the person is told", async () => {
  const folder = await tempFolder();
  // Declared the way Word declares a macro part, so the file is realistic.
  const zip = await JSZip.loadAsync(
    await withExtra(await wordBytes("Has a macro"), "word/vbaProject.bin", Buffer.from("macro bytes")),
  );
  const types = await zip.file("[Content_Types].xml").async("string");
  zip.file(
    "[Content_Types].xml",
    types.replace(
      "</Types>",
      '<Override PartName="/word/vbaProject.bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>',
    ),
  );
  const bytes = await zip.generateAsync({ type: "nodebuffer" });
  const file = await writeFile(folder, "with macro.dotx", bytes);
  const templates = library(folder);
  const record = await templates.importFile(file);
  assert.ok(
    record.warnings.some(
      (item) => /macros/i.test(item) && /never run/i.test(item),
    ),
  );
  const opened = await templates.open(record.id);
  assert.doesNotMatch(opened.html, /macro bytes/);
});

test("a threat or a failed scan is refused; no scanner means the file is still checked by Pages", async () => {
  const folder = await tempFolder();
  const file = await writeFile(folder, "plain.docx", await wordBytes());
  const threat = async () => ({
    status: "threat",
    scanner: "Test scanner",
    detail: "Test scanner reported a threat in this file.",
  });
  const failed = async () => ({
    status: "error",
    scanner: "Test scanner",
    detail: "Test scanner could not check this file.",
  });
  await assert.rejects(
    library(folder, threat).importFile(file),
    (error) => error.reason === "threat",
  );
  await assert.rejects(
    library(folder, failed).importFile(file),
    (error) => error.reason === "scan-failed",
  );
  const record = await library(folder, noScanner).importFile(file);
  assert.equal(record.scan.status, "unavailable");
});

test("only Word files can be imported into Pages, and a nonsense id is refused", async () => {
  const folder = await tempFolder();
  const file = await writeFile(folder, "notes.txt", Buffer.from("hello"));
  await assert.rejects(
    library(folder).importFile(file),
    (error) => error.reason === "unsupported",
  );
  await assert.rejects(
    library(folder).open("../../etc"),
    (error) => error.reason === "bad-id",
  );
  await assert.rejects(
    library(folder).remove("../../etc"),
    (error) => error.reason === "bad-id",
  );
});

test("renaming a template keeps it and changes only its name", async () => {
  const folder = await tempFolder();
  const file = await writeFile(
    folder,
    "old name.docx",
    await wordBytes("Body text"),
  );
  const templates = library(folder);
  const record = await templates.importFile(file);
  await templates.rename(record.id, "  Team   report\n");
  const [renamed] = await templates.list();
  assert.equal(renamed.name, "Team report");
  assert.match((await templates.open(record.id)).html, /Body text/);
});

test("file signatures are recognised", () => {
  assert.equal(signatureOf(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0])), "zip");
  assert.equal(
    signatureOf(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
    "ole",
  );
  assert.equal(signatureOf(Buffer.from("MZ")), "unknown");
});

test("the virus scanner used is the computer's own, and its answer is read correctly", async () => {
  const windows = findScanner({
    platform: "win32",
    env: { ProgramFiles: "C:\\Program Files" },
    exists: () => true,
  });
  assert.equal(windows.name, "Microsoft Defender");
  assert.deepEqual(windows.args("C:\\t.docx").slice(0, 4), [
    "-Scan",
    "-ScanType",
    "3",
    "-File",
  ]);
  assert.equal(
    findScanner({ platform: "win32", env: {}, exists: () => false }),
    null,
  );
  const linux = findScanner({
    platform: "linux",
    env: {},
    which: () => "/usr/bin/clamscan",
  });
  assert.equal(linux.name, "ClamAV");
  assert.equal(
    findScanner({ platform: "linux", env: {}, which: () => null }),
    null,
  );

  const answer = (code) =>
    scanFile("/t.docx", { scanner: linux, run: async () => ({ code }) });
  assert.equal((await answer(0)).status, "clean");
  assert.equal((await answer(1)).status, "threat");
  assert.equal((await answer(2)).status, "error");
  assert.equal(
    (await scanFile("/t.docx", { scanner: null })).status,
    "unavailable",
  );
});
