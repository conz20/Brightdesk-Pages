'use strict';

const { TextDecoder } = require('node:util');

const MAX_DOCX_ZIP_ENTRIES = 20_000;
const MAX_EOCD_RECORDS = 16;
const MAX_DOCX_CENTRAL_DIRECTORY_BYTES = 32 * 1024 * 1024;
const MAX_DOCX_ZIP_ENTRY_NAME_BYTES = 4096;

const EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const ZIP64_EOCD_SIGNATURE = Buffer.from([0x50, 0x4b, 0x06, 0x06]);
const ZIP64_LOCATOR_SIGNATURE = Buffer.from([0x50, 0x4b, 0x06, 0x07]);
const CENTRAL_DIRECTORY_SIGNATURE = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
const CENTRAL_DIRECTORY_DIGITAL_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x05]);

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

function toSafeNumber(value, label) {
  if (value === null || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`The DOCX ZIP package contains an invalid ${label}.`);
  }
  return Number(value);
}


function assertSafePackagePartName(name) {
  if (
    !name ||
    name.startsWith('/') ||
    name.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(name)
  ) {
    throw new Error('The DOCX ZIP package contains an unsafe part name.');
  }

  const segments = name.split('/');
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    const isTrailingDirectorySeparator = index === segments.length - 1 && segment === '' && name.endsWith('/');
    if (segment === '.' || segment === '..' || (!segment && !isTrailingDirectorySeparator)) {
      throw new Error('The DOCX ZIP package contains an unsafe part path.');
    }
  }
}

function inspectCentralDirectory(bytes, offset, size, declaredEntries, endRecordOffset) {
  if (
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(size) ||
    offset < 0 ||
    size < 0 ||
    size > MAX_DOCX_CENTRAL_DIRECTORY_BYTES ||
    offset + size !== endRecordOffset ||
    offset + size > bytes.length
  ) {
    throw new Error('The DOCX ZIP package contains an invalid or oversized central directory.');
  }

  const directoryEnd = offset + size;
  let cursor = offset;
  let entries = 0;
  let digitalSignatureSeen = false;
  const partNames = new Set();
  const decoder = new TextDecoder('utf-8', { fatal: true });

  while (cursor < directoryEnd) {
    if (hasSignature(bytes, cursor, CENTRAL_DIRECTORY_SIGNATURE)) {
      const fixedHeaderEnd = cursor + 46;
      if (fixedHeaderEnd > directoryEnd) {
        throw new Error('The DOCX ZIP package contains a truncated central-directory header.');
      }

      const nameLength = readUInt16(bytes, cursor + 28);
      const extraLength = readUInt16(bytes, cursor + 30);
      const commentLength = readUInt16(bytes, cursor + 32);
      const diskNumberStart = readUInt16(bytes, cursor + 34);

      if ([nameLength, extraLength, commentLength, diskNumberStart].some(value => value === null)) {
        throw new Error('The DOCX ZIP package contains a malformed central-directory header.');
      }
      if (nameLength === 0 || nameLength > MAX_DOCX_ZIP_ENTRY_NAME_BYTES) {
        throw new Error('The DOCX ZIP package contains an entry name outside the safe length limit.');
      }
      if (diskNumberStart !== 0) {
        throw new Error('Multi-disk DOCX ZIP packages are not supported.');
      }

      const entryLength = 46 + nameLength + extraLength + commentLength;
      const entryEnd = cursor + entryLength;
      if (!Number.isSafeInteger(entryEnd) || entryEnd > directoryEnd) {
        throw new Error('The DOCX ZIP package contains a central-directory entry outside its declared bounds.');
      }

      let partName;
      try {
        partName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      } catch {
        throw new Error('The DOCX ZIP package contains a part name that is not valid UTF-8.');
      }
      assertSafePackagePartName(partName);
      if (partNames.has(partName)) {
        throw new Error('The DOCX ZIP package contains duplicate part names.');
      }
      partNames.add(partName);

      entries++;
      assertEntryCount(BigInt(entries));
      cursor = entryEnd;
      continue;
    }

    if (hasSignature(bytes, cursor, CENTRAL_DIRECTORY_DIGITAL_SIGNATURE)) {
      if (digitalSignatureSeen) {
        throw new Error('The DOCX ZIP package contains more than one central-directory digital signature.');
      }
      const signatureLength = readUInt16(bytes, cursor + 4);
      if (signatureLength === null || cursor + 6 + signatureLength !== directoryEnd) {
        throw new Error('The DOCX ZIP package contains an invalid central-directory digital signature.');
      }
      digitalSignatureSeen = true;
      cursor = directoryEnd;
      continue;
    }

    throw new Error('The DOCX ZIP package contains an invalid central-directory record.');
  }

  if (entries !== declaredEntries) {
    throw new Error('The DOCX ZIP package central-directory entry count does not match its end record.');
  }

  return entries;
}

