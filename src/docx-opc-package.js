'use strict';

const CONTENT_TYPES_PART = '[Content_Types].xml';
const PART_NAME_CHARACTER = /^[A-Za-z0-9._~!$&'()*+,;=:@-]$/;
const UNRESERVED_CHARACTER = /^[A-Za-z0-9._~-]$/;

function invalidPartName(reason) {
  throw new Error(`This DOCX package contains an invalid package part name: ${reason}.`);
}

function validatePackageEntryName(name, isDirectory) {
  if (name === CONTENT_TYPES_PART && !isDirectory) return;

  if (name.startsWith('/') || name.includes('\\\\') || /[\u0000-\u001f\u007f]/.test(name)) {
    invalidPartName('absolute paths, backslashes and control characters are not allowed');
  }

  let candidate = name;
  if (isDirectory) {
    if (!candidate.endsWith('/')) invalidPartName('directory entries must end with a slash');
    candidate = candidate.slice(0, -1);
  } else if (candidate.endsWith('/')) {
    invalidPartName('part names must not end with a slash');
  }

  if (!candidate || candidate.includes('//')) {
    invalidPartName('empty path segments are not allowed');
  }

  for (const segment of candidate.split('/')) {
    if (!segment || segment === '.' || segment === '..' || segment.endsWith('.')) {
      invalidPartName('dot segments, empty segments and segments ending in a dot are not allowed');
    }

    for (let index = 0; index < segment.length; index += 1) {
      const character = segment[index];
      if (character === '%') {
        const encoded = segment.slice(index + 1, index + 3);
        if (!/^[0-9a-f]{2}$/i.test(encoded)) {
          invalidPartName('percent escapes must contain two hexadecimal digits');
        }
        const byte = Number.parseInt(encoded, 16);
        const decoded = String.fromCharCode(byte);
        if (byte === 0 || byte < 0x20 || byte === 0x7f || byte === 0x2f || byte === 0x5c) {
          invalidPartName('encoded separators and control characters are not allowed');
        }
        if (UNRESERVED_CHARACTER.test(decoded)) {
          invalidPartName('unreserved characters must not be percent-encoded');
        }
        index += 2;
        continue;
      }

      if (!PART_NAME_CHARACTER.test(character)) {
        invalidPartName('a path segment contains a character that is not valid in an OPC part URI');
      }
    }
  }
}

function assertSafeDocxPackagePaths(zip) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('A loaded DOCX package is required for package path validation.');
  }

  const partNames = new Set();
  for (const [key, entry] of Object.entries(zip.files)) {
    if (!entry || typeof entry.name !== 'string' || entry.name !== key) {
      throw new Error('This DOCX package contains an invalid package entry name.');
    }

    if (typeof entry.unsafeOriginalName === 'string' && entry.unsafeOriginalName !== entry.name) {
      throw new Error('This DOCX package contains an unsafe package part path.');
    }

    validatePackageEntryName(entry.name, entry.dir === true);
    if (entry.dir !== true) partNames.add(entry.name);
  }

  for (const name of partNames) {
    const segments = name.split('/');
    for (let index = 1; index < segments.length; index += 1) {
      const parentName = segments.slice(0, index).join('/');
      if (partNames.has(parentName)) {
        invalidPartName('a part cannot also be the parent path of another part');
      }
    }
  }

  return true;
}

module.exports = {
  assertSafeDocxPackagePaths
};
