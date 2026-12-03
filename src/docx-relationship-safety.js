'use strict';

const { XMLParser, XMLValidator } = require('fast-xml-parser');

const RELATIONSHIP_NAMESPACE = 'http://schemas.openxmlformats.org/package/2006/relationships';
const MAX_RELATIONSHIP_PART_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_RELATIONSHIP_BYTES = 8 * 1024 * 1024;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: false,
  processEntities: true,
  allowBooleanAttributes: false
});

function isRelationshipPart(name) {
  return typeof name === 'string' && /(?:^|\/)_rels\/[^/]*\.rels$/i.test(name);
}

function sourcePartForRelationshipsPart(name) {
  if (name === '_rels/.rels') return '';
  const match = name.match(/^(.*\/)?_rels\/([^/]+)\.rels$/i);
  if (!match) throw new Error('The DOCX package contains an invalid relationships part name.');
  return (match[1] || '') + match[2];
}

function localName(name) {
  return String(name).split(':').pop();
}

function relationshipAttributes(xml, partName) {
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error('DOCX relationship XML must not contain a DOCTYPE or DTD entity declaration.');
  }

  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new Error('The DOCX package contains malformed relationship XML.');
  }

  let parsed;
  try {
    parsed = parser.parse(xml);
  } catch {
    throw new Error('The DOCX package contains unreadable relationship XML.');
  }

  const rootKey = Object.keys(parsed || {}).find(key => localName(key) === 'Relationships');
  if (!rootKey || !parsed[rootKey] || typeof parsed[rootKey] !== 'object') {
    throw new Error('The DOCX package contains an invalid relationships document.');
  }

  const root = parsed[rootKey];
  const rootPrefix = rootKey.includes(':') ? rootKey.split(':')[0] : '';
  const namespaceAttribute = rootPrefix ? `@_xmlns:${rootPrefix}` : '@_xmlns';
  if (root[namespaceAttribute] !== RELATIONSHIP_NAMESPACE) {
    throw new Error('The DOCX package contains a relationships document with an unsupported namespace.');
  }

  const relationshipKey = Object.keys(root).find(key => localName(key) === 'Relationship');
  if (!relationshipKey) return [];

  const items = Array.isArray(root[relationshipKey]) ? root[relationshipKey] : [root[relationshipKey]];
  return items.map(item => {
    const id = item && item['@_Id'];
    const type = item && item['@_Type'];
    const target = item && item['@_Target'];
    if (
      !item ||
      typeof item !== 'object' ||
      typeof id !== 'string' ||
      !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id) ||
      typeof type !== 'string' ||
      !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(type) ||
      typeof target !== 'string' ||
      !target
    ) {
      throw new Error(`The DOCX package contains an invalid relationship entry in ${partName}.`);
    }

    const mode = item['@_TargetMode'] || 'Internal';
    if (mode !== 'Internal' && mode !== 'External') {
      throw new Error(`The DOCX package contains an invalid relationship target mode in ${partName}.`);
    }

    return { id, type, target, mode };
  });
}

function resolveInternalRelationshipTarget(sourcePart, target) {
  if (typeof target !== 'string' || !target || /[\u0000-\u001f\u007f]/.test(target) || target.includes('\\')) {
    throw new Error('A DOCX internal relationship contains an invalid target URI.');
  }

  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(target) || target.startsWith('//')) {
    throw new Error('A DOCX internal relationship target must resolve to a package part.');
  }

  const delimiter = target.search(/[?#]/);
  const pathReference = delimiter < 0 ? target : target.slice(0, delimiter);
  if (!pathReference) {
    if (!sourcePart) throw new Error('A DOCX package-level relationship has an empty internal target.');
    return sourcePart;
  }

  const absolutePackagePath = pathReference.startsWith('/');
  const rawPath = absolutePackagePath ? pathReference.slice(1) : pathReference;
  if (!rawPath || rawPath.endsWith('/')) {
    throw new Error('A DOCX internal relationship target must identify a package part.');
  }

  const segments = absolutePackagePath || !sourcePart
    ? []
    : sourcePart.split('/').slice(0, -1);

  for (const rawSegment of rawPath.split('/')) {
    if (!rawSegment) throw new Error('A DOCX internal relationship target contains an empty path segment.');

    let segment;
    try {
      segment = decodeURIComponent(rawSegment);
    } catch {
      throw new Error('A DOCX internal relationship target contains invalid URI encoding.');
    }

    if (
      segment.includes('/') ||
      segment.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(segment)
    ) {
      throw new Error('A DOCX internal relationship target contains an invalid encoded path segment.');
    }

    if (segment === '.') continue;
    if (segment === '..') {
      if (!segments.length) {
        throw new Error('A DOCX internal relationship target escapes the package root.');
      }
      segments.pop();
      continue;
    }

    segments.push(segment);
  }

  if (!segments.length) {
    throw new Error('A DOCX internal relationship target does not identify a package part.');
  }

  return segments.join('/');
}

async function assertSafeDocxRelationships(zip) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('This DOCX file is not a valid Office Open XML package.');
  }

  const parts = Object.values(zip.files).filter(entry => entry && entry.dir !== true && isRelationshipPart(entry.name));
  let totalBytes = 0;

  for (const entry of parts) {
    const size = entry._data?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error('The DOCX package contains relationship XML with invalid size metadata.');
    }
    if (size > MAX_RELATIONSHIP_PART_BYTES || totalBytes + size > MAX_TOTAL_RELATIONSHIP_BYTES) {
      throw new Error('The DOCX package relationship data exceeds the safe inspection limit.');
    }

    totalBytes += size;
    const xml = await entry.async('string');
    if (Buffer.byteLength(xml, 'utf8') > MAX_RELATIONSHIP_PART_BYTES) {
      throw new Error('The DOCX package contains an oversized relationships part.');
    }

    const sourcePart = sourcePartForRelationshipsPart(entry.name);
    const relationships = relationshipAttributes(xml, entry.name);
    for (const relationship of relationships) {
      if (relationship.mode === 'External') continue;
      resolveInternalRelationshipTarget(sourcePart, relationship.target);
    }
  }

  return true;
}

module.exports = {
  MAX_RELATIONSHIP_PART_BYTES,
  MAX_TOTAL_RELATIONSHIP_BYTES,
  RELATIONSHIP_NAMESPACE,
  relationshipAttributes,
  assertSafeDocxRelationships,
  isRelationshipPart,
  resolveInternalRelationshipTarget,
  sourcePartForRelationshipsPart
};
