'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { openOfficeFile } = require('../src/file-service');
const { assertDocxZipEntryCount, MAX_DOCX_ZIP_ENTRIES } = require('../src/docx-zip-preflight');

const EOCD = Buffer.from('504b0506', 'hex');
const LOCAL = Buffer.from('504b0304', 'hex');
const CENTRAL = Buffer.from('504b0102', 'hex');

function makeLocalFile() {
  const name = Buffer.from('a');
  const header = Buffer.alloc(30);
  LOCAL.copy(header, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(name.length, 26);
  return Buffer.concat([header, name]);
}

function makeCentralFile(value = 'a') {
  const name = Buffer.from(value);
  const header = Buffer.alloc(46);
  CENTRAL.copy(header, 0);
  header.writeUInt16LE(45, 4);
  header.writeUInt16LE(45, 6);
  header.writeUInt16LE(name.length, 28);
  return Buffer.concat([header, name]);
}

function zip64EntryCountSample(entries, { classicCount = 0xffff, classicSize = 0xffffffff, classicOffset = 0xffffffff } = {}) {
  const localFile = makeLocalFile();
  const centralFiles = Buffer.concat(Array.from({ length: entries }, (_, index) => makeCentralFile(`part-${index}`)));
  const centralOffset = localFile.length;
  const centralSize = centralFiles.length;
  const zip64Offset = centralOffset + centralSize;

  const zip64 = Buffer.alloc(56);
  Buffer.from('504b0606', 'hex').copy(zip64, 0);
  zip64.writeBigUInt64LE(44n, 4);
  zip64.writeUInt16LE(45, 12);
  zip64.writeUInt16LE(45, 14);
  zip64.writeBigUInt64LE(BigInt(entries), 24);
  zip64.writeBigUInt64LE(BigInt(entries), 32);
  zip64.writeBigUInt64LE(BigInt(centralSize), 40);
  zip64.writeBigUInt64LE(BigInt(centralOffset), 48);

  const locator = Buffer.alloc(20);
  Buffer.from('504b0607', 'hex').copy(locator, 0);
  locator.writeBigUInt64LE(BigInt(zip64Offset), 8);
  locator.writeUInt32LE(1, 16);

  const eocd = Buffer.alloc(22);
  EOCD.copy(eocd, 0);
  eocd.writeUInt16LE(classicCount, 8);
  eocd.writeUInt16LE(classicCount, 10);
  eocd.writeUInt32LE(classicSize, 12);
  eocd.writeUInt32LE(classicOffset, 16);

  return Buffer.concat([localFile, centralFiles, zip64, locator, eocd]);
}

function classicZipWithCentralNames(names, declaredEntries = names.length) {
  const localFile = makeLocalFile();
  const centralFiles = Buffer.concat(names.map(name => makeCentralFile(name)));
  const centralOffset = localFile.length;
  const centralSize = centralFiles.length;
  const eocd = Buffer.alloc(22);
  EOCD.copy(eocd, 0);
  eocd.writeUInt16LE(declaredEntries, 8);
  eocd.writeUInt16LE(declaredEntries, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([localFile, centralFiles, eocd]);
}

function classicZipWithCentralEntries(actualEntries, declaredEntries) {
  const names = Array.from({ length: actualEntries }, (_, index) => `part-${index}`);
  return classicZipWithCentralNames(names, declaredEntries);
}

async function normalZip() {
  const zip = new JSZip();
  zip.file('word/document.xml', '<w:document/>');
  return zip.generateAsync({ type: 'nodebuffer' });
}

function replaceClassicEntryCount(bytes, count) {
  const copy = Buffer.from(bytes);
  const at = copy.lastIndexOf(EOCD);
  assert.ok(at >= 0, 'fixture must include an EOCD');
  copy.writeUInt16LE(count, at + 8);
  copy.writeUInt16LE(count, at + 10);
  return copy;
}

test('ZIP preflight accepts a normal DOCX-sized archive', async () => {
  assert.equal(assertDocxZipEntryCount(await normalZip()), true);
});

test('ZIP preflight accepts an EOCD comment at the maximum legal ZIP comment length', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const eocdAt = bytes.lastIndexOf(EOCD);
  assert.ok(eocdAt >= 0, 'fixture must include an EOCD');

  const comment = Buffer.alloc(0xffff, 0x41);
  const withMaximumComment = Buffer.concat([
    bytes.subarray(0, eocdAt + 22),
    comment
  ]);
  withMaximumComment.writeUInt16LE(comment.length, eocdAt + 20);

  assert.equal(assertDocxZipEntryCount(withMaximumComment), true);
});

test('ZIP preflight ignores EOCD signatures outside the legal end-record search window', async () => {
  const zip = new JSZip();
  const embedded = Buffer.alloc(70 * 1024, 0x41);
  for (let index = 0; index < 17; index++) {
    EOCD.copy(embedded, index * 8);
  }
  zip.file('[Content_Types].xml', '<Types/>');
  zip.file('word/document.xml', '<w:document/>');
  zip.file('word/media/embedded.bin', embedded, { binary: true });
  const bytes = Buffer.from(await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }));

  assert.equal(assertDocxZipEntryCount(bytes), true);
});

