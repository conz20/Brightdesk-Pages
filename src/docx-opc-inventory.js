'use strict';

const { XMLParser, XMLValidator } = require('fast-xml-parser');
const {
  assertSafeDocxRelationships,
  isRelationshipPart,
  relationshipAttributes,
  resolveInternalRelationshipTarget,
  sourcePartForRelationshipsPart
} = require('./docx-relationship-safety');

const CONTENT_TYPES_NAMESPACE = 'http://schemas.openxmlformats.org/package/2006/content-types';
const MAX_DOCX_OPC_PARTS = 20_000;
const MAX_DOCX_OPC_CONTENT_TYPES_BYTES = 2 * 1024 * 1024;
const MAX_DOCX_OPC_RELATIONSHIP_PART_BYTES = 2 * 1024 * 1024;
const MAX_DOCX_OPC_TOTAL_RELATIONSHIP_BYTES = 8 * 1024 * 1024;
const MAX_DOCX_OPC_RELATIONSHIPS = 40_000;
const CONTENT_TYPES_PART = '[Content_Types].xml';
const ROOT_RELATIONSHIPS_PART = '_rels/.rels';
const OFFICE_DOCUMENT_RELATIONSHIP_SUFFIX = '/officeDocument';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: false,
  processEntities: true,
  allowBooleanAttributes: false
});

function localName(name) {
  return String(name).split(':').pop();
}

function hasDtd(xml) {
  return /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml);
}

function assertValidXml(xml, label) {
  if (hasDtd(xml)) {
    throw new Error(`The DOCX package ${label} must not contain a DOCTYPE or DTD entity declaration.`);
  }
  if (XMLValidator.validate(xml) !== true) {
    throw new Error(`The DOCX package contains malformed ${label} XML.`);
  }
}

function parseXml(xml, label) {
  assertValidXml(xml, label);
  try {
    return parser.parse(xml);
  } catch {
    throw new Error(`The DOCX package contains unreadable ${label} XML.`);
  }
}

function rootElement(parsed, expectedName, namespace) {
  const key = Object.keys(parsed || {}).find(name => localName(name) === expectedName);
  if (!key || !parsed[key] || typeof parsed[key] !== 'object' || Array.isArray(parsed[key])) {
    throw new Error(`The DOCX package contains an invalid ${expectedName} document.`);
  }

  const prefix = key.includes(':') ? key.split(':')[0] : '';
  const namespaceAttribute = prefix ? `@_xmlns:${prefix}` : '@_xmlns';
  if (parsed[key][namespaceAttribute] !== namespace) {
    throw new Error(`The DOCX package contains a ${expectedName} document with an unsupported namespace.`);
  }
  return parsed[key];
}

function repeatedChildren(root, elementName) {
  const key = Object.keys(root || {}).find(name => localName(name) === elementName);
  if (!key) return [];
  const value = root[key];
  return Array.isArray(value) ? value : [value];
}

function isMediaType(value) {
  return typeof value === 'string' &&
    /^[!#$&^_.+A-Za-z0-9-]+\/[!#$&^_.+A-Za-z0-9-]+$/.test(value);
}

function normalizePackagePartName(value, label, { requireLeadingSlash = false, decodeSegments = true } = {}) {
  if (typeof value !== 'string' || !value) {
    throw new Error(`The DOCX package contains an invalid ${label}.`);
  }

  if (requireLeadingSlash && !value.startsWith('/')) {
    throw new Error(`The DOCX package contains a non-absolute content-type part name.`);
  }

  const rawName = requireLeadingSlash ? value.slice(1) : value;
  if (
    !rawName ||
    rawName.startsWith('/') ||
    rawName.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(rawName) ||
    rawName.endsWith('/')
  ) {
    throw new Error(`The DOCX package contains an unsafe ${label}.`);
  }

  const segments = rawName.split('/');
  const normalized = [];
  for (const rawSegment of segments) {
    if (!rawSegment) {
      throw new Error(`The DOCX package contains an empty segment in ${label}.`);
    }

    let segment;
    try {
      segment = decodeSegments ? decodeURIComponent(rawSegment) : rawSegment;
    } catch {
      throw new Error(`The DOCX package contains invalid URI encoding in ${label}.`);
    }

    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('/') ||
      segment.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(segment)
    ) {
      throw new Error(`The DOCX package contains an unsafe path segment in ${label}.`);
    }
    normalized.push(segment);
  }
  return normalized.join('/');
}

