'use strict';

const MAX_INSPECTED_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_INSPECTED_RELATIONSHIP_XML_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_RELATIONSHIP_XML_BYTES = 8 * 1024 * 1024;

const WARNING_MESSAGES = Object.freeze({
  tables: 'Tables keep their rows, columns and words. Cell colours, borders and widths may change.',
  numbering: 'Numbered and bulleted lists are kept. Special numbering styles may change.',
  'links-bookmarks': 'Web links are kept. Bookmarks are not.',
  'page-layout': 'Page size, direction and columns may change.',
  'embedded-fonts': 'Fonts stored inside the file are not used. Pages uses its own copy of a font when it has one.',
  'tracked-changes': 'Tracked changes are shown as finished text.',
  comments: 'Comments are not shown.',
  footnotes: 'Footnotes keep their words, but not formatting inside them.',
  endnotes: 'Endnotes become an ordinary list at the end.',
  'headers-footers': 'Headers or footers keep their words, but not pictures or formatting.',
  fields: 'Automatic fields, such as dates and cross-references, become ordinary text.',
  pictures: 'Pictures may change size or place. Shapes and drawings are not shown.',
  charts: 'Charts are not shown.',
  diagrams: 'Diagrams, such as SmartArt, are not shown.',
  'embedded-objects': 'Objects from other programs are not shown.',
  'external-relationships': 'The file links to things on the internet or another computer. Pages does not fetch them.',
  macros: 'Macros never run in Pages and are not kept.',
  activex: 'ActiveX controls never run in Pages and are not kept.',
  'digital-signatures': 'A digital signature does not carry over to a changed copy.',
  'content-controls': 'Form controls become ordinary text.',
  'custom-xml': 'Hidden data added by other programs is not kept.',
  'complex-sections': 'Sections with their own page layout are joined into one.',
  'document-xml-not-inspected': 'This file is too large to check fully, so this list may be incomplete.',
  'relationships-not-fully-inspected': 'Not every link in this file could be checked.'
});

function addWarning(warnings, code) {
  if (!warnings.some(item => item.code === code)) {
    warnings.push({ code, message: WARNING_MESSAGES[code] });
  }
}

const FINDING_METADATA = Object.freeze({
  tables: { category: 'tables', operations: ['edit', 'export'] },
  numbering: { category: 'list-numbering', operations: ['edit', 'export'] },
  'links-bookmarks': { category: 'hyperlinks-and-bookmarks', operations: ['edit', 'export'] },
  'page-layout': { category: 'page-layout', operations: ['edit', 'export'] },
  'embedded-fonts': { category: 'fonts', operations: ['edit', 'export'] },
  'tracked-changes': { category: 'review-markup', operations: ['edit', 'export'] },
  comments: { category: 'comments', operations: ['edit', 'export'] },
  footnotes: { category: 'notes', operations: ['edit', 'export'] },
  endnotes: { category: 'notes', operations: ['edit', 'export'] },
  'headers-footers': { category: 'headers-and-footers', operations: ['edit', 'export'] },
  fields: { category: 'fields', operations: ['edit', 'export'] },
  pictures: { category: 'images-and-drawings', operations: ['edit', 'export'] },
  charts: { category: 'charts', operations: ['edit', 'export'] },
  diagrams: { category: 'diagrams', operations: ['edit', 'export'] },
  'embedded-objects': { category: 'embedded-objects', operations: ['edit', 'export'] },
  'external-relationships': { category: 'external-links', operations: ['preview', 'edit', 'export'] },
  macros: { category: 'macros', operations: ['edit', 'export'] },
  activex: { category: 'activex-controls', operations: ['edit', 'export'] },
  'digital-signatures': { category: 'digital-signatures', operations: ['edit', 'export'] },
  'content-controls': { category: 'content-controls', operations: ['edit', 'export'] },
  'custom-xml': { category: 'custom-xml', operations: ['edit', 'export'] },
  'complex-sections': { category: 'sections', operations: ['edit', 'export'] },
  'document-xml-not-inspected': { category: 'inspection-coverage', operations: ['inspect', 'edit', 'export'] },
  'relationships-not-fully-inspected': { category: 'relationship-inspection', operations: ['inspect', 'edit', 'export'] }
});

function sanitisePartName(value) {
  if (typeof value !== 'string' || !value) return null;
  return value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 256);
}

