'use strict';

const MAX_DOCX_ZIP_ENTRIES = 20_000;
const MAX_EOCD_RECORDS = 16;

const EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ZIP64_EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x06, 0x06]);
const ZIP64_LOCATOR_SIGNATURE = Buffer.from([0x50, 0x4b, 0x06, 0x07]);
const CENTRAL_DIRECTORY_SIGNATURE = Buffer.from([0x50, 0x4b, 0x01, 0x02]);

function readUInt16(bytes, offset) {
  return offset >= 0 && offset + 2 <= bytes.length ? bytes.readUInt16LE(offset) : null;
}

function readUInt32(bytes, offset) {
  return offset >= 0 && offset + 4 <= bytes.length ? bytes.readUInt32LE(offset) : null;
}

function readUInt64(bytes, offset) {
  if (offset < 0 || offset + 8 > bytes.length) return null;
  return bytes.readBigUInt64LE(offset);
}

function hasSignature(bytes, offset, signature) {
  return offset >= 0 &&
    offset + signature.length <= bytes.length &&
    bytes.subarray(offset, offset + signature.length).equals(signature);
}

function assertEntryCount(count) {
  if (count > BigInt(MAX_DOCX_ZIP_ENTRIES)) {
    throw new Error(`The DOCX ZIP package exceeds the ${MAX_DOCX_ZIP_ENTRIES}-entry count limit.`);
  }
}

function checkZip64EntryCount(bytes, eocdOffset) {
  const locatorOffset = eocdOffset - 20;
  if (!hasSignature(bytes, locatorOffset, ZIP64_LOCATOR_SIGNATURE)) {
    throw new Error('The DOCX ZIP package has ZIP64 sentinel values but no valid ZIP64 locator.');
  }

  const locatorDisk = readUInt32(bytes, locatorOffset + 4);
  const zip64Offset = readUInt64(bytes, locatorOffset + 8);
  const totalDisks = readUInt32(bytes, locatorOffset + 16);

  if (locatorDisk !== 0 || totalDisks !== 1) {
    throw new Error('Multi-disk DOCX ZIP packages are not supported.');
  }
  if (zip64Offset === null || zip64Offset > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('The DOCX ZIP package contains an invalid ZIP64 end-record offset.');
  }

  const start = Number(zip64Offset);
  if (start < 0 || start >= locatorOffset) {
    throw new Error('The DOCX ZIP package contains an invalid ZIP64 end-record offset.');
  }

  let foundRecord = false;
  let cursor = start;
  while (cursor < locatorOffset) {
    const signatureAt = bytes.indexOf(ZIP64_EOCD_SIGNATURE, cursor);
    if (signatureAt < 0 || signatureAt >= locatorOffset) break;

    const recordSize = readUInt64(bytes, signatureAt + 4);
    const recordEnd = recordSize === null
      ? null
      : BigInt(signatureAt) + 12n + recordSize;

    if (
      recordSize !== null &&
      recordSize >= 44n &&
      recordEnd === BigInt(locatorOffset)
    ) {
      const diskNumber = readUInt32(bytes, signatureAt + 16);
      const directoryDisk = readUInt32(bytes, signatureAt + 20);
      const entriesOnDisk = readUInt64(bytes, signatureAt + 24);
      const totalEntries = readUInt64(bytes, signatureAt + 32);
      if (diskNumber !== null && directoryDisk !== null && entriesOnDisk !== null && totalEntries !== null) {
        if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== totalEntries) {
          throw new Error('Multi-disk DOCX ZIP packages are not supported.');
        }
        assertEntryCount(totalEntries);
        foundRecord = true;
      }
    }

    cursor = signatureAt + ZIP64_EOCD_SIGNATURE.length;
  }

  if (!foundRecord) {
    throw new Error('The DOCX ZIP package contains an invalid or incomplete ZIP64 end record.');
  }
}

function assertDocxZipEntryCount(value) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    throw new TypeError('DOCX ZIP preflight requires the original archive bytes.');
  }

  const bytes = Buffer.isBuffer(value)
    ? value
    : Buffer.from(value.buffer, value.byteOffset, value.byteLength);

  let searchEnd = bytes.length;
  let seenEndRecords = 0;

  while (searchEnd > 0) {
    const eocdOffset = bytes.lastIndexOf(EOCD_SIGNATURE, searchEnd - 1);
    if (eocdOffset < 0) break;

    searchEnd = eocdOffset;
    seenEndRecords++;
    if (seenEndRecords > MAX_EOCD_RECORDS) {
      throw new Error(`The DOCX ZIP package contains too many end records (limit: ${MAX_EOCD_RECORDS}).`);
    }

    const commentLength = readUInt16(bytes, eocdOffset + 20);
    if (commentLength === null) continue;
    if (eocdOffset + 22 + commentLength > bytes.length) continue;

    const diskNumber = readUInt16(bytes, eocdOffset + 4);
    const directoryDisk = readUInt16(bytes, eocdOffset + 6);
    const entriesOnDisk = readUInt16(bytes, eocdOffset + 8);
    const totalEntries = readUInt16(bytes, eocdOffset + 10);
    const directorySize = readUInt32(bytes, eocdOffset + 12);
    const directoryOffset = readUInt32(bytes, eocdOffset + 16);

    if ([diskNumber, directoryDisk, entriesOnDisk, totalEntries, directorySize, directoryOffset].some(item => item === null)) {
      continue;
    }

    const usesZip64 = diskNumber === 0xffff ||
      directoryDisk === 0xffff ||
      entriesOnDisk === 0xffff ||
      totalEntries === 0xffff ||
      directorySize === 0xffffffff ||
      directoryOffset === 0xffffffff;

    if (usesZip64) {
      // A false EOCD signature can occur inside a ZIP comment. Without the
      // immediately preceding locator it is not a usable ZIP64 end record.
      if (hasSignature(bytes, eocdOffset - 20, ZIP64_LOCATOR_SIGNATURE)) {
        checkZip64EntryCount(bytes, eocdOffset);
      }
      continue;
    }

    if (totalEntries === 0) return true;
    if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== totalEntries) {
      throw new Error('Multi-disk DOCX ZIP packages are not supported.');
    }

    if (totalEntries > MAX_DOCX_ZIP_ENTRIES && directoryOffset < eocdOffset) {
      const centralHeaderAt = bytes.indexOf(CENTRAL_DIRECTORY_SIGNATURE, directoryOffset);
      if (centralHeaderAt >= directoryOffset && centralHeaderAt + CENTRAL_DIRECTORY_SIGNATURE.length <= eocdOffset) {
        assertEntryCount(BigInt(Math.max(entriesOnDisk, totalEntries)));
      }
    }
  }

  return true;
}

module.exports = {
  MAX_DOCX_ZIP_ENTRIES,
  MAX_EOCD_RECORDS,
  assertDocxZipEntryCount
};
