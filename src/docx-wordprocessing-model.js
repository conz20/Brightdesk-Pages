'use strict';

const { XMLParser, XMLValidator } = require('fast-xml-parser');
const { inspectDocxOpcPackage } = require('./docx-opc-inventory');

const WORDPROCESSING_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const STRICT_WORDPROCESSING_NAMESPACE = 'http://purl.oclc.org/ooxml/wordprocessingml/main';
const OFFICE_RELATIONSHIP_NAMESPACE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const STRICT_OFFICE_RELATIONSHIP_NAMESPACE = 'http://purl.oclc.org/ooxml/officeDocument/relationships';
const WORDPROCESSING_NAMESPACES = Object.freeze([WORDPROCESSING_NAMESPACE, STRICT_WORDPROCESSING_NAMESPACE]);
const MAX_WORDPROCESSING_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_WORDPROCESSING_STYLES_XML_BYTES = 4 * 1024 * 1024;
const MAX_WORDPROCESSING_NUMBERING_XML_BYTES = 4 * 1024 * 1024;
const MAX_WORDPROCESSING_XML_DEPTH = 64;
const MAX_NESTED_TABLE_DEPTH = 12;
const MAX_DOCUMENT_BLOCKS = 100_000;
const MAX_DOCUMENT_RUNS = 250_000;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  removeNSPrefix: false,
  processEntities: true,
  allowBooleanAttributes: false
});

function localName(name) {
  return String(name).split(':').pop();
}

function findChildEntries(node, name) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
  return Object.entries(node).filter(([key]) =>
    !key.startsWith('@_') && key !== '#text' && localName(key) === name
  );
}

function children(node, name) {
  return findChildEntries(node, name).flatMap(([, value]) =>
    Array.isArray(value) ? value : [value]
  );
}

function firstChild(node, name) {
  return children(node, name)[0] ?? null;
}

function attribute(node, name) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return undefined;
  const entry = Object.entries(node).find(([key]) =>
    key.startsWith('@_') && localName(key.slice(2)) === name
  );
  return entry ? entry[1] : undefined;
}

function textValue(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  if (typeof node['#text'] === 'string') return node['#text'];
  return '';
}

function xmlFlag(node) {
  if (node === null || node === undefined) return false;
  const value = attribute(node, 'val');
  return value === undefined || !['0', 'false', 'off', 'no'].includes(String(value).toLowerCase());
}

