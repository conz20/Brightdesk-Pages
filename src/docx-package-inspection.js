'use strict';

const MAX_INSPECTED_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_INSPECTED_RELATIONSHIP_XML_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_RELATIONSHIP_XML_BYTES = 8 * 1024 * 1024;

const WARNING_MESSAGES = Object.freeze({
  tables: 'This document contains Word tables. Pages can display basic table content, but the current DOCX export does not preserve table structure, cell formatting or table layout reliably.',
  numbering: 'This document contains Word list-numbering definitions. Multilevel numbering, restart rules and list formatting may change when the document is exported from Pages.',
  'links-bookmarks': 'This document contains hyperlinks or bookmarks. The current Pages DOCX export does not preserve their targets and document navigation reliably.',
  'page-layout': 'This document contains landscape, multi-column or section-specific page layout. The current Pages conversion may change page size, orientation or section flow.',
  'embedded-fonts': 'This document contains embedded fonts. Pages does not currently preserve the original embedded font data during DOCX conversion.',
  'tracked-changes': 'This document contains tracked insertions or deletions. The current Pages DOCX conversion does not retain revision history when exporting. Keep the original DOCX if you need to preserve its review history.',
  comments: 'This document contains Word comments. Comments and their anchors are not currently preserved by Pages DOCX conversion.',
  footnotes: 'This document contains footnotes. Their placement and numbering are not currently preserved by Pages DOCX conversion.',
  endnotes: 'This document contains endnotes. Their placement and numbering are not currently preserved by Pages DOCX conversion.',
  'headers-footers': 'This document contains headers or footers. The current Pages DOCX conversion does not preserve their page-level layout.',
  fields: 'This document contains Word fields, such as page numbers or cross-references. Their field behaviour is not currently preserved by Pages DOCX conversion.',
  pictures: 'This document contains pictures or drawing objects. The current Pages editor may not retain their image data, positioning or text wrapping when exporting.',
  charts: 'This document contains embedded charts. Their editable chart data is not currently preserved by Pages DOCX conversion.',
  diagrams: 'This document contains diagram parts, such as SmartArt. Their structure is not currently preserved by Pages DOCX conversion.',
  'embedded-objects': 'This document contains embedded objects. Pages does not currently edit or preserve these objects through DOCX conversion.',
  'external-relationships': 'This document contains links to external resources. Pages will not fetch linked resources; linked images or objects may be unavailable.',
  macros: 'This document contains macro code. Pages will not execute macros, and the current DOCX conversion does not preserve macro-enabled content.',
  activex: 'This document contains ActiveX controls. Pages will not execute these controls, and the current DOCX conversion does not preserve them.',
  'digital-signatures': 'This document contains digital signature parts. Editing or exporting it through Pages will not preserve the original package signature.',
  'content-controls': 'This document contains structured Word content controls. Their form behaviour is not currently preserved by Pages DOCX conversion.',
  'custom-xml': 'This document contains custom XML data. The current Pages DOCX conversion does not preserve custom XML data bindings.',
  'complex-sections': 'This document contains multiple or advanced section-layout settings. Section-specific page layout may change during Pages DOCX conversion.',
  'document-xml-not-inspected': 'The main DOCX document XML is too large for the additional feature scan. The import is still subject to the package size limits, but this feature report may be incomplete.',
  'relationships-not-fully-inspected': 'Some DOCX relationship files are too large for the additional feature scan. External linked content may not be fully identified.'
});

function addWarning(warnings, code) {
  if (!warnings.some(item => item.code === code)) {
    warnings.push({ code, message: WARNING_MESSAGES[code] });
  }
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

  if (nameSet.has('word/comments.xml')) addWarning(warnings, 'comments');
  if (names.some(name => /^word\/(?:header|footer)\d*\.xml$/i.test(name))) addWarning(warnings, 'headers-footers');
  if (names.some(name => /^word\/footnotes\.xml$/i.test(name))) addWarning(warnings, 'footnotes');
  if (names.some(name => /^word\/endnotes\.xml$/i.test(name))) addWarning(warnings, 'endnotes');
  if (names.some(name => /^word\/media\//i.test(name))) addWarning(warnings, 'pictures');
  if (nameSet.has('word/numbering.xml')) addWarning(warnings, 'numbering');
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
  for (const name of names.filter(item => /(?:^|\/)_rels\/[^/]*\.rels$/i.test(item))) {
    const entry = zip.file(name);
    const size = partSize(entry);
    if (size !== null && (size > MAX_INSPECTED_RELATIONSHIP_XML_BYTES || relationshipBytes + size > MAX_TOTAL_RELATIONSHIP_XML_BYTES)) {
      relationshipScanIncomplete = true;
      continue;
    }
    const part = await readXmlPart(zip, name, MAX_INSPECTED_RELATIONSHIP_XML_BYTES);
    if (part.tooLarge) {
      relationshipScanIncomplete = true;
      continue;
    }
    relationshipBytes += Buffer.byteLength(part.content, 'utf8');
    if (/\bTargetMode\s*=\s*["']External["']/i.test(part.content)) {
      addWarning(warnings, 'external-relationships');
    }
    if (relationshipBytes > MAX_TOTAL_RELATIONSHIP_XML_BYTES) {
      relationshipScanIncomplete = true;
      break;
    }
  }
  if (relationshipScanIncomplete) addWarning(warnings, 'relationships-not-fully-inspected');

  return {
    schemaVersion: 1,
    partCount: names.length,
    warnings
  };
}

module.exports = {
  MAX_INSPECTED_DOCUMENT_XML_BYTES,
  MAX_INSPECTED_RELATIONSHIP_XML_BYTES,
  MAX_TOTAL_RELATIONSHIP_XML_BYTES,
  inspectDocxPackage
};