function affectedPartForFinding(code, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart) {
  const first = pattern => names.find(name => pattern.test(name)) || null;
  switch (code) {
    case 'comments': return first(/^word\/comments\.xml$/i) || mainDocumentPart;
    case 'footnotes': return first(/^word\/footnotes\.xml$/i) || mainDocumentPart;
    case 'endnotes': return first(/^word\/endnotes\.xml$/i) || mainDocumentPart;
    case 'headers-footers': return first(/^word\/(?:header|footer)\d*\.xml$/i) || mainDocumentPart;
    case 'numbering': return first(/^word\/numbering\.xml$/i) || mainDocumentPart;
    case 'embedded-fonts': return first(/^word\/fonts\//i) || mainDocumentPart;
    case 'charts': return first(/^word\/charts\//i) || mainDocumentPart;
    case 'diagrams': return first(/^word\/diagrams\//i) || mainDocumentPart;
    case 'embedded-objects': return first(/^word\/embeddings\//i) || mainDocumentPart;
    case 'macros': return first(/^word\/vbaProject\.bin$/i) || mainDocumentPart;
    case 'activex': return first(/^word\/activeX\//i) || mainDocumentPart;
    case 'digital-signatures': return first(/^_xmlsignatures\//i);
    case 'custom-xml': return first(/^customXml\//i);
    case 'pictures': return first(/^word\/media\//i) || mainDocumentPart;
    case 'external-relationships': return externalRelationshipParts[0] || null;
    case 'relationships-not-fully-inspected': return incompleteRelationshipPart || null;
    default: return mainDocumentPart || null;
  }
}

function buildStructuredLossReport(warnings, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart) {
  const findings = warnings.map(item => {
    const metadata = FINDING_METADATA[item.code] || {
      category: 'unsupported-feature',
      operations: ['edit', 'export']
    };
    return {
      code: item.code,
      severity: 'warning',
      affectedPart: sanitisePartName(affectedPartForFinding(
        item.code, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart
      )),
      category: metadata.category,
      preservationStatus: 'not-guaranteed-by-conversion',
      affectedOperations: [...metadata.operations],
      message: item.message,
      safeNextAction: 'Keep the original DOCX unchanged as the authoritative copy until Pages confirms this feature is preserved.'
    };
  });
  return { schemaVersion: 1, findings };
}

function namesInPackage(zip) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('A loaded DOCX package is required for inspection.');
  }
  return Object.values(zip.files)
    .filter(entry => entry && entry.dir !== true && typeof entry.name === 'string')
    .map(entry => entry.name);
}

function partSize(entry) {
  const size = entry?._data?.uncompressedSize;
  return Number.isSafeInteger(size) && size >= 0 ? size : null;
}

async function readXmlPart(zip, name, limit) {
  const entry = typeof zip.file === 'function' ? zip.file(name) : null;
  if (!entry) return { exists: false, content: '' };
  const size = partSize(entry);
  if (size === null || size > limit) return { exists: true, tooLarge: true, content: '' };
  const content = await entry.async('string');
  if (Buffer.byteLength(content, 'utf8') > limit) return { exists: true, tooLarge: true, content: '' };
  return { exists: true, tooLarge: false, content };
}

// Word and other programs write these parts even when a document has no notes, comments or lists of its own.
async function partHolds(zip, name, element) {
  const part = await readXmlPart(zip, name, MAX_INSPECTED_DOCUMENT_XML_BYTES);
  if (part.tooLarge) return true;
  return [...part.content.matchAll(new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${element}\\b[^>]*>`, 'g'))]
    .some(([tag]) => !/\btype=["'](?:separator|continuation)/i.test(tag));
}

async function inspectDocxPackage(zip, options = {}) {
  const names = namesInPackage(zip);
  const nameSet = new Set(names);
  const warnings = [];
  const mainDocumentPart = typeof options.mainDocumentPart === 'string' && options.mainDocumentPart
    ? options.mainDocumentPart
    : 'word/document.xml';
  const documentPart = await readXmlPart(zip, mainDocumentPart, MAX_INSPECTED_DOCUMENT_XML_BYTES);

  if (documentPart.tooLarge) {
    addWarning(warnings, 'document-xml-not-inspected');
  } else {
    const xml = documentPart.content;
    if (/<(?:[A-Za-z_][\w.-]*:)?(?:ins|del|moveFrom|moveTo)\b/i.test(xml)) {
      addWarning(warnings, 'tracked-changes');
    }
    if (/<(?:[A-Za-z_][\w.-]*:)?commentRange(?:Start|End)\b/i.test(xml)) {
      addWarning(warnings, 'comments');
    }
    if (/<(?:[A-Za-z_][\w.-]*:)?(?:fldSimple|instrText)\b/i.test(xml)) {
      addWarning(warnings, 'fields');
    }
    if (/<(?:[A-Za-z_][\w.-]*:)?sdt\b/i.test(xml)) {
      addWarning(warnings, 'content-controls');
    }
    if (/<(?:[A-Za-z_][\w.-]*:)?(?:drawing|pict)\b/i.test(xml)) {
      addWarning(warnings, 'pictures');
    }
    if (/<(?:[A-Za-z_][\w.-]*:)?tbl\b/i.test(xml)) addWarning(warnings, 'tables');
    if (/<(?:[A-Za-z_][\w.-]*:)?(?:hyperlink|bookmarkStart|bookmarkEnd)\b/i.test(xml)) addWarning(warnings, 'links-bookmarks');
    const sectionCount = (xml.match(/<(?:[A-Za-z_][\w.-]*:)?sectPr\b/gi) || []).length;
    const hasMultipleColumns = /<(?:[A-Za-z_][\w.-]*:)?cols\b[^>]*\bnum=["'](?:[2-9]|[1-9]\d+)["']/i.test(xml);
    const hasLandscapeSection = /<(?:[A-Za-z_][\w.-]*:)?pgSz\b[^>]*\borient=["']landscape["']/i.test(xml);
    if (sectionCount > 1 || hasMultipleColumns) addWarning(warnings, 'complex-sections');
    if (sectionCount > 1 || hasMultipleColumns || hasLandscapeSection) addWarning(warnings, 'page-layout');
  }

  if (await partHolds(zip, 'word/comments.xml', 'comment')) addWarning(warnings, 'comments');
  if (names.some(name => /^word\/(?:header|footer)\d*\.xml$/i.test(name))) addWarning(warnings, 'headers-footers');
  if (await partHolds(zip, 'word/footnotes.xml', 'footnote')) addWarning(warnings, 'footnotes');
  if (await partHolds(zip, 'word/endnotes.xml', 'endnote')) addWarning(warnings, 'endnotes');
  if (names.some(name => /^word\/media\//i.test(name))) addWarning(warnings, 'pictures');
  if (nameSet.has('word/numbering.xml') && (documentPart.tooLarge || /<(?:[A-Za-z_][\w.-]*:)?numPr\b/i.test(documentPart.content))) addWarning(warnings, 'numbering');
  if (names.some(name => /^word\/fonts\//i.test(name))) addWarning(warnings, 'embedded-fonts');
  if (names.some(name => /^word\/charts\//i.test(name))) addWarning(warnings, 'charts');
  if (names.some(name => /^word\/diagrams\//i.test(name))) addWarning(warnings, 'diagrams');
  if (names.some(name => /^word\/embeddings\//i.test(name))) addWarning(warnings, 'embedded-objects');
  if (names.some(name => /^word\/vbaProject\.bin$/i.test(name))) addWarning(warnings, 'macros');
  if (names.some(name => /^word\/activeX\//i.test(name))) addWarning(warnings, 'activex');
  if (names.some(name => /^_xmlsignatures\//i.test(name))) addWarning(warnings, 'digital-signatures');
  if (names.some(name => /^customXml\//i.test(name))) addWarning(warnings, 'custom-xml');

  let relationshipBytes = 0;
  let relationshipScanIncomplete = false;
  let incompleteRelationshipPart = null;
  const externalRelationshipParts = [];
  for (const name of names.filter(item => /(?:^|\/)_rels\/[^/]*\.rels$/i.test(item))) {
    const entry = zip.file(name);
    const size = partSize(entry);
    if (size !== null && (size > MAX_INSPECTED_RELATIONSHIP_XML_BYTES || relationshipBytes + size > MAX_TOTAL_RELATIONSHIP_XML_BYTES)) {
      relationshipScanIncomplete = true;
      incompleteRelationshipPart ||= name;
      continue;
    }
    const part = await readXmlPart(zip, name, MAX_INSPECTED_RELATIONSHIP_XML_BYTES);
    if (part.tooLarge) {
      relationshipScanIncomplete = true;
      incompleteRelationshipPart ||= name;
      continue;
    }
    relationshipBytes += Buffer.byteLength(part.content, 'utf8');
    if (/\bTargetMode\s*=\s*["']External["']/i.test(part.content)) {
      addWarning(warnings, 'external-relationships');
      externalRelationshipParts.push(name);
    }
    if (relationshipBytes > MAX_TOTAL_RELATIONSHIP_XML_BYTES) {
      relationshipScanIncomplete = true;
      incompleteRelationshipPart ||= name;
      break;
    }
  }
  if (relationshipScanIncomplete) addWarning(warnings, 'relationships-not-fully-inspected');

  return {
    schemaVersion: 1,
    partCount: names.length,
    warnings,
    lossReport: buildStructuredLossReport(
      warnings, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart
    )
  };
}

module.exports = {
  MAX_INSPECTED_DOCUMENT_XML_BYTES,
  MAX_INSPECTED_RELATIONSHIP_XML_BYTES,
  MAX_TOTAL_RELATIONSHIP_XML_BYTES,
  WARNING_MESSAGES,
  inspectDocxPackage
};