function numericAttribute(node, name) {
  const value = attribute(node, name);
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function assertXmlDepth(xml, label) {
  let depth = 0;
  let offset = 0;
  while (offset < xml.length) {
    const start = xml.indexOf('<', offset);
    if (start < 0) break;

    if (xml.startsWith('<!--', start)) {
      const end = xml.indexOf('-->', start + 4);
      if (end < 0) throw new Error(`The Word document contains an unterminated comment in ${label} XML.`);
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', start)) {
      const end = xml.indexOf(']]>', start + 9);
      if (end < 0) throw new Error(`The Word document contains an unterminated CDATA section in ${label} XML.`);
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<?', start)) {
      const end = xml.indexOf('?>', start + 2);
      if (end < 0) throw new Error(`The Word document contains an unterminated processing instruction in ${label} XML.`);
      offset = end + 2;
      continue;
    }

    let end = start + 1;
    let quote = null;
    while (end < xml.length) {
      const character = xml[end];
      if (quote) {
        if (character === quote) quote = null;
      } else if (character === '"' || character === "'") {
        quote = character;
      } else if (character === '>') {
        break;
      }
      end++;
    }
    if (end >= xml.length) throw new Error(`The Word document contains an unterminated tag in ${label} XML.`);

    const inside = xml.slice(start + 1, end).trim();
    if (inside.startsWith('/')) {
      depth--;
      if (depth < 0) throw new Error(`The Word document has invalid XML nesting in ${label}.`);
    } else if (!inside.startsWith('!') && !inside.endsWith('/')) {
      depth++;
      if (depth > MAX_WORDPROCESSING_XML_DEPTH) {
        throw new Error(`The Word document ${label} XML exceeds the safe nesting limit.`);
      }
    }
    offset = end + 1;
  }
  if (depth !== 0) throw new Error(`The Word document has incomplete XML nesting in ${label}.`);
}

function parseXml(xml, label) {
  if (typeof xml !== 'string' || /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw Object.assign(new Error(`The Word document ${label} must not contain a DOCTYPE or DTD entity declaration.`), { code: 'DOCX_UNSAFE_XML' });
  }
  assertXmlDepth(xml, label);
  if (XMLValidator.validate(xml) !== true) {
    throw new Error(`The Word document contains malformed ${label} XML.`);
  }
  try {
    return parser.parse(xml);
  } catch {
    throw new Error(`The Word document contains unreadable ${label} XML.`);
  }
}

function rootNamespace(parsed, elementName, label) {
  const entry = Object.entries(parsed || {}).find(([key]) => localName(key) === elementName);
  if (!entry || !entry[1] || typeof entry[1] !== 'object' || Array.isArray(entry[1])) {
    throw new Error(`The Word document is missing its ${label} root element.`);
  }
  const [key, root] = entry;
  const prefix = key.includes(':') ? key.split(':')[0] : '';
  const namespaceAttribute = prefix ? `@_xmlns:${prefix}` : '@_xmlns';
  return root[namespaceAttribute];
}

function assertRootNamespace(parsed, elementName, expectedNamespace, label) {
  const expected = Array.isArray(expectedNamespace) ? expectedNamespace : [expectedNamespace];
  if (!expected.includes(rootNamespace(parsed, elementName, label))) {
    throw new Error(`The Word document ${label} uses an unsupported XML namespace.`);
  }
  return Object.entries(parsed || {}).find(([key]) => localName(key) === elementName)[1];
}

function readBoundedXml(zip, partName, maxBytes, label) {
  const entry = zip?.file?.(partName);
  if (!entry) return Promise.resolve(null);
  const size = entry._data?.uncompressedSize;
  if (!Number.isSafeInteger(size) || size < 0 || size > maxBytes) {
    throw new Error(`The Word document ${label} XML exceeds the safe inspection limit.`);
  }
  return entry.async('string').then(xml => {
    if (Buffer.byteLength(xml, 'utf8') > maxBytes) {
      throw new Error(`The Word document ${label} XML exceeds the safe inspection limit.`);
    }
    return xml;
  });
}

function parseRunProperties(rPr) {
  if (!rPr) return {};
  const output = {};
  const flags = [
    ['b', 'bold'], ['i', 'italic'], ['strike', 'strikethrough'],
    ['dstrike', 'doubleStrikethrough'], ['caps', 'allCaps'],
    ['smallCaps', 'smallCaps'], ['rtl', 'rightToLeft'],
    ['vanish', 'hidden'], ['webHidden', 'webHidden']
  ];
  for (const [source, target] of flags) {
    const node = firstChild(rPr, source);
    if (node !== null) output[target] = xmlFlag(node);
  }

  const underline = firstChild(rPr, 'u');
  if (underline) output.underline = attribute(underline, 'val') || 'single';

  const color = firstChild(rPr, 'color');
  if (color) {
    output.color = attribute(color, 'val') || null;
    output.themeColor = attribute(color, 'themeColor') || null;
  }

  const highlight = firstChild(rPr, 'highlight');
  if (highlight) output.highlight = attribute(highlight, 'val') || null;

  const fonts = firstChild(rPr, 'rFonts');
  if (fonts) {
    output.fonts = {};
    for (const name of ['ascii', 'hAnsi', 'eastAsia', 'cs', 'asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme', 'hint']) {
      const value = attribute(fonts, name);
      if (value !== undefined) output.fonts[name] = value;
    }
  }

  // The languages pick which of the theme's fonts for Japanese, Arabic and other scripts are used.
  const language = firstChild(rPr, 'lang');
  if (language) {
    output.language = {};
    for (const name of ['eastAsia', 'bidi']) {
      const value = attribute(language, name);
      if (value) output.language[name] = value;
    }
  }

  const size = firstChild(rPr, 'sz');
  if (size) output.fontSizeHalfPoints = numericAttribute(size, 'val');
  const complexSize = firstChild(rPr, 'szCs');
  if (complexSize) output.complexScriptFontSizeHalfPoints = numericAttribute(complexSize, 'val');

  const vertical = firstChild(rPr, 'vertAlign');
  if (vertical) output.verticalAlignment = attribute(vertical, 'val') || null;

  const spacing = firstChild(rPr, 'spacing');
  if (spacing) output.characterSpacingTwips = numericAttribute(spacing, 'val');

  const position = firstChild(rPr, 'position');
  if (position) output.positionHalfPoints = numericAttribute(position, 'val');

  return output;
}

function parseIndentation(ind) {
  if (!ind) return null;
  const output = {};
  for (const key of ['left', 'right', 'start', 'end', 'firstLine', 'hanging']) {
    const value = numericAttribute(ind, key);
    if (value !== null) output[key] = value;
  }
  return output;
}

function parseParagraphProperties(pPr) {
  if (!pPr) return {};
  const output = {};
  const style = firstChild(pPr, 'pStyle');
  if (style) output.styleId = attribute(style, 'val') || null;

  const alignment = firstChild(pPr, 'jc');
  if (alignment) output.alignment = attribute(alignment, 'val') || null;

  const indentation = parseIndentation(firstChild(pPr, 'ind'));
  if (indentation) output.indentation = indentation;

  const spacing = firstChild(pPr, 'spacing');
  if (spacing) {
    output.spacing = {};
    for (const key of ['before', 'after', 'beforeLines', 'afterLines', 'line', 'lineRule']) {
      const value = key === 'lineRule' ? attribute(spacing, key) : numericAttribute(spacing, key);
      if (value !== null && value !== undefined) output.spacing[key] = value;
    }
  }

  const numbering = firstChild(pPr, 'numPr');
  if (numbering) {
    output.numbering = {
      level: numericAttribute(firstChild(numbering, 'ilvl'), 'val'),
      numId: numericAttribute(firstChild(numbering, 'numId'), 'val')
    };
  }

  const flags = [
    ['keepNext', 'keepWithNext'], ['keepLines', 'keepLinesTogether'],
    ['pageBreakBefore', 'pageBreakBefore'], ['widowControl', 'widowControl'],
    ['suppressAutoHyphens', 'suppressAutoHyphenation'], ['contextualSpacing', 'contextualSpacing']
  ];
  for (const [source, target] of flags) {
    const node = firstChild(pPr, source);
    if (node !== null) output[target] = xmlFlag(node);
  }

  const outline = firstChild(pPr, 'outlineLvl');
  if (outline) output.outlineLevel = numericAttribute(outline, 'val');

  const bidi = firstChild(pPr, 'bidi');
  if (bidi) output.rightToLeft = xmlFlag(bidi);

  return output;
}

function relationshipIdForInline(node) {
  return attribute(node, 'id') || attribute(node, 'embed') || attribute(node, 'link') || null;
}

function parseRunItems(run, revisionType, counters) {
  const items = [];
  for (const [key, value] of Object.entries(run || {})) {
    if (key.startsWith('@_') || key === '#text' || localName(key) === 'rPr') continue;
    const element = localName(key);
    const instances = Array.isArray(value) ? value : [value];

    for (const instance of instances) {
      if (element === 't' || element === 'delText') {
        const text = textValue(instance);
        if (text || text === '') {
          items.push({
            kind: 'text',
            text,
            preserveSpace: attribute(instance, 'space') === 'preserve',
            ...(element === 'delText' || revisionType ? { revision: revisionType || 'delete' } : {})
          });
        }
      } else if (element === 'tab') {
        items.push({ kind: 'tab' });
      } else if (element === 'br' || element === 'cr') {
        items.push({
          kind: 'break',
          breakType: attribute(instance, 'type') || 'textWrapping'
        });
      } else if (element === 'noBreakHyphen') {
        items.push({ kind: 'text', text: '\u2011', special: 'noBreakHyphen' });
      } else if (element === 'softHyphen') {
        items.push({ kind: 'text', text: '\u00ad', special: 'softHyphen' });
      } else if (element === 'instrText') {
        items.push({ kind: 'field-instruction', text: textValue(instance) });
      } else if (element === 'fldChar') {
        items.push({ kind: 'field-control', fieldType: attribute(instance, 'fldCharType') || 'unknown' });
      } else if (element === 'footnoteReference' || element === 'endnoteReference') {
        items.push({ kind: element === 'footnoteReference' ? 'footnote-reference' : 'endnote-reference', id: attribute(instance, 'id') || null });
      } else if (element === 'commentReference') {
        items.push({ kind: 'comment-reference', id: attribute(instance, 'id') || null });
      } else if (element === 'drawing' || element === 'pict' || element === 'object') {
        items.push({ kind: 'unsupported-object', element, relationshipId: relationshipIdForInline(instance) });
      } else if (element === 'lastRenderedPageBreak') {
        items.push({ kind: 'rendered-page-break' });
      } else {
        items.push({ kind: 'unsupported-inline', element });
      }
      counters.items++;
    }
  }
  return items;
}

function parseRun(run, revisionType, counters) {
  counters.runs++;
  if (counters.runs > MAX_DOCUMENT_RUNS) {
    throw new Error('The Word document exceeds the supported run count for safe model extraction.');
  }
  const items = parseRunItems(run, revisionType, counters);
  const text = items.map(item => {
    if (item.kind === 'text') return item.text;
    if (item.kind === 'tab') return '\t';
    if (item.kind === 'break') return '\n';
    return '';
  }).join('');
  return {
    properties: parseRunProperties(firstChild(run, 'rPr')),
    text,
    items
  };
}

function parseInlineNode(node, counters, revisionType = null) {
  const inlines = [];
  for (const [key, value] of Object.entries(node || {})) {
    if (key.startsWith('@_') || key === '#text' || localName(key) === 'pPr') continue;
    const element = localName(key);
    const instances = Array.isArray(value) ? value : [value];

    for (const instance of instances) {
      if (element === 'r') {
        inlines.push({ kind: 'run', ...parseRun(instance, revisionType, counters) });
      } else if (element === 'hyperlink') {
        const id = attribute(instance, 'id') || null;
        const anchor = attribute(instance, 'anchor') || null;
        inlines.push({
          kind: 'hyperlink',
          relationshipId: id,
          anchor,
          inlines: parseInlineNode(instance, counters, revisionType)
        });
      } else if (element === 'ins' || element === 'del' || element === 'moveFrom' || element === 'moveTo') {
        const type = element === 'ins' ? 'insert' : element === 'del' ? 'delete' : element;
        inlines.push({
          kind: 'revision',
          revisionType: type,
          id: attribute(instance, 'id') || null,
          author: attribute(instance, 'author') || null,
          runs: parseInlineNode(instance, counters, type).filter(item => item.kind === 'run' || item.kind === 'revision')
        });
      } else if (element === 'bookmarkStart' || element === 'bookmarkEnd' ||
                 element === 'commentRangeStart' || element === 'commentRangeEnd') {
        inlines.push({
          kind: 'marker',
          marker: element,
          id: attribute(instance, 'id') || null,
          name: attribute(instance, 'name') || null
        });
      } else if (element === 'proofErr' || element === 'sdt' || element === 'smartTag' || element === 'customXml') {
        inlines.push({ kind: 'unsupported-inline-container', element });
      } else if (element !== 'rPr' && element !== 'pPr') {
        inlines.push({ kind: 'unsupported-inline', element });
      }
    }
  }
  return inlines;
}

function collectRuns(inlines, output = []) {
  for (const inline of inlines || []) {
    if (inline.kind === 'run') output.push(inline);
    else if (inline.kind === 'hyperlink') collectRuns(inline.inlines, output);
    else if (inline.kind === 'revision') collectRuns(inline.runs, output);
  }
  return output;
}

function collectInlineText(inlines, includeDeleted = false) {
  let text = '';
  for (const inline of inlines) {
    if (inline.kind === 'run') {
      for (const item of inline.items) {
        if (item.kind === 'text' && (includeDeleted || item.revision !== 'delete')) text += item.text;
        else if (item.kind === 'tab') text += '\t';
        else if (item.kind === 'break') text += '\n';
      }
    } else if (inline.kind === 'hyperlink') {
      text += collectInlineText(inline.inlines, includeDeleted);
    } else if (inline.kind === 'revision') {
      if (includeDeleted || inline.revisionType !== 'delete') {
        text += collectInlineText(inline.runs, includeDeleted);
      }
    }
  }
  return text;
}

function parseParagraph(p, counters) {
  const properties = parseParagraphProperties(firstChild(p, 'pPr'));
  const inlines = parseInlineNode(p, counters);
  const runs = collectRuns(inlines);
  const hyperlinks = inlines.filter(item => item.kind === 'hyperlink').map(item => ({
    relationshipId: item.relationshipId,
    anchor: item.anchor,
    text: collectInlineText(item.inlines)
  }));
  return {
    kind: 'paragraph',
    paragraphProperties: properties,
    inlines,
    runs,
    hyperlinks,
    plainText: collectInlineText(inlines)
  };
}

// The room around the words in every box of a table. Newer files name the sides start and end.
function parseCellMargins(tblPr) {
  const room = firstChild(tblPr, 'tblCellMar');
  const margins = {};
  for (const [name, side] of [['top', 'top'], ['start', 'left'], ['left', 'left'], ['bottom', 'bottom'], ['end', 'right'], ['right', 'right']]) {
    const node = firstChild(room, name);
    const width = node && ['dxa', undefined].includes(attribute(node, 'type') ?? undefined) ? numericAttribute(node, 'w') : null;
    if (Number.isFinite(width) && width >= 0) margins[side] = width;
  }
  return Object.keys(margins).length ? { cellMargins: margins } : {};
}

function parseTableProperties(tblPr) {
  if (!tblPr) return {};
  const output = {};
  const style = firstChild(tblPr, 'tblStyle');
  if (style) output.styleId = attribute(style, 'val') || null;
  const width = firstChild(tblPr, 'tblW');
  if (width) output.width = { value: numericAttribute(width, 'w'), unit: attribute(width, 'type') || null };
  const layout = firstChild(tblPr, 'tblLayout');
  if (layout) output.layout = attribute(layout, 'type') || null;
  const indent = firstChild(tblPr, 'tblInd');
  if (indent) output.indentTwips = numericAttribute(indent, 'w');
  // Which special rows, columns and bands of the table style are used. Word writes each as its own setting, older files as one number.
  const look = firstChild(tblPr, 'tblLook');
  if (look) {
    const bits = Number.parseInt(attribute(look, 'val') || '0', 16) || 0;
    const on = (name, bit) => ['1', 'true', 'on'].includes(attribute(look, name)) || (attribute(look, name) == null && (bits & bit) !== 0);
    output.look = {
      firstRow: on('firstRow', 0x20), lastRow: on('lastRow', 0x40), firstColumn: on('firstColumn', 0x80), lastColumn: on('lastColumn', 0x100),
      noHBand: on('noHBand', 0x200), noVBand: on('noVBand', 0x400)
    };
  }
  return Object.assign(output, parseCellMargins(tblPr));
}

function parseCellProperties(tcPr) {
  if (!tcPr) return {};
  const output = {};
  const width = firstChild(tcPr, 'tcW');
  if (width) output.width = { value: numericAttribute(width, 'w'), unit: attribute(width, 'type') || null };
  const gridSpan = firstChild(tcPr, 'gridSpan');
  if (gridSpan) output.gridSpan = numericAttribute(gridSpan, 'val');
  const verticalMerge = firstChild(tcPr, 'vMerge');
  if (verticalMerge) output.verticalMerge = attribute(verticalMerge, 'val') || 'continue';
  const horizontalMerge = firstChild(tcPr, 'hMerge');
  if (horizontalMerge) output.horizontalMerge = attribute(horizontalMerge, 'val') || 'continue';
  const verticalAlignment = firstChild(tcPr, 'vAlign');
  if (verticalAlignment) output.verticalAlignment = attribute(verticalAlignment, 'val') || null;
  const shading = firstChild(tcPr, 'shd');
  if (shading) output.shading = { fill: attribute(shading, 'fill') || null, color: attribute(shading, 'color') || null };
  return output;
}

function parseRowProperties(trPr) {
  if (!trPr) return {};
  const output = {};
  const header = firstChild(trPr, 'tblHeader');
  if (header) output.repeatedHeader = xmlFlag(header);
  const cantSplit = firstChild(trPr, 'cantSplit');
  if (cantSplit) output.cannotSplit = xmlFlag(cantSplit);
  const height = firstChild(trPr, 'trHeight');
  if (height) output.height = { twips: numericAttribute(height, 'val'), rule: attribute(height, 'hRule') || null };
  return output;
}

function parseTable(tbl, counters, depth) {
  if (depth > MAX_NESTED_TABLE_DEPTH) {
    throw new Error('The Word document contains tables nested beyond the safe model depth.');
  }
  const grid = firstChild(tbl, 'tblGrid');
  const gridWidths = children(grid, 'gridCol').map(column => numericAttribute(column, 'w'));
  const rows = children(tbl, 'tr').map(row => ({
    properties: parseRowProperties(firstChild(row, 'trPr')),
    cells: children(row, 'tc').map(cell => ({
      properties: parseCellProperties(firstChild(cell, 'tcPr')),
      blocks: parseBlocks(cell, counters, depth + 1)
    }))
  }));
  return {
    kind: 'table',
    properties: parseTableProperties(firstChild(tbl, 'tblPr')),
    gridWidths,
    rows
  };
}

function parseSection(section) {
  const pageSize = firstChild(section, 'pgSz');
  const margins = firstChild(section, 'pgMar');
  const columns = firstChild(section, 'cols');
  const pageNumber = firstChild(section, 'pgNumType');
  const references = (name, kind) => children(section, name).map(item => ({
    kind,
    type: attribute(item, 'type') || 'default',
    relationshipId: attribute(item, 'id') || null
  }));

  return {
    pageSize: pageSize ? {
      widthTwips: numericAttribute(pageSize, 'w'),
      heightTwips: numericAttribute(pageSize, 'h'),
      orientation: attribute(pageSize, 'orient') || 'portrait'
    } : null,
    margins: margins ? {
      topTwips: numericAttribute(margins, 'top'),
      rightTwips: numericAttribute(margins, 'right'),
      bottomTwips: numericAttribute(margins, 'bottom'),
      leftTwips: numericAttribute(margins, 'left'),
      headerTwips: numericAttribute(margins, 'header'),
      footerTwips: numericAttribute(margins, 'footer'),
      gutterTwips: numericAttribute(margins, 'gutter')
    } : null,
    columns: columns ? {
      count: numericAttribute(columns, 'num') ?? 1,
      spacingTwips: numericAttribute(columns, 'space'),
      equalWidth: xmlFlag(firstChild(columns, 'equalWidth') || {})
    } : { count: 1, spacingTwips: null, equalWidth: true },
    headers: references('headerReference', 'header'),
    footers: references('footerReference', 'footer'),
    titlePage: xmlFlag(firstChild(section, 'titlePg')),
    breakType: attribute(firstChild(section, 'type') || {}, 'val') || 'nextPage',
    pageNumbering: pageNumber ? {
      format: attribute(pageNumber, 'fmt') || null,
      start: numericAttribute(pageNumber, 'start'),
      chapterStyle: numericAttribute(pageNumber, 'chapStyle')
    } : null
  };
}

function parseBlocks(container, counters, depth = 0) {
  const blocks = [];
  for (const [key, value] of Object.entries(container || {})) {
    if (key.startsWith('@_') || key === '#text') continue;
    const element = localName(key);
    if (['pPr', 'rPr', 'tblPr', 'tblPrEx', 'tblGrid', 'trPr', 'tcPr'].includes(element)) continue;
    const instances = Array.isArray(value) ? value : [value];

    for (const instance of instances) {
      if (element === 'p') {
        counters.blocks++;
        if (counters.blocks > MAX_DOCUMENT_BLOCKS) {
          throw new Error('The Word document exceeds the safe document block count.');
        }
        const paragraph = parseParagraph(instance, counters);
        const section = firstChild(firstChild(instance, 'pPr'), 'sectPr');
        if (section) {
          paragraph.sectionAfter = parseSection(section);
          counters.sections.push(paragraph.sectionAfter);
        }
        blocks.push(paragraph);
      } else if (element === 'tbl') {
        counters.blocks++;
        if (counters.blocks > MAX_DOCUMENT_BLOCKS) {
          throw new Error('The Word document exceeds the safe document block count.');
        }
        blocks.push(parseTable(instance, counters, depth));
      } else if (element === 'sectPr') {
        counters.sections.push(parseSection(instance));
      } else if (element === 'bookmarkStart' || element === 'bookmarkEnd' || element === 'commentRangeStart' || element === 'commentRangeEnd') {
        blocks.push({ kind: 'marker', marker: element, id: attribute(instance, 'id') || null, name: attribute(instance, 'name') || null });
      } else if (element === 'altChunk' || element === 'customXml' || element === 'sdt' || element === 'customXmlInsRangeStart') {
        blocks.push({ kind: 'unsupported-block', element, relationshipId: relationshipIdForInline(instance) });
      } else {
        blocks.push({ kind: 'unsupported-block', element });
      }
    }
  }
  return blocks;
}

function parseStyleDefinitions(xml) {
  if (!xml) return [];
  const root = assertRootNamespace(parseXml(xml, 'styles'), 'styles', WORDPROCESSING_NAMESPACES, 'styles');
  return children(root, 'style').map(style => {
    const name = firstChild(style, 'name');
    const basedOn = firstChild(style, 'basedOn');
    const next = firstChild(style, 'next');
    const link = firstChild(style, 'link');
    return {
      styleId: attribute(style, 'styleId') || null,
      type: attribute(style, 'type') || null,
      default: ['1', 'true', 'on'].includes(attribute(style, 'default')),
      custom: attribute(style, 'customStyle') === '1',
      name: attribute(name, 'val') || null,
      basedOn: attribute(basedOn, 'val') || null,
      next: attribute(next, 'val') || null,
      linkedStyle: attribute(link, 'val') || null,
      paragraphProperties: parseParagraphProperties(firstChild(style, 'pPr')),
      runProperties: parseRunProperties(firstChild(style, 'rPr')),
      // What a table style sets for its header row, total row and other special parts.
      ...(attribute(style, 'type') === 'table' ? { parts: tableStyleParts(style), ...tableStyleBands(style), ...parseCellMargins(firstChild(style, 'tblPr')) } : {})
    };
  });
}

// How many rows and columns make one band of a banded table style, when the style says.
function tableStyleBands(style) {
  const tblPr = firstChild(style, 'tblPr');
  const size = name => {
    const value = Number(attribute(firstChild(tblPr, name), 'val'));
    return Number.isInteger(value) && value > 0 ? value : null;
  };
  const bands = { rows: size('tblStyleRowBandSize'), columns: size('tblStyleColBandSize') };
  return bands.rows || bands.columns ? { bands } : {};
}

function tableStyleParts(style) {
  const parts = {};
  for (const part of children(style, 'tblStylePr')) {
    const kind = attribute(part, 'type');
    const runProperties = parseRunProperties(firstChild(part, 'rPr'));
    if (kind && Object.keys(runProperties).length) parts[kind] = { runProperties };
  }
  return parts;
}

// What Word uses before any style: the document's default text, and the theme fonts. Each theme font has a
// typeface for Latin text, one for Chinese, Japanese and Korean (ea), one for complex scripts such as Arabic (cs),
// and may name one for a particular script, such as Jpan for Japanese.
function parseTextDefaults(stylesXml, themeXml) {
  const defaults = { runProperties: {}, themeFonts: { scripts: { major: {}, minor: {} } } };
  if (stylesXml) {
    const root = assertRootNamespace(parseXml(stylesXml, 'styles'), 'styles', WORDPROCESSING_NAMESPACES, 'styles');
    defaults.runProperties = parseRunProperties(firstChild(firstChild(firstChild(root, 'docDefaults'), 'rPrDefault'), 'rPr'));
    const { spacing } = parseParagraphProperties(firstChild(firstChild(firstChild(root, 'docDefaults'), 'pPrDefault'), 'pPr'));
    if (spacing) defaults.paragraphProperties = { spacing };
  }
  if (themeXml) {
    const scheme = firstChild(firstChild(firstChild(parseXml(themeXml, 'theme'), 'theme'), 'themeElements'), 'fontScheme');
    for (const kind of ['major', 'minor']) {
      const font = firstChild(scheme, `${kind}Font`);
      const name = attribute(firstChild(font, 'latin'), 'typeface');
      if (name) defaults.themeFonts[kind] = name;
      const eastAsian = attribute(firstChild(font, 'ea'), 'typeface');
      if (eastAsian) defaults.themeFonts[`${kind}EastAsia`] = eastAsian;
      const complex = attribute(firstChild(font, 'cs'), 'typeface');
      if (complex) defaults.themeFonts[`${kind}Bidi`] = complex;
      for (const each of children(font, 'font')) {
        const script = attribute(each, 'script');
        const typeface = attribute(each, 'typeface');
        if (/^[A-Za-z]{4}$/.test(script || '') && typeface) defaults.themeFonts.scripts[kind][script] = typeface;
      }
    }
  }
  return defaults;
}

function parseNumberingDefinitions(xml) {
  if (!xml) return { abstractNumbers: [], instances: [] };
  const root = assertRootNamespace(parseXml(xml, 'numbering'), 'numbering', WORDPROCESSING_NAMESPACES, 'numbering');
  const abstractNumbers = children(root, 'abstractNum').map(abstractNum => ({
    id: numericAttribute(abstractNum, 'abstractNumId'),
    levels: children(abstractNum, 'lvl').map(level => ({
      level: numericAttribute(level, 'ilvl'),
      start: numericAttribute(firstChild(level, 'start') || {}, 'val'),
      format: attribute(firstChild(level, 'numFmt') || {}, 'val') || null,
      text: attribute(firstChild(level, 'lvlText') || {}, 'val') || null,
      justification: attribute(firstChild(level, 'lvlJc') || {}, 'val') || null,
      paragraphStyleId: attribute(firstChild(level, 'pStyle') || {}, 'val') || null,
      suffix: attribute(firstChild(level, 'suff') || {}, 'val') || null
    }))
  }));
  const instances = children(root, 'num').map(num => ({
    numId: numericAttribute(num, 'numId'),
    abstractNumId: numericAttribute(firstChild(num, 'abstractNumId') || {}, 'val'),
    levelOverrides: children(num, 'lvlOverride').map(override => ({
      level: numericAttribute(override, 'ilvl'),
      startOverride: numericAttribute(firstChild(override, 'startOverride') || {}, 'val')
    }))
  }));
  return { abstractNumbers, instances };
}

const MAX_WORDPROCESSING_MODEL_BYTES = 32 * 1024 * 1024;
const MAX_WORDPROCESSING_MODEL_NODES = 1_500_000;
const MAX_WORDPROCESSING_MODEL_DEPTH = 64;

function validateWordprocessingModel(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new Error('The Word document source model is invalid.');
  }
  if (
    value.schemaVersion !== 1 ||
    !['strict', 'transitional'].includes(value.conformance) ||
    typeof value.mainDocumentPart !== 'string' ||
    !value.mainDocumentPart ||
    value.mainDocumentPart.startsWith('/') ||
    value.mainDocumentPart.includes(String.fromCharCode(92)) ||
    value.mainDocumentPart.split('/').some(segment => !segment || segment === '.' || segment === '..') ||
    !value.body || typeof value.body !== 'object' || !Array.isArray(value.body.blocks) ||
    !Array.isArray(value.body.sections) ||
    !Array.isArray(value.styles) ||
    !value.numbering || typeof value.numbering !== 'object' ||
    !Array.isArray(value.numbering.abstractNumbers) ||
    !Array.isArray(value.numbering.instances) ||
    !Array.isArray(value.relationships)
  ) {
    throw new Error('The Word document source model has an unsupported or incomplete structure.');
  }
  if (
    value.body.blocks.length > MAX_DOCUMENT_BLOCKS ||
    value.relationships.length > 40_000 ||
    value.styles.length > 20_000 ||
    value.numbering.abstractNumbers.length > 20_000 ||
    value.numbering.instances.length > 40_000
  ) {
    throw new Error('The Word document source model exceeds its structural limits.');
  }

  let nodeCount = 0;
  const inspect = (item, depth) => {
    nodeCount++;
    if (nodeCount > MAX_WORDPROCESSING_MODEL_NODES || depth > MAX_WORDPROCESSING_MODEL_DEPTH) {
      throw new Error('The Word document source model exceeds its nesting or node-count limit.');
    }
    if (
      item === null ||
      typeof item === 'string' ||
      typeof item === 'boolean' ||
      (typeof item === 'number' && Number.isFinite(item))
    ) return;
    if (Array.isArray(item)) {
      for (const child of item) inspect(child, depth + 1);
      return;
    }
    if (!item || typeof item !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(item))) {
      throw new Error('The Word document source model contains an unsupported value.');
    }
    for (const [key, child] of Object.entries(item)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        throw new Error('The Word document source model contains an unsafe property name.');
      }
      inspect(child, depth + 1);
    }
  };
  inspect(value, 0);

  let serialized;
  try { serialized = JSON.stringify(value); }
  catch { throw new Error('The Word document source model cannot be saved as JSON.'); }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_WORDPROCESSING_MODEL_BYTES) {
    throw new Error('The Word document source model exceeds the 32 MB limit.');
  }
  return value;
}