function parseContentTypes(xml) {
  const root = rootElement(
    parseXml(xml, 'content-types'),
    'Types',
    CONTENT_TYPES_NAMESPACE
  );
  const defaults = new Map();
  const overrides = new Map();

  for (const item of repeatedChildren(root, 'Default')) {
    const extension = item && item['@_Extension'];
    const contentType = item && item['@_ContentType'];
    if (
      !item ||
      typeof extension !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(extension) ||
      !isMediaType(contentType)
    ) {
      throw new Error('The DOCX package contains an invalid default content-type declaration.');
    }

    const key = extension.toLowerCase();
    if (defaults.has(key)) {
      throw new Error('The DOCX package contains duplicate default content-type declarations.');
    }
    defaults.set(key, contentType);
  }

  for (const item of repeatedChildren(root, 'Override')) {
    const partName = item && item['@_PartName'];
    const contentType = item && item['@_ContentType'];
    if (!isMediaType(contentType)) {
      throw new Error('The DOCX package contains an invalid content-type override.');
    }

    const normalizedName = normalizePackagePartName(partName, 'content-type override', {
      requireLeadingSlash: true
    });
    if (overrides.has(normalizedName)) {
      throw new Error('The DOCX package contains duplicate content-type overrides.');
    }
    overrides.set(normalizedName, contentType);
  }

  return { defaults, overrides };
}

function contentTypeForPart(name, contentTypes) {
  const override = contentTypes.overrides.get(name);
  if (override) return override;

  const separator = name.lastIndexOf('.');
  if (separator < 0 || separator === name.length - 1) return null;
  return contentTypes.defaults.get(name.slice(separator + 1).toLowerCase()) || null;
}

function isKnownUnreferencedArchiveArtifact(name, contentType) {
  // Google Docs-generated DOCX files can contain unreferenced [trash]/NNNN.dat
  // ZIP residue. It is not an OPC part and must never become a relationship target.
  return !contentType && /^\\[trash\\]\\/\\d{4,}\\.dat$/.test(name);
}

function entrySize(entry, label) {
  const size = entry?._data?.uncompressedSize;
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new Error(`The DOCX package contains invalid size metadata for ${label}.`);
  }
  return size;
}

async function readBoundedText(entry, limit, label) {
  const size = entrySize(entry, label);
  if (size > limit) {
    throw new Error(`The DOCX package ${label} exceeds the safe inspection limit.`);
  }
  const xml = await entry.async('string');
  if (Buffer.byteLength(xml, 'utf8') > limit) {
    throw new Error(`The DOCX package ${label} exceeds the safe inspection limit.`);
  }
  return xml;
}

