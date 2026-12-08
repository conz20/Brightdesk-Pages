'use strict';

const MAX_INSPECTED_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_INSPECTED_STYLES_XML_BYTES = 4 * 1024 * 1024;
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
  'custom-styles': 'This document contains custom Word style definitions. Style names, inheritance and linked style behaviour may change during Pages DOCX conversion.',
  'styles-not-inspected': 'The Word styles part is too large or could not be sized safely for inspection. Custom style definitions may not be identified, so the DOCX loss report is incomplete.',
  themes: 'This document uses Word theme fonts, colours or effects. Theme-driven formatting may change during Pages DOCX conversion.',
  'themes-not-inspected': 'This document has a theme part but its theme references could not be fully checked. The DOCX loss report may be incomplete.',
  'complex-sections': 'This document contains multiple or advanced section-layout settings. Section-specific page layout may change during Pages DOCX conversion.',
  'document-xml-not-inspected': 'The main DOCX document XML is too large for the additional feature scan. The import is still subject to the package size limits, but this feature report may be incomplete.',
  'relationships-not-fully-inspected': 'Some DOCX relationship files are too large for the additional feature scan. External linked content may not be fully identified.'
});

function hasThemeFormattingReference(xml) {
  if (typeof xml !== 'string' || !xml) return false;
  const source = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const wordThemeAttributes = /(?:^|\s)(?:[A-Za-z_][\w.-]*:)?(?:asciiTheme|hAnsiTheme|eastAsiaTheme|csTheme|themeColor|themeTint|themeShade)\s*=/i;
  const drawingThemeElements = /<(?:[A-Za-z_][\w.-]*:)?(?:schemeClr|schemeFill|schemeLine|schemeFont|fontRef)\b/i;
  return wordThemeAttributes.test(source) || drawingThemeElements.test(source);
}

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
  'custom-styles': { category: 'styles', operations: ['edit', 'export'] },
  'styles-not-inspected': { category: 'inspection-coverage', operations: ['inspect', 'edit', 'export'] },
  themes: { category: 'themes', operations: ['preview', 'edit', 'export'] },
  'themes-not-inspected': { category: 'inspection-coverage', operations: ['inspect', 'edit', 'export'] },
  'complex-sections': { category: 'sections', operations: ['edit', 'export'] },
  'document-xml-not-inspected': { category: 'inspection-coverage', operations: ['inspect', 'edit', 'export'] },
  'relationships-not-fully-inspected': { category: 'relationship-inspection', operations: ['inspect', 'edit', 'export'] }
});

function sanitisePartName(value) {
  if (typeof value !== 'string' || !value) return null;
  return value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 256);
}

function affectedPartForFinding(code, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart, stylesPartName, themePartName) {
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
    case 'custom-styles': return stylesPartName || names.find(name => name.toLowerCase().endsWith('/styles.xml')) || mainDocumentPart;
    case 'styles-not-inspected': return stylesPartName || names.find(name => name.toLowerCase().endsWith('/styles.xml')) || null;
    case 'themes': return themePartName || names.find(name => name.toLowerCase().includes('/theme/') && name.toLowerCase().endsWith('.xml')) || null;
    case 'themes-not-inspected': return themePartName || names.find(name => name.toLowerCase().includes('/theme/') && name.toLowerCase().endsWith('.xml')) || null;
    case 'pictures': return first(/^word\/media\//i) || mainDocumentPart;
    case 'external-relationships': return externalRelationshipParts[0] || null;
    case 'relationships-not-fully-inspected': return incompleteRelationshipPart || null;
    default: return mainDocumentPart || null;
  }
}

function buildStructuredLossReport(warnings, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart, stylesPartName, themePartName) {
  const findings = warnings.map(item => {
    const metadata = FINDING_METADATA[item.code] || {
      category: 'unsupported-feature',
      operations: ['edit', 'export']
    };
    return {
      code: item.code,
      severity: 'warning',
      affectedPart: sanitisePartName(affectedPartForFinding(
        item.code, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart, stylesPartName, themePartName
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

async function inspectDocxPackage(zip, options = {}) {
  const names = namesInPackage(zip);
  const nameSet = new Set(names);
  const warnings = [];
  const mainDocumentPart = typeof options.mainDocumentPart === 'string' && options.mainDocumentPart
    ? options.mainDocumentPart
    : 'word/document.xml';
  const documentPart = await readXmlPart(zip, mainDocumentPart, MAX_INSPECTED_DOCUMENT_XML_BYTES);
  let stylesXmlForThemeScan = '';

  const requestedStylesPart = typeof options.stylesPart === 'string' && nameSet.has(options.stylesPart)
    ? options.stylesPart
    : null;
  const stylesPartName = requestedStylesPart || names.find(name => name.toLowerCase() === 'styles.xml' || name.toLowerCase().endsWith('/styles.xml'));
  if (stylesPartName) {
    const stylesPart = await readXmlPart(zip, stylesPartName, MAX_INSPECTED_STYLES_XML_BYTES);
    if (stylesPart.tooLarge || !stylesPart.exists) {
      addWarning(warnings, 'styles-not-inspected');
    } else {
      // This is a bounded feature scan, not a full XML styles parser. Strip
      // comments and CDATA first so tag-shaped text is not treated as markup.
      const stylesXml = stylesPart.content
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
      stylesXmlForThemeScan = stylesXml;
      if (/<(?:[A-Za-z_][\w.-]*:)?style\b(?=[^>]*\bcustomStyle\s*=\s*["'](?:1|true|on)["'])[^>]*>/i.test(stylesXml)) {
        addWarning(warnings, 'custom-styles');
      }
    }
  }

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

  const requestedThemeParts = Array.isArray(options.themeParts)
    ? options.themeParts.filter(name => typeof name === 'string' && nameSet.has(name))
    : [];
  const themePartName = requestedThemeParts[0] ||
    names.find(name => name.toLowerCase().includes('/theme/') && name.toLowerCase().endsWith('.xml')) ||
    null;
  if (themePartName) {
    const themeReferenceFound = (!documentPart.tooLarge && hasThemeFormattingReference(documentPart.content)) ||
      (stylesXmlForThemeScan && hasThemeFormattingReference(stylesXmlForThemeScan));
    if (themeReferenceFound) addWarning(warnings, 'themes');
    else if (documentPart.tooLarge || (stylesPartName && !stylesXmlForThemeScan)) addWarning(warnings, 'themes-not-inspected');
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
      warnings, names, mainDocumentPart, externalRelationshipParts, incompleteRelationshipPart, stylesPartName, themePartName
    )
  };
}

module.exports = {
  MAX_INSPECTED_DOCUMENT_XML_BYTES,
  MAX_INSPECTED_STYLES_XML_BYTES,
  MAX_INSPECTED_RELATIONSHIP_XML_BYTES,
  MAX_TOTAL_RELATIONSHIP_XML_BYTES,
  inspectDocxPackage
};
