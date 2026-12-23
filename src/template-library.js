"use strict";

// The templates a person imports into Brightdesk Pages, kept as their own data:
// <user data>/imported-templates/<id>/ holds the original file, the Pages version of it and a short record.
// It is never inside the installed program, so updates, built-in template changes and reinstalling leave it alone.
//
// Before anything is kept, the file passes these checks, in order:
//  1. It is an ordinary file of a supported kind and size.
//  2. Its first bytes match its kind (a Word package is a ZIP; an older Word file is an OLE compound file).
//  3. A Word package is inspected: safe part names, a sane size, not a ZIP bomb, and no programs or scripts inside.
//  4. The computer's own virus scanner checks it, where one is installed. A reported threat, or a scan that fails, is refused.
//  5. Pages reads it with its own safe Word reader. Macros, ActiveX controls and outside links never run and are not kept.
// No check here promises a file is free of viruses.

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const MAX_TEMPLATE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 5_000;
const MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 120;
const MAX_TEMPLATES = 500;
const MAX_NAME_LENGTH = 120;
const ID_PATTERN = /^[a-f0-9]{24}$/;

const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const OLE_SIGNATURE = Buffer.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);

const FORMATS = Object.freeze({
  ".docx": { signature: "zip", label: "Word document" },
  ".dotx": { signature: "zip", label: "Word template" },
  ".doc": { signature: "ole", label: "Word 97–2003 document" },
  ".dot": { signature: "ole", label: "Word 97–2003 template" },
});

// Parts inside a package that are programs or scripts. A template never needs these, so the file is refused.
const PROGRAM_PART =
  /\.(exe|dll|com|scr|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|msi|msp|jar|sh|app|cpl|lnk|reg)$/i;

class TemplateImportError extends Error {
  constructor(message, reason) {
    super(message);
    this.name = "TemplateImportError";
    this.reason = reason;
  }
}

function refuse(reason, message) {
  throw new TemplateImportError(message, reason);
}

function assertId(id) {
  if (typeof id !== "string" || !ID_PATTERN.test(id))
    refuse("bad-id", "This template could not be found.");
  return id;
}

function cleanName(value) {
  const name = String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH);
  return name || "Imported template";
}

function signatureOf(buffer) {
  if (buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_SIGNATURE))
    return "zip";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(OLE_SIGNATURE))
    return "ole";
  return "unknown";
}

// Checks 1 and 2: kind, size and first bytes. Returns the file's bytes and its format.
async function readCheckedFile(filePath) {
  const extension = path.extname(String(filePath || "")).toLowerCase();
  const format = FORMATS[extension];
  if (!format)
    refuse(
      "unsupported",
      "Pages can import Word templates and documents (.dotx, .docx, .dot, .doc).",
    );
  let info;
  try {
    info = await fs.lstat(filePath);
  } catch {
    refuse("missing", "This file could not be found.");
  }
  if (!info.isFile())
    refuse(
      "not-a-file",
      "Only an ordinary file can be imported as a template.",
    );
  if (info.size === 0) refuse("empty", "This file is empty.");
  if (info.size > MAX_TEMPLATE_FILE_BYTES)
    refuse("too-large", "This file is over the 50 MB template limit.");
  const bytes = await fs.readFile(filePath);
  if (signatureOf(bytes) !== format.signature) {
    refuse(
      "wrong-kind",
      `This file is named as a ${format.label}, but it is not one. It was not imported.`,
    );
  }
  return { bytes, extension, format };
}