async function inspectDocxOpcPackage(zip, options = {}) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('A loaded DOCX package is required for OPC inventory.');
  }

  const requestedMaxParts = Number.isSafeInteger(options.maxParts) && options.maxParts > 0
    ? options.maxParts
    : MAX_DOCX_OPC_PARTS;
  const maxParts = Math.min(requestedMaxParts, MAX_DOCX_OPC_PARTS);
  const fileEntries = Object.values(zip.files).filter(entry => entry && entry.dir !== true);

  if (fileEntries.length > maxParts + 1) {
    throw new Error(`The DOCX package exceeds the ${maxParts}-part count limit.`);
  }

  const entries = new Map();
  for (const entry of fileEntries) {
    if (typeof entry.name !== 'string') {
      throw new Error('The DOCX package contains an invalid package part name.');
    }
    const name = normalizePackagePartName(entry.name, 'package part name');
    if (entries.has(name)) {
      throw new Error('The DOCX package contains duplicate normalized package part names.');
    }
    entries.set(name, { entry, name, size: entrySize(entry, name) });
  }

  const contentTypesPart = entries.get(CONTENT_TYPES_PART);
  if (!contentTypesPart) {
    throw new Error('The DOCX package is missing [Content_Types].xml.');
  }
  // Reject hostile relationship targets before interpreting content types or
  // the document body. This keeps the existing security boundary first.
  await assertSafeDocxRelationships(zip);

  const contentTypesXml = await readBoundedText(
    contentTypesPart.entry,
    MAX_DOCX_OPC_CONTENT_TYPES_BYTES,
    '[Content_Types].xml'
  );
  const contentTypes = parseContentTypes(contentTypesXml);

  const rawPackageParts = Array.from(entries.values()).filter(item => item.name !== CONTENT_TYPES_PART);
  if (rawPackageParts.length > maxParts) {
    throw new Error(`The DOCX package exceeds the ${maxParts}-part count limit.`);
  }
  const rawPackagePartNames = new Set(rawPackageParts.map(item => item.name));

  for (const partName of contentTypes.overrides.keys()) {
    if (!rawPackagePartNames.has(partName)) {
      throw new Error('A DOCX content-type override references a missing package part.');
    }
  }

  const packageParts = [];
  const archiveExtras = [];
  for (const part of rawPackageParts) {
    part.contentType = contentTypeForPart(part.name, contentTypes);
    if (!part.contentType && isKnownUnreferencedArchiveArtifact(part.name, part.contentType)) {
      archiveExtras.push({ name: part.name, size: part.size });
      continue;
    }
    if (!part.contentType) {
      throw new Error(`The DOCX package part has no declared content type: ${part.name}.`);
    }
    packageParts.push(part);
  }
  const packagePartNames = new Set(packageParts.map(item => item.name));

  const rootRelationships = entries.get(ROOT_RELATIONSHIPS_PART);
  if (!rootRelationships) {
    throw new Error('The DOCX package is missing its package-level relationships part.');
  }

  const relationshipParts = packageParts.filter(part => isRelationshipPart(part.name));
  let totalRelationshipBytes = 0;
  let relationshipCount = 0;
  const relationships = [];

  for (const relationshipPart of relationshipParts) {
    const sourcePartRaw = sourcePartForRelationshipsPart(relationshipPart.name);
    const sourcePart = sourcePartRaw
      ? normalizePackagePartName(sourcePartRaw, 'relationship source part')
      : '';
    if (sourcePart && !packagePartNames.has(sourcePart)) {
      throw new Error('A DOCX relationship part has no source part.');
    }

    const xml = await readBoundedText(
      relationshipPart.entry,
      MAX_DOCX_OPC_RELATIONSHIP_PART_BYTES,
      'relationship XML'
    );
    totalRelationshipBytes += Buffer.byteLength(xml, 'utf8');
    if (totalRelationshipBytes > MAX_DOCX_OPC_TOTAL_RELATIONSHIP_BYTES) {
      throw new Error('The DOCX package relationship XML exceeds the total inspection limit.');
    }

    const records = relationshipAttributes(xml, relationshipPart.name);
    const identifiers = new Set();
    for (const record of records) {
      if (identifiers.has(record.id)) {
        throw new Error('The DOCX package contains a duplicate relationship identifier.');
      }
      identifiers.add(record.id);
      relationshipCount++;
      if (relationshipCount > MAX_DOCX_OPC_RELATIONSHIPS) {
        throw new Error('The DOCX package exceeds the relationship count limit.');
      }

      let targetPart = null;
      if (record.mode === 'Internal') {
        targetPart = normalizePackagePartName(
          resolveInternalRelationshipTarget(sourcePart, record.target),
          'internal relationship target',
          { decodeSegments: false }
        );
        if (!packagePartNames.has(targetPart)) {
          throw new Error('A DOCX internal relationship target does not exist in the package.');
        }
      }

      relationships.push({
        sourcePart,
        id: record.id,
        type: record.type,
        target: record.target,
        targetMode: record.mode,
        targetPart
      });
    }
  }

  const officeDocumentRelationships = relationships.filter(item =>
    item.sourcePart === '' &&
    item.type.endsWith(OFFICE_DOCUMENT_RELATIONSHIP_SUFFIX) &&
    item.targetMode === 'Internal'
  );
  if (officeDocumentRelationships.length !== 1) {
    throw new Error('The DOCX package must contain exactly one root office-document relationship.');
  }

  const mainDocumentPart = officeDocumentRelationships[0].targetPart;
  const mainDocument = entries.get(mainDocumentPart);
  if (!mainDocument || !/wordprocessingml\.(?:document|template)\.main\+xml$/i.test(mainDocument.contentType)) {
    throw new Error('The DOCX package root relationship does not identify a WordprocessingML main document part.');
  }

  const parts = packageParts
    .map(part => ({
      name: part.name,
      size: part.size,
      contentType: part.contentType,
      isRelationshipPart: isRelationshipPart(part.name),
      isMainDocumentPart: part.name === mainDocumentPart,
      isOpaqueCandidate: part.name !== mainDocumentPart
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  relationships.sort((a, b) =>
    a.sourcePart.localeCompare(b.sourcePart) || a.id.localeCompare(b.id)
  );

  return {
    schemaVersion: 1,
    mainDocumentPart,
    partCount: parts.length,
    relationshipCount: relationships.length,
    parts,
    archiveExtras: archiveExtras.sort((a, b) => a.name.localeCompare(b.name)),
    relationships,
    contentTypes: {
      defaults: Array.from(contentTypes.defaults, ([extension, contentType]) => ({ extension, contentType }))
        .sort((a, b) => a.extension.localeCompare(b.extension)),
      overrides: Array.from(contentTypes.overrides, ([partName, contentType]) => ({ partName, contentType }))
        .sort((a, b) => a.partName.localeCompare(b.partName))
    }
  };
}

module.exports = {
  CONTENT_TYPES_NAMESPACE,
  MAX_DOCX_OPC_PARTS,
  MAX_DOCX_OPC_CONTENT_TYPES_BYTES,
  MAX_DOCX_OPC_RELATIONSHIP_PART_BYTES,
  MAX_DOCX_OPC_TOTAL_RELATIONSHIP_BYTES,
  MAX_DOCX_OPC_RELATIONSHIPS,
  inspectDocxOpcPackage
};