test('ZIP preflight rejects an excessive classic ZIP entry count before indexing', async () => {
  const bytes = replaceClassicEntryCount(await normalZip(), MAX_DOCX_ZIP_ENTRIES + 1);
  assert.throws(() => assertDocxZipEntryCount(bytes), /entry count limit/i);
});

test('ZIP preflight accepts ZIP64 entries within the limit', () => {
  assert.equal(assertDocxZipEntryCount(zip64EntryCountSample(3)), true);
});

test('ZIP preflight rejects an excessive ZIP64 entry count', () => {
  assert.throws(
    () => assertDocxZipEntryCount(zip64EntryCountSample(MAX_DOCX_ZIP_ENTRIES + 1)),
    /entry count limit/i
  );
});

test('ZIP64 entry count is checked when only the classic directory-size field is a sentinel', () => {
  const bytes = zip64EntryCountSample(MAX_DOCX_ZIP_ENTRIES + 1, {
    classicCount: 1,
    classicSize: 0xffffffff,
    classicOffset: 31
  });
  assert.throws(() => assertDocxZipEntryCount(bytes), /entry count limit/i);
});

test('ZIP preflight counts actual central-directory headers when the end record under-reports them', () => {
  const bytes = classicZipWithCentralEntries(MAX_DOCX_ZIP_ENTRIES + 1, 1);
  assert.throws(() => assertDocxZipEntryCount(bytes), /entry count limit/i);
});

test('ZIP preflight rejects duplicate central-directory part names before JSZip indexes them', () => {
  const bytes = classicZipWithCentralNames(['same.xml', 'same.xml']);
  assert.throws(() => assertDocxZipEntryCount(bytes), /duplicate part names/i);
});

test('ZIP preflight rejects traversal-based central-directory part names before JSZip indexes them', () => {
  const bytes = classicZipWithCentralNames(['../outside.xml']);
  assert.throws(() => assertDocxZipEntryCount(bytes), /unsafe part path/i);
});

test('ZIP preflight refuses excessive plausible end records', () => {
  const record = Buffer.alloc(22);
  EOCD.copy(record, 0);
  record.writeUInt16LE(1, 8);
  record.writeUInt16LE(1, 10);
  const bytes = Buffer.concat(Array.from({ length: 17 }, () => record));
  assert.throws(() => assertDocxZipEntryCount(bytes), /too many end records/i);
});

test('ZIP preflight rejects data appended after the end record', async () => {
  const bytes = Buffer.concat([await normalZip(), Buffer.from([0x41])]);
  assert.throws(() => assertDocxZipEntryCount(bytes), /end record|archive boundary|ambiguous/i);
});

test('ZIP preflight rejects an ambiguous end record embedded in the archive comment', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const realEndRecord = bytes.lastIndexOf(EOCD);
  assert.ok(realEndRecord >= 0, 'fixture must include an EOCD');

  const embeddedEndRecord = Buffer.alloc(22);
  EOCD.copy(embeddedEndRecord, 0);
  bytes.writeUInt16LE(embeddedEndRecord.length, realEndRecord + 20);

  const ambiguous = Buffer.concat([bytes, embeddedEndRecord]);
  assert.throws(() => assertDocxZipEntryCount(ambiguous), /ambiguous|multiple.*end record/i);
});