// Check 3: look inside a Word package without unpacking it to disk.
async function inspectPackage(bytes) {
  const JSZip = require("jszip");
  const { assertDocxZipEntryCount } = require("./docx-zip-preflight");
  const { assertSafeDocxEntryNames } = require("./file-service");
  try {
    assertDocxZipEntryCount(bytes);
  } catch {
    refuse(
      "too-many-parts",
      "This file has too many parts inside to check safely. It was not imported.",
    );
  }
  let zip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    refuse(
      "damaged",
      "This file is damaged or is not a real Word file. It was not imported.",
    );
  }
  try {
    assertSafeDocxEntryNames(zip);
  } catch {
    refuse(
      "unsafe-names",
      "This file contains parts with unsafe names. It was not imported.",
    );
  }
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  if (entries.length > MAX_ZIP_ENTRIES)
    refuse(
      "too-many-parts",
      "This file has too many parts inside to check safely. It was not imported.",
    );
  let uncompressed = 0;
  let compressed = 0;
  const notes = new Set();
  for (const entry of entries) {
    const size = entry._data?.uncompressedSize;
    const packed = entry._data?.compressedSize;
    if (
      !Number.isSafeInteger(size) ||
      size < 0 ||
      !Number.isSafeInteger(packed) ||
      packed < 0
    ) {
      refuse(
        "damaged",
        "This file is damaged or is not a real Word file. It was not imported.",
      );
    }
    uncompressed += size;
    compressed += packed;
    if (PROGRAM_PART.test(entry.name))
      refuse(
        "program-inside",
        "This file has a program or script hidden inside it. It was not imported.",
      );
    if (/(^|\/)vbaProject\.bin$/i.test(entry.name)) notes.add("macros");
    if (/(^|\/)activeX\//i.test(entry.name)) notes.add("activex");
    if (/(^|\/)embeddings\//i.test(entry.name)) notes.add("embedded-objects");
  }
  if (uncompressed > MAX_UNCOMPRESSED_BYTES)
    refuse(
      "too-large",
      "This file unpacks to more than 200 MB, so it was not imported.",
    );
  if (
    compressed > 0 &&
    uncompressed / compressed > MAX_COMPRESSION_RATIO &&
    uncompressed > 10 * 1024 * 1024
  ) {
    refuse(
      "zip-bomb",
      "This file is packed in a way used to overload computers. It was not imported.",
    );
  }
  if (!zip.file("[Content_Types].xml"))
    refuse(
      "damaged",
      "This file is damaged or is not a real Word file. It was not imported.",
    );
  return [...notes];
}

const NOTE_MESSAGES = Object.freeze({
  macros:
    "This template had macros. They never run in Pages and were not kept.",
  activex:
    "This template had ActiveX controls. They never run in Pages and were not kept.",
  "embedded-objects":
    "Objects from other programs inside this template are not shown.",
});

class TemplateLibrary {
  // convert(filePath) turns the checked file into a Pages document: { title, html, importWarnings }.
  // scan(filePath) is the computer's virus scanner (see template-virus-scan.js).
  constructor(
    userDataDirectory,
    { convert, scan, now = () => new Date() } = {},
  ) {
    if (typeof userDataDirectory !== "string" || !userDataDirectory.trim()) {
      throw new Error("A user-data folder is required for imported templates.");
    }
    if (typeof convert !== "function" || typeof scan !== "function")
      throw new Error("Template import needs a reader and a scanner.");
    this.directory = path.join(userDataDirectory, "imported-templates");
    this.convert = convert;
    this.scan = scan;
    this.now = now;
    this.queue = Promise.resolve();
  }

  async ensureDirectory() {
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const info = await fs.lstat(this.directory);
    if (info.isSymbolicLink() || !info.isDirectory())
      throw new Error("The imported templates folder must be a real folder.");
    return this.directory;
  }

  folderFor(id) {
    return path.join(this.directory, assertId(id));
  }

  // One import at a time, so two at once cannot both pass the count limit.
  importFile(filePath) {
    const run = this.queue.then(() => this.importNow(filePath));
    this.queue = run.catch(() => {});
    return run;
  }

  async importNow(filePath) {
    const { bytes, extension, format } = await readCheckedFile(filePath);
    const notes = format.signature === "zip" ? await inspectPackage(bytes) : [];
    const scan = await this.scan(filePath);
    if (scan.status === "threat")
      refuse("threat", `${scan.detail} It was not imported.`);
    if (scan.status === "error")
      refuse("scan-failed", `${scan.detail} To be safe, it was not imported.`);
    if ((await this.list()).length >= MAX_TEMPLATES)
      refuse(
        "full",
        "You already have 500 imported templates. Remove some to import more.",
      );

    await this.ensureDirectory();
    const id = crypto.randomBytes(12).toString("hex");
    const staging = path.join(this.directory, `.incoming-${id}`);
    await fs.mkdir(staging, { mode: 0o700 });
    try {
      const original = path.join(staging, `original${extension}`);
      await fs.writeFile(original, bytes, { mode: 0o600 });
      let document;
      try {
        document = await this.convert(original);
      } catch (error) {
        refuse(
          "unreadable",
          `Pages could not read this template, so it was not imported. ${error && error.message ? error.message : ""}`.trim(),
        );
      }
      if (!document || typeof document.html !== "string")
        refuse(
          "unreadable",
          "Pages could not read this template, so it was not imported.",
        );
      const warnings = [
        ...new Set([
          ...notes.map((code) => NOTE_MESSAGES[code]),
          ...(Array.isArray(document.importWarnings)
            ? document.importWarnings.filter((item) => typeof item === "string")
            : []),
        ]),
      ];
      const record = {
        id,
        name: cleanName(path.basename(filePath, extension)),
        fileName: path.basename(filePath),
        format: extension.slice(1),
        importedAt: this.now().toISOString(),
        sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        scan: { status: scan.status, scanner: scan.scanner || null },
        warnings,
      };
      await fs.writeFile(
        path.join(staging, "template.json"),
        JSON.stringify({ title: record.name, html: document.html }),
        { mode: 0o600 },
      );
      await fs.writeFile(
        path.join(staging, "info.json"),
        `${JSON.stringify(record, null, 2)}\n`,
        { mode: 0o600 },
      );
      await fs.rename(staging, this.folderFor(id));
      return record;
    } catch (error) {
      await fs.rm(staging, { recursive: true, force: true });
      throw error;
    }
  }

  async list() {
    let names;
    try {
      names = await fs.readdir(this.directory);
    } catch {
      return [];
    }
    const records = [];
    for (const name of names) {
      if (!ID_PATTERN.test(name)) continue;
      try {
        const record = JSON.parse(
          await fs.readFile(
            path.join(this.directory, name, "info.json"),
            "utf8",
          ),
        );
        if (record && record.id === name) records.push(record);
      } catch {
        // A damaged record is skipped, never shown half-read.
      }
    }
    return records.sort((a, b) =>
      String(b.importedAt).localeCompare(String(a.importedAt)),
    );
  }

  async open(id) {
    const folder = this.folderFor(id);
    try {
      const document = JSON.parse(
        await fs.readFile(path.join(folder, "template.json"), "utf8"),
      );
      const record = JSON.parse(
        await fs.readFile(path.join(folder, "info.json"), "utf8"),
      );
      return {
        title: document.title,
        html: document.html,
        warnings: record.warnings || [],
      };
    } catch {
      refuse("missing", "This template could not be found.");
    }
  }

  async rename(id, name) {
    const file = path.join(this.folderFor(id), "info.json");
    let record;
    try {
      record = JSON.parse(await fs.readFile(file, "utf8"));
    } catch {
      refuse("missing", "This template could not be found.");
    }
    record.name = cleanName(name);
    const temporary = `${file}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(temporary, `${JSON.stringify(record, null, 2)}\n`, {
      mode: 0o600,
    });
    await fs.rename(temporary, file);
    return record;
  }

  async remove(id) {
    const folder = this.folderFor(id);
    try {
      await fs.access(path.join(folder, "info.json"));
    } catch {
      refuse("missing", "This template could not be found.");
    }
    await fs.rm(folder, { recursive: true, force: true });
    return true;
  }
}

module.exports = {
  TemplateLibrary,
  TemplateImportError,
  FORMATS,
  readCheckedFile,
  inspectPackage,
  signatureOf,
  MAX_TEMPLATE_FILE_BYTES,
};