function checkZip64EntryCount(bytes, eocdOffset) {
  const locatorOffset = eocdOffset - 20;
  if (!hasSignature(bytes, locatorOffset, ZIP64_LOCATOR_SIGNATURE)) {
    throw new Error('The DOCX ZIP package has ZIP64 sentinel values but no valid ZIP64 locator.');
  }

  const locatorDisk = readUInt32(bytes, locatorOffset + 4);
  const zip64OffsetValue = readUInt64(bytes, locatorOffset + 8);
  const totalDisks = readUInt32(bytes, locatorOffset + 16);

  if (locatorDisk !== 0 || totalDisks !== 1) {
    throw new Error('Multi-disk DOCX ZIP packages are not supported.');
  }

  const zip64Offset = toSafeNumber(zip64OffsetValue, 'ZIP64 end-record offset');
  if (zip64Offset >= locatorOffset || !hasSignature(bytes, zip64Offset, ZIP64_EOCD_SIGNATURE)) {
    throw new Error('The DOCX ZIP package contains an invalid ZIP64 end-record offset.');
  }

  const recordSize = readUInt64(bytes, zip64Offset + 4);
  if (recordSize === null || recordSize < 44n || BigInt(zip64Offset) + 12n + recordSize !== BigInt(locatorOffset)) {
    throw new Error('The DOCX ZIP package contains an invalid ZIP64 end-record length.');
  }

  const diskNumber = readUInt32(bytes, zip64Offset + 16);
  const directoryDisk = readUInt32(bytes, zip64Offset + 20);
  const entriesOnDisk = readUInt64(bytes, zip64Offset + 24);
  const totalEntries = readUInt64(bytes, zip64Offset + 32);
  const directorySizeValue = readUInt64(bytes, zip64Offset + 40);
  const directoryOffsetValue = readUInt64(bytes, zip64Offset + 48);

  if (
    diskNumber !== 0 ||
    directoryDisk !== 0 ||
    entriesOnDisk === null ||
    totalEntries === null ||
    entriesOnDisk !== totalEntries
  ) {
    throw new Error('Multi-disk DOCX ZIP packages are not supported.');
  }

  assertEntryCount(totalEntries);

  const directorySize = toSafeNumber(directorySizeValue, 'ZIP64 central-directory size');
  const directoryOffset = toSafeNumber(directoryOffsetValue, 'ZIP64 central-directory offset');
  inspectCentralDirectory(bytes, directoryOffset, directorySize, Number(totalEntries), zip64Offset);
}

function assertDocxZipEntryCount(value) {
  if (!Buffer.isBuffer(value) && !(value instanceof Uint8Array)) {
    throw new TypeError('DOCX ZIP preflight requires the original archive bytes.');
  }

  const bytes = Buffer.isBuffer(value)
    ? value
    : Buffer.from(value.buffer, value.byteOffset, value.byteLength);

  // A valid EOCD comment terminates the archive. Count signatures separately
  // from end-record candidates so embedded signatures cannot make the scan
  // unbounded, then require exactly one candidate at the archive boundary.
  // ZIP limits the EOCD comment to 65,535 bytes. The fixed EOCD record is
  // 22 bytes, so a valid EOCD signature must start within the final 65,557 bytes.
  // Bytes earlier in the archive (for example, embedded media) are not candidates.
  const eocdSearchStart = Math.max(0, bytes.length - 22 - 0xffff);
  let searchEnd = bytes.length;
  let seenEndRecords = 0;
  const endRecordCandidates = [];

  while (searchEnd > eocdSearchStart) {
    const candidateOffset = bytes.lastIndexOf(EOCD_SIGNATURE, searchEnd - 1);
    if (candidateOffset < eocdSearchStart) break;

    searchEnd = candidateOffset;
    seenEndRecords++;
    if (seenEndRecords > MAX_EOCD_RECORDS) {
      throw new Error(`The DOCX ZIP package contains too many end records (limit: ${MAX_EOCD_RECORDS}).`);
    }

    const commentLength = readUInt16(bytes, candidateOffset + 20);
    if (commentLength !== null && candidateOffset + 22 + commentLength === bytes.length) {
      endRecordCandidates.push(candidateOffset);
    }
  }

  if (endRecordCandidates.length === 0) {
    throw new Error('This DOCX file is not a valid Office Open XML package: no valid ZIP end record at the archive boundary.');
  }
  if (endRecordCandidates.length !== 1) {
    throw new Error('The DOCX ZIP package contains ambiguous end records.');
  }

  const eocdOffset = endRecordCandidates[0];
  const diskNumber = readUInt16(bytes, eocdOffset + 4);
  const directoryDisk = readUInt16(bytes, eocdOffset + 6);
  const entriesOnDisk = readUInt16(bytes, eocdOffset + 8);
  const totalEntries = readUInt16(bytes, eocdOffset + 10);
  const directorySize = readUInt32(bytes, eocdOffset + 12);
  const directoryOffset = readUInt32(bytes, eocdOffset + 16);

  if ([diskNumber, directoryDisk, entriesOnDisk, totalEntries, directorySize, directoryOffset].some(item => item === null)) {
    throw new Error('The DOCX ZIP package contains a truncated end record.');
  }

  const usesZip64 = diskNumber === 0xffff ||
    directoryDisk === 0xffff ||
    entriesOnDisk === 0xffff ||
    totalEntries === 0xffff ||
    directorySize === 0xffffffff ||
    directoryOffset === 0xffffffff;

  if (usesZip64) {
    checkZip64EntryCount(bytes, eocdOffset);
    return true;
  }

  if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw new Error('Multi-disk DOCX ZIP packages are not supported.');
  }

  assertEntryCount(BigInt(totalEntries));
  // Validate offset and size even for an empty archive; an empty entry count
  // must not bypass the central-directory boundary check.
  inspectCentralDirectory(bytes, directoryOffset, directorySize, totalEntries, eocdOffset);
  return true;
}

module.exports = {
  MAX_DOCX_ZIP_ENTRIES,
  MAX_EOCD_RECORDS,
  MAX_DOCX_CENTRAL_DIRECTORY_BYTES,
  MAX_DOCX_ZIP_ENTRY_NAME_BYTES,
  assertDocxZipEntryCount
};