test('DOCX import runs ZIP entry-count preflight before JSZip conversion', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-docx-entry-limit-'));
  const filePath = path.join(directory, 'too-many-parts.docx');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('word/document.xml', '<w:document xmlns:w="urn:w"><w:body><w:p/></w:body></w:document>');
  try {
    const bytes = Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }));
    const eocdAt = bytes.lastIndexOf(EOCD);
    assert.ok(eocdAt >= 0);
    bytes.writeUInt16LE(MAX_DOCX_ZIP_ENTRIES + 1, eocdAt + 8);
    bytes.writeUInt16LE(MAX_DOCX_ZIP_ENTRIES + 1, eocdAt + 10);
    await fs.writeFile(filePath, bytes);
    await assert.rejects(openOfficeFile(filePath), /entry count limit/i);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('ZIP preflight rejects a truncated end-of-central-directory record', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  assert.throws(
    () => assertDocxZipEntryCount(bytes.subarray(0, bytes.length - 4)),
    /not a valid Office Open XML package|end record/i
  );
});

test('ZIP preflight rejects an end record with a comment length beyond the archive', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const eocdAt = bytes.lastIndexOf(EOCD);
  bytes.writeUInt16LE(1, eocdAt + 20);
  assert.throws(() => assertDocxZipEntryCount(bytes), /not a valid Office Open XML package|end record/i);
});

test('ZIP preflight rejects an invalid ZIP64 locator offset', () => {
  const bytes = zip64EntryCountSample(1);
  const locatorOffset = bytes.length - 42;
  bytes.writeBigUInt64LE(1n, locatorOffset + 8);
  assert.throws(() => assertDocxZipEntryCount(bytes), /invalid ZIP64 end-record offset/i);
});

test('ZIP preflight rejects multi-disk classic ZIP archives', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const eocdAt = bytes.lastIndexOf(EOCD);
  bytes.writeUInt16LE(1, eocdAt + 4);
  assert.throws(() => assertDocxZipEntryCount(bytes), /Multi-disk/i);
});

test('ZIP preflight rejects multi-disk ZIP64 locator records', () => {
  const bytes = zip64EntryCountSample(1);
  const locatorOffset = bytes.length - 42;
  bytes.writeUInt32LE(1, locatorOffset + 4);
  assert.throws(() => assertDocxZipEntryCount(bytes), /Multi-disk/i);
});

test('ZIP preflight rejects inconsistent central-directory offsets', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const eocdAt = bytes.lastIndexOf(EOCD);
  bytes.writeUInt32LE(bytes.readUInt32LE(eocdAt + 16) + 1, eocdAt + 16);
  assert.throws(() => assertDocxZipEntryCount(bytes), /invalid or oversized central directory/i);
});

test('ZIP preflight rejects a truncated central-directory entry header', () => {
  const localFile = makeLocalFile();
  const fullEntry = makeCentralFile('part');
  const truncatedEntry = fullEntry.subarray(0, fullEntry.length - 1);
  const eocd = Buffer.alloc(22);
  EOCD.copy(eocd, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(truncatedEntry.length, 12);
  eocd.writeUInt32LE(localFile.length, 16);
  const bytes = Buffer.concat([localFile, truncatedEntry, eocd]);
  assert.throws(() => assertDocxZipEntryCount(bytes), /central-directory entry outside its declared bounds/i);
});

test('ZIP preflight accepts the supported central-directory digital signature record', () => {
  const bytes = classicZipWithCentralNames(['word/document.xml']);
  const eocdAt = bytes.lastIndexOf(EOCD);
  const signature = Buffer.alloc(8);
  Buffer.from('504b0505', 'hex').copy(signature, 0);
  signature.writeUInt16LE(2, 4);
  signature[6] = 0xaa;
  signature[7] = 0x55;

  const signed = Buffer.concat([bytes.subarray(0, eocdAt), signature, bytes.subarray(eocdAt)]);
  const signedEocdAt = signed.lastIndexOf(EOCD);
  signed.writeUInt32LE(signed.readUInt32LE(signedEocdAt + 12) + signature.length, signedEocdAt + 12);
  assert.equal(assertDocxZipEntryCount(signed), true);
});

test('ZIP preflight rejects part names over the documented byte limit', () => {
  const bytes = classicZipWithCentralNames(['a'.repeat(4097)]);
  assert.throws(() => assertDocxZipEntryCount(bytes), /entry name outside the safe length limit/i);
});