async function relatedPartXml(zip, relationships, mainPart, relationshipSuffix, maxBytes, label) {
  const relationship = relationships.find(item =>
    item.sourcePart === mainPart &&
    item.targetMode === 'Internal' &&
    item.type.endsWith(relationshipSuffix)
  );
  if (!relationship?.targetPart) return null;
  return readBoundedXml(zip, relationship.targetPart, maxBytes, label);
}

async function readWordprocessingDocument(zip, inventory) {
  if (!zip || typeof zip.file !== 'function') {
    throw new Error('A loaded DOCX package is required for WordprocessingML model extraction.');
  }
  const validatedInventory = inventory || await inspectDocxOpcPackage(zip);
  if (typeof validatedInventory.mainDocumentPart !== 'string' || !Array.isArray(validatedInventory.relationships)) {
    throw new Error('A validated OPC inventory is required for WordprocessingML model extraction.');
  }

  const xml = await readBoundedXml(
    zip,
    validatedInventory.mainDocumentPart,
    MAX_WORDPROCESSING_DOCUMENT_XML_BYTES,
    'document'
  );
  if (xml === null) throw new Error('The Word document main part is missing from the package.');

  const parsedDocument = parseXml(xml, 'document');
  const documentNamespace = rootNamespace(parsedDocument, 'document', 'document');
  const root = assertRootNamespace(parsedDocument, 'document', WORDPROCESSING_NAMESPACES, 'document');
  const body = firstChild(root, 'body');
  if (!body) throw new Error('The Word document main part does not contain a document body.');

  const counters = { blocks: 0, runs: 0, items: 0, sections: [] };
  const blocks = parseBlocks(body, counters);
  const finalSection = counters.sections.at(-1) || null;

  const [stylesXml, numberingXml] = await Promise.all([
    relatedPartXml(zip, validatedInventory.relationships, validatedInventory.mainDocumentPart, '/styles', MAX_WORDPROCESSING_STYLES_XML_BYTES, 'styles'),
    relatedPartXml(zip, validatedInventory.relationships, validatedInventory.mainDocumentPart, '/numbering', MAX_WORDPROCESSING_NUMBERING_XML_BYTES, 'numbering')
  ]);

  // A document stays readable when its theme is damaged or missing.
  let themeXml = null;
  let defaults = parseTextDefaults(stylesXml, null);
  try {
    themeXml = await relatedPartXml(zip, validatedInventory.relationships, validatedInventory.mainDocumentPart, '/theme', MAX_WORDPROCESSING_STYLES_XML_BYTES, 'theme');
    defaults = parseTextDefaults(stylesXml, themeXml);
  } catch {}

  return validateWordprocessingModel({
    schemaVersion: 1,
    conformance: documentNamespace === STRICT_WORDPROCESSING_NAMESPACE ? 'strict' : 'transitional',
    mainDocumentPart: validatedInventory.mainDocumentPart,
    body: {
      blocks,
      sections: counters.sections,
      finalSection,
      plainText: blocks.map(block => block.kind === 'paragraph' ? block.plainText : block.kind === 'table'
        ? block.rows.map(row => row.cells.map(cell => cell.blocks.map(child => child.plainText || '').join(' ')).join('\t')).join('\n')
        : '').filter(Boolean).join('\n')
    },
    styles: parseStyleDefinitions(stylesXml),
    defaults,
    numbering: parseNumberingDefinitions(numberingXml),
    relationships: validatedInventory.relationships.map(item => ({
      sourcePart: item.sourcePart,
      id: item.id,
      type: item.type,
      targetPart: item.targetPart,
      targetMode: item.targetMode
    })),
  });
}

module.exports = {
  WORDPROCESSING_NAMESPACE,
  OFFICE_RELATIONSHIP_NAMESPACE,
  STRICT_WORDPROCESSING_NAMESPACE,
  STRICT_OFFICE_RELATIONSHIP_NAMESPACE,
  WORDPROCESSING_NAMESPACES,
  MAX_WORDPROCESSING_DOCUMENT_XML_BYTES,
  MAX_WORDPROCESSING_STYLES_XML_BYTES,
  MAX_WORDPROCESSING_NUMBERING_XML_BYTES,
  MAX_WORDPROCESSING_XML_DEPTH,
  MAX_NESTED_TABLE_DEPTH,
  MAX_DOCUMENT_BLOCKS,
  MAX_DOCUMENT_RUNS,
  MAX_WORDPROCESSING_MODEL_BYTES,
  MAX_WORDPROCESSING_MODEL_NODES,
  MAX_WORDPROCESSING_MODEL_DEPTH,
  validateWordprocessingModel,
  assertXmlDepth,
  readWordprocessingDocument,
  parseParagraphProperties,
  parseRunProperties,
  parseSection
};
