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

function zip64EntryCountSample(entries, { classicCount = 0xffff, classicSize = 0xffffffff, classicOffset = 0xffffffff } = {}) {
  const name = Buffer.from('a');
  const local = Buffer.alloc(30);
  Buffer.from('504b0304', 'hex').copy(local, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(name.length, 26);
  const localFile = Buffer.concat([local, name]);

  const central = Buffer.alloc(46);
  Buffer.from('504b0102', 'hex').copy(central, 0);
  central.writeUInt16LE(45, 4);
  central.writeUInt16LE(45, 6);
  central.writeUInt16LE(name.length, 28);
  const centralFile = Buffer.concat([central, name]);

  const centralOffset = localFile.length;
  const centralSize = centralFile.length;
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

  return Buffer.concat([localFile, centralFile, zip64, locator, eocd]);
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

test('ZIP preflight rejects an excessive classic ZIP entry count before indexing', async () => {
  const bytes = replaceClassicEntryCount(await normalZip(), MAX_DOCX_ZIP_ENTRIES + 1);
  assert.throws(() => assertDocxZipEntryCount(bytes), /entry count limit/i);
});

test('ZIP preflight accepts a ZIP64 archive within the entry limit', () => {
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

test('ZIP preflight refuses excessive plausible end records', () => {
  const record = Buffer.alloc(22);
  EOCD.copy(record, 0);
  record.writeUInt16LE(1, 8);
  record.writeUInt16LE(1, 10);
  const bytes = Buffer.concat(Array.from({ length: 17 }, () => record));
  assert.throws(() => assertDocxZipEntryCount(bytes), /too many end records/i);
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
