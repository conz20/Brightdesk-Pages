'use strict';

const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const {
  WORDPROCESSING_NAMESPACE,
  STRICT_WORDPROCESSING_NAMESPACE
} = require('./docx-wordprocessing-model');
const { inspectDocxOpcPackage } = require('./docx-opc-inventory');

const COMMENTS_RELATIONSHIP_SUFFIX = '/comments';
const COMMENTS_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml';
const MAX_COMMENTS_XML_BYTES = 2 * 1024 * 1024;
const MAX_COMMENTS = 500;
const MAX_COMMENT_TEXT_LENGTH = 5000;
const MAX_COMMENT_AUTHOR_LENGTH = 200;
const MAX_COMMENT_QUOTE_LENGTH = 2000;
const MAX_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;

function localName(value) {
  return String(value || '').split(':').pop();
}

function prefixOf(value) {
  const index = String(value || '').indexOf(':');
  return index < 0 ? '' : String(value).slice(0, index);
}

function decodeXml(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const point = lower.startsWith('#x')
      ? Number.parseInt(lower.slice(2), 16)
      : Number.parseInt(lower.slice(1), 10);
    if (!Number.isSafeInteger(point) || point < 0 || point > 0x10ffff ||
        (point >= 0xd800 && point <= 0xdfff)) {
      throw new Error('A Word comment contains an invalid XML character reference.');
    }
    return String.fromCodePoint(point);
  });
}

function escapeXmlText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeXmlAttribute(value) {
  return escapeXmlText(value).replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function cleanPlainText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!cleaned || cleaned.length > maxLength) return null;
  return cleaned;
}

function parseStartTag(source, parent) {
  const selfClosing = /\/\s*>$/.test(source);
  const match = source.match(/^<([^\s/>]+)/);
  if (!match) throw new Error('The DOCX XML contains an invalid element name.');
  const qName = match[1];
  const attributes = [];
  const remainder = source.slice(match[0].length, source.length - (selfClosing ? 2 : 1));
  const pattern = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let item;
  while ((item = pattern.exec(remainder)) !== null) {
    attributes.push({ name: item[1], value: decodeXml(item[3] ?? item[4] ?? '') });
  }
  const namespaces = new Map(parent?.namespaces || [['xml', 'http://www.w3.org/XML/1998/namespace']]);
  for (const attribute of attributes) {
    if (attribute.name === 'xmlns') namespaces.set('', attribute.value);
    else if (attribute.name.startsWith('xmlns:')) namespaces.set(attribute.name.slice(6), attribute.value);
  }
  return {
    qName,
    localName: localName(qName),
    prefix: prefixOf(qName),
    namespaceUri: namespaces.get(prefixOf(qName)) || null,
    namespaces,
    attributes,
    selfClosing
  };
}

function scanXml(xml, label) {
  if (typeof xml !== 'string' || /<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error('The ' + label + ' XML must not contain a DOCTYPE or DTD entity declaration.');
  }
  if (XMLValidator.validate(xml) !== true) {
    throw new Error('The ' + label + ' XML is malformed.');
  }
  const nodes = [];
  const stack = [];
  let offset = 0;
  while (offset < xml.length) {
    const start = xml.indexOf('<', offset);
    if (start < 0) break;
    if (xml.startsWith('<!--', start)) {
      const end = xml.indexOf('-->', start + 4);
      if (end < 0) throw new Error('The ' + label + ' XML contains an unterminated comment.');
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', start)) {
      const end = xml.indexOf(']]>', start + 9);
      if (end < 0) throw new Error('The ' + label + ' XML contains an unterminated CDATA section.');
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<?', start)) {
      const end = xml.indexOf('?>', start + 2);
      if (end < 0) throw new Error('The ' + label + ' XML contains an unterminated processing instruction.');
      offset = end + 2;
      continue;
    }
    if (xml.startsWith('<!', start)) {
      throw new Error('The ' + label + ' XML contains an unsupported declaration.');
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
    if (end >= xml.length) throw new Error('The ' + label + ' XML contains an unterminated tag.');
    const source = xml.slice(start, end + 1);
    if (source.startsWith('</')) {
      const closeName = source.slice(2, -1).trim();
      const node = stack.pop();
      if (!node || node.qName !== closeName) {
        throw new Error('The ' + label + ' XML contains mismatched element names.');
      }
      node.contentEnd = start;
      node.end = end + 1;
      offset = end + 1;
      continue;
    }
    const parent = stack.at(-1) || null;
    const parsed = parseStartTag(source, parent);
    const node = {
      ...parsed,
      start,
      startTagEnd: end + 1,
      contentStart: end + 1,
      contentEnd: parsed.selfClosing ? end + 1 : null,
      end: parsed.selfClosing ? end + 1 : null,
      parent,
      children: []
    };
    if (parent) parent.children.push(node);
    nodes.push(node);
    if (!parsed.selfClosing) {
      stack.push(node);
      if (stack.length > 64) throw new Error('The ' + label + ' XML exceeds the safe nesting limit.');
    }
    offset = end + 1;
  }
  if (stack.length) throw new Error('The ' + label + ' XML contains incomplete element content.');
  return nodes;
}

function attribute(node, name) {
  const found = node?.attributes?.find(item => localName(item.name) === name);
  return found ? found.value : null;
}

function directChildren(node, name, namespace) {
  return (node?.children || []).filter(child =>
    child.localName === name && (!namespace || child.namespaceUri === namespace)
  );
}

function descendants(node, name, namespace, output = []) {
  for (const child of node?.children || []) {
    if (child.localName === name && (!namespace || child.namespaceUri === namespace)) output.push(child);
    descendants(child, name, namespace, output);
  }
  return output;
}

function nodeText(xml, node) {
  if (!node || node.selfClosing) return '';
  return decodeXml(xml.slice(node.contentStart, node.contentEnd));
}

function isSupportedCommentMarkup(comment, namespace) {
  const inlineElements = new Set(['p', 'pPr', 'r', 'rPr', 't', 'tab', 'br', 'cr', 'annotationRef', 'proofErr']);
  const propertyElements = new Set([
    'pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'widowControl', 'numPr',
    'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'spacing',
    'ind', 'contextualSpacing', 'jc', 'textDirection', 'textAlignment', 'outlineLvl',
    'divId', 'cnfStyle', 'rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps',
    'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint',
    'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'w', 'kern',
    'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'fitText',
    'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish',
    'oMath'
  ]);
  const visit = (node, inProperties = false) => {
    for (const child of node.children || []) {
      if (child.namespaceUri !== namespace ||
          (!inlineElements.has(child.localName) &&
           !(inProperties && propertyElements.has(child.localName)))) return false;
      if (child.localName === 'pPrChange' || child.localName === 'rPrChange') return false;
      const propertyContext = inProperties || child.localName === 'pPr' || child.localName === 'rPr';
      if (!visit(child, propertyContext)) return false;
    }
    return true;
  };
  return visit(comment);
}

function collectCommentText(xml, comment, namespace) {
  const chunks = [];
  let paragraphCount = 0;
  const visit = (node, inProperties = false) => {
    const propertyContext = inProperties || node.localName === 'pPr' || node.localName === 'rPr';
    for (const child of node.children || []) {
      if (child.namespaceUri !== namespace) continue;
      if (!propertyContext && child.localName === 'p') {
        if (paragraphCount > 0) chunks.push('\n');
        paragraphCount++;
        visit(child, false);
      } else if (!propertyContext && child.localName === 't') {
        chunks.push(nodeText(xml, child));
      } else if (!propertyContext && child.localName === 'tab') {
        chunks.push('\t');
      } else if (!propertyContext && (child.localName === 'br' || child.localName === 'cr')) {
        chunks.push('\n');
      } else {
        visit(child, propertyContext);
      }
    }
  };
  visit(comment);
  return chunks.join('');
}

function collectParagraphsFromModel(blocks, output = []) {
  for (const block of blocks || []) {
    if (block?.kind === 'paragraph') output.push(block);
    else if (block?.kind === 'table') {
      for (const row of block.rows || []) {
        for (const cell of row.cells || []) collectParagraphsFromModel(cell.blocks, output);
      }
    }
  }
  return output;
}

function readParagraphMarkers(paragraph, namespace) {
  let offset = 0;
  let safe = true;
  const markers = [];
  const visit = inlines => {
    for (const inline of inlines || []) {
      if (inline?.kind === 'marker') {
        if (inline.marker === 'commentRangeStart' || inline.marker === 'commentRangeEnd') {
          markers.push({ marker: inline.marker, id: String(inline.id), offset });
        } else if (inline.marker !== 'bookmarkStart' && inline.marker !== 'bookmarkEnd') {
          safe = false;
        }
      } else if (inline?.kind === 'run') {
        for (const item of inline.items || []) {
          if (item.kind === 'text' && !item.revision) offset += item.text.length;
          else if (item.kind === 'comment-reference') {
            // A comment reference has no visible character position.
          } else if (item.kind === 'tab' || item.kind === 'break' || item.revision ||
                     item.kind !== 'text') safe = false;
        }
      } else if (inline?.kind === 'hyperlink') {
        safe = false;
      } else {
        safe = false;
      }
    }
  };
  visit(paragraph.inlines);
  if (typeof paragraph.plainText !== 'string' || paragraph.plainText.length !== offset) safe = false;
  return { markers, safe, text: paragraph.plainText || '' };
}

function normalizeCommentDate(value) {
  if (typeof value !== 'string' || value.length > 80) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

async function readDocxReviewComments(zip, inventory, model) {
  if (!zip || typeof zip.file !== 'function' || !inventory ||
      !Array.isArray(inventory.relationships) || !model?.body?.blocks) {
    throw new Error('A validated DOCX package, inventory and Word source model are required to read comments.');
  }
  const relationship = inventory.relationships.find(item =>
    item.sourcePart === inventory.mainDocumentPart &&
    item.targetMode === 'Internal' &&
    item.type.endsWith(COMMENTS_RELATIONSHIP_SUFFIX)
  );
  if (!relationship) {
    const paragraphs = collectParagraphsFromModel(model.body.blocks);
    const markerIds = new Set();
    for (const paragraph of paragraphs) {
      for (const marker of readParagraphMarkers(paragraph, model.conformance === 'strict'
        ? STRICT_WORDPROCESSING_NAMESPACE
        : WORDPROCESSING_NAMESPACE).markers) markerIds.add(marker.id);
    }
    const unsupported = [...markerIds].map(id => ({ id, reason: 'missing-comments-part' }));
    const orphanedCommentsPart = Object.keys(zip.files || {}).some(name =>
      !zip.files[name]?.dir && String(name).split('/').pop().toLowerCase() === 'comments.xml'
    );
    if (orphanedCommentsPart && markerIds.size === 0) {
      unsupported.push({ id: 'package-part', reason: 'comments-part-without-document-relationship' });
    }
    return {
      comments: [],
      unsupported,
      complete: unsupported.length === 0
    };
  }
  const part = relationship.targetPart;
  const entry = part && zip.file(part);
  if (!entry) throw new Error('The Word comments relationship points to a missing package part.');
  const declaredSize = entry._data?.uncompressedSize;
  if (!Number.isSafeInteger(declaredSize) || declaredSize < 0 || declaredSize > MAX_COMMENTS_XML_BYTES) {
    throw new Error('The Word comments XML exceeds the safe 2 MB inspection limit.');
  }
  const xml = await entry.async('string');
  if (Buffer.byteLength(xml, 'utf8') > MAX_COMMENTS_XML_BYTES) {
    throw new Error('The Word comments XML exceeds the safe 2 MB inspection limit.');
  }
  const nodes = scanXml(xml, 'Word comments');
  const root = nodes.find(node => !node.parent);
  const expectedNamespace = model.conformance === 'strict'
    ? STRICT_WORDPROCESSING_NAMESPACE
    : WORDPROCESSING_NAMESPACE;
  if (!root || root.localName !== 'comments' || root.namespaceUri !== expectedNamespace) {
    throw new Error('The Word comments XML does not match the document conformance namespace.');
  }
  const commentNodes = directChildren(root, 'comment', root.namespaceUri);
  if (commentNodes.length > MAX_COMMENTS) {
    throw new Error('The Word comments XML contains more than ' + MAX_COMMENTS + ' comments.');
  }
  const commentMap = new Map();
  for (const node of commentNodes) {
    const id = attribute(node, 'id');
    if (!/^(0|[1-9]\d{0,9})$/.test(id || '') || commentMap.has(id)) {
      throw new Error('The Word comments XML contains an invalid or duplicate comment identifier.');
    }
    if (!isSupportedCommentMarkup(node, root.namespaceUri)) {
      commentMap.set(id, { id, unsupported: true });
      continue;
    }
    const text = cleanPlainText(collectCommentText(xml, node, root.namespaceUri), MAX_COMMENT_TEXT_LENGTH);
    if (!text) {
      commentMap.set(id, { id, invalid: true });
      continue;
    }
    const author = cleanPlainText(attribute(node, 'author') || '', MAX_COMMENT_AUTHOR_LENGTH) || '';
    const initials = cleanPlainText(attribute(node, 'initials') || '', 12) || '';
    const createdAt = normalizeCommentDate(attribute(node, 'date'));
    commentMap.set(id, { id, author, initials, text, createdAt });
  }

  const paragraphs = collectParagraphsFromModel(model.body.blocks);
  const ranges = new Map();
  for (let paragraphIndex = 0; paragraphIndex < paragraphs.length; paragraphIndex++) {
    const parsed = readParagraphMarkers(paragraphs[paragraphIndex], root.namespaceUri);
    for (const marker of parsed.markers) {
      if (!ranges.has(marker.id)) ranges.set(marker.id, []);
      ranges.get(marker.id).push({
        paragraphIndex,
        offset: marker.offset,
        marker: marker.marker,
        safe: parsed.safe,
        paragraphText: parsed.text
      });
    }
  }

  const comments = [];
  const unsupported = [];
  for (const comment of commentMap.values()) {
    const markers = ranges.get(comment.id) || [];
    if (comment.invalid) {
      unsupported.push({ id: comment.id, reason: 'invalid-comment-text' });
      continue;
    }
    if (comment.unsupported) {
      unsupported.push({ id: comment.id, reason: 'unsupported-comment-content' });
      continue;
    }
    const starts = markers.filter(item => item.marker === 'commentRangeStart');
    const ends = markers.filter(item => item.marker === 'commentRangeEnd');
    if (starts.length !== 1 || ends.length !== 1) {
      unsupported.push({ id: comment.id, reason: 'missing-range' });
      continue;
    }
    if (starts[0].paragraphIndex !== ends[0].paragraphIndex) {
      unsupported.push({ id: comment.id, reason: 'multi-paragraph-range' });
      continue;
    }
    if (!starts[0].safe || !ends[0].safe) {
      unsupported.push({ id: comment.id, reason: 'unsupported-inline-content' });
      continue;
    }
    const startOffset = starts[0].offset;
    const endOffset = ends[0].offset;
    const quote = starts[0].paragraphText.slice(startOffset, endOffset);
    if (!quote || quote.length > MAX_COMMENT_QUOTE_LENGTH || endOffset <= startOffset) {
      unsupported.push({ id: comment.id, reason: 'invalid-range' });
      continue;
    }
    comments.push({
      sourceCommentId: comment.id,
      author: comment.author,
      initials: comment.initials,
      text: comment.text,
      createdAt: comment.createdAt,
      paragraphIndex: starts[0].paragraphIndex,
      startOffset,
      endOffset,
      quote,
      prefix: starts[0].paragraphText.slice(Math.max(0, startOffset - 32), startOffset),
      suffix: starts[0].paragraphText.slice(endOffset, endOffset + 32)
    });
  }
  for (const [id] of ranges) {
    if (!commentMap.has(id)) unsupported.push({ id, reason: 'missing-comment-record' });
  }
  const uniqueUnsupported = [];
  const seenUnsupported = new Set();
  for (const item of unsupported) {
    const key = item.id + ':' + item.reason;
    if (seenUnsupported.has(key)) continue;
    seenUnsupported.add(key);
    uniqueUnsupported.push(item);
  }
  return {
    comments,
    unsupported: uniqueUnsupported,
    complete: uniqueUnsupported.length === 0
  };
}

function collectBodyParagraphNodes(documentRoot, wordNamespace) {
  const body = descendants(documentRoot, 'body', wordNamespace)[0];
  if (!body) throw new Error('The Word document does not contain a document body.');
  const output = [];
  const walk = node => {
    for (const child of node.children || []) {
      if (child.namespaceUri !== wordNamespace) continue;
      if (child.localName === 'p') output.push(child);
      else if (child.localName === 'tbl' || child.localName === 'tr' || child.localName === 'tc' || child.localName === 'body') walk(child);
    }
  };
  walk(body);
  return output;
}

function parseCommentsXmlState(xml, wordNamespace) {
  const nodes = scanXml(xml, 'Word comments');
  const root = nodes.find(node => !node.parent);
  if (!root || root.localName !== 'comments' || root.namespaceUri !== wordNamespace) {
    throw new Error('The Word comments part has an unsupported root element or namespace.');
  }
  const comments = directChildren(root, 'comment', wordNamespace);
  const ids = new Set();
  let maximumId = -1;
  for (const comment of comments) {
    const id = attribute(comment, 'id');
    if (!/^(0|[1-9]\d{0,9})$/.test(id || '') || ids.has(id)) {
      throw new Error('The Word comments part contains an invalid or duplicate comment identifier.');
    }
    ids.add(id);
    maximumId = Math.max(maximumId, Number(id));
  }
  return { nodes, root, comments, ids, maximumId };
}

function validateExportComments(value) {
  if (!Array.isArray(value) || value.length > MAX_COMMENTS) {
    throw new Error('A DOCX export cannot contain more than ' + MAX_COMMENTS + ' comments.');
  }
  const seenSources = new Set();
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        !Number.isSafeInteger(item.paragraphIndex) || item.paragraphIndex < 0 || item.paragraphIndex > 100000 ||
        !Number.isSafeInteger(item.startOffset) || !Number.isSafeInteger(item.endOffset) ||
        item.startOffset < 0 || item.endOffset <= item.startOffset ||
        typeof item.quote !== 'string' || !item.quote ||
        item.quote.length > MAX_COMMENT_QUOTE_LENGTH ||
        item.endOffset - item.startOffset !== item.quote.length) {
      throw new Error('Word comment ' + (index + 1) + ' has an invalid text-range anchor.');
    }
    const author = cleanPlainText(item.author || 'Brightdesk', MAX_COMMENT_AUTHOR_LENGTH);
    const text = cleanPlainText(item.text, MAX_COMMENT_TEXT_LENGTH);
    const createdAt = normalizeCommentDate(item.createdAt) || new Date().toISOString();
    if (!author || !text) throw new Error('Word comment ' + (index + 1) + ' has invalid author or comment text.');
    let sourceCommentId = null;
    if (item.sourceCommentId !== undefined && item.sourceCommentId !== null) {
      sourceCommentId = String(item.sourceCommentId);
      if (!/^(0|[1-9]\d{0,9})$/.test(sourceCommentId) || seenSources.has(sourceCommentId)) {
        throw new Error('A DOCX export contains an invalid or duplicate source comment identifier.');
      }
      seenSources.add(sourceCommentId);
    }
    return {
      paragraphIndex: item.paragraphIndex,
      startOffset: item.startOffset,
      endOffset: item.endOffset,
      quote: item.quote,
      author,
      text,
      createdAt,
      sourceCommentId
    };
  });
}

function commentBodyXml(comment, wordPrefix) {
  const p = wordPrefix ? wordPrefix + ':p' : 'p';
  const r = wordPrefix ? wordPrefix + ':r' : 'r';
  const t = wordPrefix ? wordPrefix + ':t' : 't';
  const text = comment.text.split('\n').map(line =>
    '<' + p + '><' + r + '><' + t + ' xml:space="preserve">' + escapeXmlText(line) + '</' + t + '></' + r + '></' + p + '>'
  ).join('');
  return text || '<' + p + '/>';
}

function makeRunXml(documentXml, run, text) {
  const opening = documentXml.slice(run.start, run.startTagEnd);
  const closing = '</' + run.qName + '>';
  const textTag = run.prefix ? run.prefix + ':t' : 't';
  const property = run.children.find(child =>
    child.localName === 'rPr' && child.namespaceUri === run.namespaceUri
  );
  const propertyXml = property ? documentXml.slice(property.start, property.end) : '';
  return opening + propertyXml + '<' + textTag + ' xml:space="preserve">' +
    escapeXmlText(text) + '</' + textTag + '>' + closing;
}

function appendCommentMarkers(documentXml, bodyParagraphs, comments, wordNamespace) {
  const byParagraph = new Map();
  for (const comment of comments) {
    if (!byParagraph.has(comment.paragraphIndex)) byParagraph.set(comment.paragraphIndex, []);
    byParagraph.get(comment.paragraphIndex).push(comment);
  }

  const patches = [];
  for (const [paragraphIndex, paragraphComments] of byParagraph.entries()) {
    const paragraph = bodyParagraphs[paragraphIndex];
    if (!paragraph) throw new Error('A Word comment points to a paragraph that does not exist in the DOCX body.');
    if (paragraph.namespaceUri !== wordNamespace) {
      throw new Error('The target Word paragraph uses an unexpected namespace.');
    }

    const spans = [];
    const rawEvents = [];
    let currentText = '';
    let paragraphProperties = '';
    for (const child of paragraph.children) {
      if (child.namespaceUri !== wordNamespace) {
        throw new Error('The target Word paragraph contains an unsupported namespace.');
      }
      if (child.localName === 'pPr') {
        if (paragraphProperties) throw new Error('The target Word paragraph contains duplicate paragraph properties.');
        paragraphProperties = documentXml.slice(child.start, child.end);
        continue;
      }
      if (child.localName === 'commentRangeStart' || child.localName === 'commentRangeEnd' ||
          child.localName === 'bookmarkStart' || child.localName === 'bookmarkEnd') {
        rawEvents.push({
          position: currentText.length,
          start: child.start,
          xml: documentXml.slice(child.start, child.end),
          order: child.start
        });
        continue;
      }
      if (child.localName !== 'r') {
        throw new Error('The target Word paragraph contains unsupported structures and cannot receive a comment safely.');
      }

      const textNodes = child.children.filter(item => item.localName === 't' && item.namespaceUri === wordNamespace);
      const commentReferences = child.children.filter(item =>
        item.localName === 'commentReference' && item.namespaceUri === wordNamespace
      );
      const allowedChildren = child.children.every(item =>
        item.namespaceUri === wordNamespace && ['rPr', 't', 'commentReference'].includes(item.localName)
      );
      if (!allowedChildren || (textNodes.length && commentReferences.length) || textNodes.length > 1) {
        throw new Error('The target Word run contains unsupported inline content and cannot receive a comment safely.');
      }
      if (commentReferences.length) {
        rawEvents.push({
          position: currentText.length,
          start: child.start,
          xml: documentXml.slice(child.start, child.end),
          order: child.start
        });
        continue;
      }
      if (!textNodes.length) {
        const properties = child.children.filter(item => item.localName === 'rPr');
        if (properties.length || child.children.length === 0) {
          rawEvents.push({
            position: currentText.length,
            start: child.start,
            xml: documentXml.slice(child.start, child.end),
            order: child.start
          });
          continue;
        }
        throw new Error('The target Word run does not contain editable text.');
      }
      const textNode = textNodes[0];
      if (textNode.children.length) throw new Error('The target Word text contains unsupported nested markup.');
      const text = nodeText(documentXml, textNode);
      spans.push({ node: child, start: currentText.length, end: currentText.length + text.length });
      currentText += text;
    }

    for (const comment of paragraphComments) {
      if (currentText.slice(comment.startOffset, comment.endOffset) !== comment.quote) {
        throw new Error('The Word comment quote does not match the current paragraph text.');
      }
    }
    const sortedRanges = [...paragraphComments].sort((a, b) =>
      a.startOffset - b.startOffset || b.endOffset - a.endOffset
    );
    for (let index = 1; index < sortedRanges.length; index++) {
      if (sortedRanges[index].startOffset < sortedRanges[index - 1].endOffset &&
          sortedRanges[index].sourceCommentId !== sortedRanges[index - 1].sourceCommentId) {
        throw new Error('Overlapping Word comment anchors are not supported in this export.');
      }
    }

    const boundaries = new Set([0, currentText.length]);
    for (const comment of paragraphComments) {
      boundaries.add(comment.startOffset);
      boundaries.add(comment.endOffset);
    }
    for (const item of rawEvents) boundaries.add(item.position);
    const positions = [...boundaries].sort((a, b) => a - b);
    const output = [paragraphProperties];
    const appendText = (start, end) => {
      let offset = start;
      while (offset < end) {
        const span = spans.find(item => item.start <= offset && offset < item.end);
        if (!span) throw new Error('The Word comment anchor crosses an unsupported text boundary.');
        const chunkEnd = Math.min(end, span.end);
        output.push(makeRunXml(documentXml, span.node, currentText.slice(offset, chunkEnd)));
        offset = chunkEnd;
      }
    };
    const tag = name => paragraph.prefix ? paragraph.prefix + ':' + name : name;
    for (let index = 0; index < positions.length; index++) {
      const position = positions[index];
      const preserved = rawEvents.filter(item => item.position === position).sort((a, b) => a.order - b.order);
      for (const item of preserved) output.push(item.xml);

      const ending = paragraphComments.filter(item => item.endOffset === position)
        .sort((a, b) => b.startOffset - a.startOffset);
      for (const comment of ending) {
        output.push('<' + tag('commentRangeEnd') + ' ' + tag('id') + '="' +
          escapeXmlAttribute(comment.assignedId) + '"/>');
        output.push('<' + tag('r') + '><' + tag('commentReference') + ' ' + tag('id') + '="' +
          escapeXmlAttribute(comment.assignedId) + '"/></' + tag('r') + '>');
      }
      const starting = paragraphComments.filter(item => item.startOffset === position)
        .sort((a, b) => b.endOffset - a.endOffset);
      for (const comment of starting) {
        output.push('<' + tag('commentRangeStart') + ' ' + tag('id') + '="' +
          escapeXmlAttribute(comment.assignedId) + '"/>');
      }
      if (index < positions.length - 1) appendText(position, positions[index + 1]);
    }
    patches.push({
      start: paragraph.start,
      end: paragraph.end,
      value: documentXml.slice(paragraph.start, paragraph.startTagEnd) + output.join('') +
        '</' + paragraph.qName + '>'
    });
  }

  let result = documentXml;
  patches.sort((a, b) => b.start - a.start);
  for (const patch of patches) result = result.slice(0, patch.start) + patch.value + result.slice(patch.end);
  if (XMLValidator.validate(result) !== true) {
    throw new Error('The Word comment anchor update produced malformed document XML.');
  }
  return result;
}

async function applyDocxReviewComments(input, payload) {
  if (!Buffer.isBuffer(input) && !(input instanceof Uint8Array)) {
    throw new Error('A DOCX package buffer is required to export Word comments.');
  }
  const comments = validateExportComments(payload?.comments || []);
  const changedParagraphIndices = payload?.changedParagraphIndices === undefined ? [] : payload.changedParagraphIndices;
  if (!Array.isArray(changedParagraphIndices) || changedParagraphIndices.length > 100000 ||
      changedParagraphIndices.some(index => !Number.isSafeInteger(index) || index < 0 || index > 100000)) {
    throw new Error('The DOCX text-edit paragraph list is invalid.');
  }
  if (!comments.length && !changedParagraphIndices.length) {
    return { buffer: Buffer.from(input), addedCount: 0, updatedCount: 0, preservedPartCount: 0 };
  }
  const bytes = Buffer.from(input);
  let zip;
  try { zip = await JSZip.loadAsync(bytes); }
  catch { throw new Error('The DOCX package is not a valid ZIP archive.'); }
  const inventory = await inspectDocxOpcPackage(zip);
  const documentEntry = zip.file(inventory.mainDocumentPart);
  if (!documentEntry) throw new Error('The Word document main part is missing.');
  let documentXml = await documentEntry.async('string');
  if (Buffer.byteLength(documentXml, 'utf8') > MAX_DOCUMENT_XML_BYTES) {
    throw new Error('The Word document XML exceeds the safe comment-export limit.');
  }
  const documentNodes = scanXml(documentXml, 'Word document');
  const documentRoot = documentNodes.find(node => !node.parent);
  const wordNamespace = documentRoot?.namespaceUri;
  if (!documentRoot || documentRoot.localName !== 'document' ||
      ![WORDPROCESSING_NAMESPACE, STRICT_WORDPROCESSING_NAMESPACE].includes(wordNamespace)) {
    throw new Error('The Word document main part has an unsupported root element or namespace.');
  }
  const bodyParagraphs = collectBodyParagraphNodes(documentRoot, wordNamespace);

  const commentsRelationship = inventory.relationships.find(item =>
    item.sourcePart === inventory.mainDocumentPart && item.targetMode === 'Internal' &&
    item.type.endsWith(COMMENTS_RELATIONSHIP_SUFFIX)
  );
  let commentsPart = commentsRelationship?.targetPart || null;
  let commentsXml = '';
  if (commentsPart) {
    const commentsEntry = zip.file(commentsPart);
    if (!commentsEntry) throw new Error('The Word comments relationship points to a missing package part.');
    const size = commentsEntry._data?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_COMMENTS_XML_BYTES) {
      throw new Error('The Word comments XML exceeds the safe 2 MB export limit.');
    }
    commentsXml = await commentsEntry.async('string');
    if (Buffer.byteLength(commentsXml, 'utf8') > MAX_COMMENTS_XML_BYTES) {
      throw new Error('The Word comments XML exceeds the safe 2 MB export limit.');
    }
  }

  let commentState = null;
  if (commentsXml) commentState = parseCommentsXmlState(commentsXml, wordNamespace);
  else commentState = { nodes: [], root: null, comments: [], ids: new Set(), maximumId: -1 };

  const newCommentCount = comments.filter(item => item.sourceCommentId === null).length;
  if (commentState.comments.length + newCommentCount > MAX_COMMENTS) {
    throw new Error('The Word comments part would exceed the ' + MAX_COMMENTS + ' comment limit.');
  }
  const assigned = [];
  let nextId = commentState.maximumId + 1;
  for (const comment of comments) {
    if (comment.sourceCommentId !== null) {
      if (!commentState.ids.has(comment.sourceCommentId)) {
        throw new Error('A Word comment update refers to a source comment that is not present in the package.');
      }
      comment.assignedId = comment.sourceCommentId;
      assigned.push({ ...comment, updateExisting: true });
    } else {
      while (commentState.ids.has(String(nextId))) nextId++;
      comment.assignedId = String(nextId++);
      commentState.ids.add(comment.assignedId);
      assigned.push({ ...comment, updateExisting: false });
    }
  }

  const sourceIds = new Set(assigned.filter(item => item.updateExisting).map(item => item.sourceCommentId));
  const changedParagraphSet = new Set(changedParagraphIndices);
  for (const paragraphIndex of changedParagraphSet) {
    const paragraph = bodyParagraphs[paragraphIndex];
    if (!paragraph) throw new Error('A DOCX text edit points to a Word paragraph that no longer exists.');
    const untouchedMarkers = descendants(paragraph, 'commentRangeStart', wordNamespace)
      .concat(descendants(paragraph, 'commentRangeEnd', wordNamespace))
      .filter(marker => !sourceIds.has(attribute(marker, 'id')));
    if (untouchedMarkers.length) {
      throw new Error('A Word comment range in an edited paragraph cannot be safely re-anchored by Pages.');
    }
  }
  if (sourceIds.size) {
    const markerNodes = scanXml(documentXml, 'Word document').filter(node =>
      ['commentRangeStart', 'commentRangeEnd', 'commentReference'].includes(node.localName) &&
      node.namespaceUri === wordNamespace && sourceIds.has(attribute(node, 'id'))
    );
    if (markerNodes.length) {
      const patchMap = new Map();
      for (const node of markerNodes) {
        const referenceRun = node.localName === 'commentReference' && node.parent?.localName === 'r' &&
          node.parent.children.every(child => child === node || child.localName === 'rPr');
        const target = referenceRun ? node.parent : node;
        patchMap.set(target.start + ':' + target.end, { start: target.start, end: target.end });
      }
      const patches = [...patchMap.values()].sort((a, b) => b.start - a.start);
      for (const patch of patches) documentXml = documentXml.slice(0, patch.start) + documentXml.slice(patch.end);
    }
  }

  const newMarkerComments = assigned.map(item => ({
    ...item,
    sourceCommentId: item.sourceCommentId
  }));
  const updatedNodes = scanXml(documentXml, 'Word document');
  const updatedParagraphs = appendCommentMarkers(
    documentXml,
    collectBodyParagraphNodes(updatedNodes.find(node => !node.parent), wordNamespace),
    newMarkerComments,
    wordNamespace
  );
  documentXml = updatedParagraphs;

  const commentsPrefix = commentState.root ? (commentState.root.prefix || 'w') : 'w';
  const needsCommentsNamespaceDeclaration = Boolean(commentState.root && !commentState.root.prefix);
  const commentTag = commentsPrefix ? commentsPrefix + ':comment' : 'comment';
  let addedCount = 0;
  let updatedCount = 0;
  const commentPatches = [];
  for (const comment of assigned) {
    const existing = commentState.comments.find(node => attribute(node, 'id') === comment.assignedId);
    const body = commentBodyXml(comment, commentsPrefix);
    if (existing) {
      commentPatches.push({
        start: existing.contentStart,
        end: existing.contentEnd,
        value: body
      });
      updatedCount++;
    } else {
      const namespaceDeclaration = needsCommentsNamespaceDeclaration
        ? ' xmlns:' + commentsPrefix + '="' + wordNamespace + '"'
        : '';
      const commentXml = '<' + commentTag + namespaceDeclaration + ' ' + commentsPrefix + ':id="' + escapeXmlAttribute(comment.assignedId) +
        '" ' + commentsPrefix + ':author="' + escapeXmlAttribute(comment.author) +
        '" ' + commentsPrefix + ':date="' + escapeXmlAttribute(comment.createdAt) + '">' + body +
        '</' + commentTag + '>';
      commentPatches.push({
        start: commentState.root ? commentState.root.contentEnd : 0,
        end: commentState.root ? commentState.root.contentEnd : 0,
        value: commentXml
      });
      addedCount++;
    }
  }

  if (commentState.root) {
    commentPatches.sort((a, b) => b.start - a.start);
    for (const patch of commentPatches) {
      commentsXml = commentsXml.slice(0, patch.start) + patch.value + commentsXml.slice(patch.end);
    }
  } else {
    const root = commentsPrefix + ':comments';
    commentsXml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<' + root + ' xmlns:' + commentsPrefix + '="' + wordNamespace + '">' +
      commentPatches.map(item => item.value).join('') + '</' + root + '>';
    const commentsDirectory = inventory.mainDocumentPart.includes('/')
      ? inventory.mainDocumentPart.slice(0, inventory.mainDocumentPart.lastIndexOf('/') + 1)
      : '';
    commentsPart = commentsDirectory + 'comments.xml';
    let suffix = 2;
    while (zip.file(commentsPart)) commentsPart = commentsDirectory + 'comments-' + suffix++ + '.xml';
    await addCommentsRelationship(zip, inventory.mainDocumentPart, commentsPart, wordNamespace);
    await addCommentsContentType(zip, commentsPart);
  }

  if (XMLValidator.validate(commentsXml) !== true || XMLValidator.validate(documentXml) !== true) {
    throw new Error('The Word comments export produced malformed package XML.');
  }
  zip.file(inventory.mainDocumentPart, documentXml);
  zip.file(commentsPart, commentsXml);
  const output = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
  return {
    buffer: output,
    addedCount,
    updatedCount,
    preservedPartCount: Object.values(zip.files).filter(entry => entry && entry.dir !== true).length
  };
}

function relationshipPartName(mainPart) {
  const slash = mainPart.lastIndexOf('/');
  const directory = slash < 0 ? '' : mainPart.slice(0, slash + 1);
  const basename = slash < 0 ? mainPart : mainPart.slice(slash + 1);
  return directory + '_rels/' + basename + '.rels';
}

async function addCommentsRelationship(zip, mainPart, commentsPart, wordNamespace) {
  const relationshipPath = relationshipPartName(mainPart);
  const entry = zip.file(relationshipPath);
  if (!entry) throw new Error('The Word document relationships part is missing; a comments relationship cannot be added safely.');
  const xml = await entry.async('string');
  const nodes = scanXml(xml, 'Word document relationships');
  const root = nodes.find(node => !node.parent);
  const relNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
  if (!root || root.localName !== 'Relationships' || root.namespaceUri !== relNamespace) {
    throw new Error('The Word document relationships part has an unsupported root element.');
  }
  const ids = descendants(root, 'Relationship', relNamespace).map(node => attribute(node, 'Id'));
  let id = 'rIdBrightdeskComments';
  let suffix = 2;
  while (ids.includes(id)) id = 'rIdBrightdeskComments' + suffix++;
  const prefix = root.prefix;
  const relTag = prefix ? prefix + ':Relationship' : 'Relationship';
  const relId = prefix ? prefix + ':Id' : 'Id';
  const relType = prefix ? prefix + ':Type' : 'Type';
  const relTarget = prefix ? prefix + ':Target' : 'Target';
  const relation = '<' + relTag + ' ' + relId + '="' + id + '" ' + relType + '="' +
    officeRelationshipType(wordNamespace) + '" ' + relTarget + '="' + escapeXmlAttribute(relativePartTarget(mainPart, commentsPart)) + '"/>';
  const updated = xml.slice(0, root.contentEnd) + relation + xml.slice(root.contentEnd);
  if (XMLValidator.validate(updated) !== true) throw new Error('The Word comments relationship could not be added safely.');
  zip.file(relationshipPath, updated);
}

function officeRelationshipType(wordNamespace) {
  return wordNamespace === STRICT_WORDPROCESSING_NAMESPACE
    ? 'http://purl.oclc.org/ooxml/officeDocument/relationships/comments'
    : 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments';
}

function relativePartTarget(sourcePart, targetPart) {
  const sourceDirectory = sourcePart.includes('/') ? sourcePart.slice(0, sourcePart.lastIndexOf('/') + 1) : '';
  const sourceSegments = sourceDirectory.split('/').filter(Boolean);
  const targetSegments = targetPart.split('/').filter(Boolean);
  let shared = 0;
  while (shared < sourceSegments.length && shared < targetSegments.length &&
         sourceSegments[shared] === targetSegments[shared]) shared++;
  return [...sourceSegments.slice(shared).map(() => '..'), ...targetSegments.slice(shared)].join('/');
}

async function addCommentsContentType(zip, commentsPart) {
  const entry = zip.file('[Content_Types].xml');
  if (!entry) throw new Error('The Office Open XML content-types part is missing.');
  const xml = await entry.async('string');
  const nodes = scanXml(xml, 'Office Open XML content types');
  const root = nodes.find(node => !node.parent);
  const namespace = 'http://schemas.openxmlformats.org/package/2006/content-types';
  if (!root || root.localName !== 'Types' || root.namespaceUri !== namespace) {
    throw new Error('The Office Open XML content-types part has an unsupported root element.');
  }
  const partName = '/' + commentsPart;
  if (directChildren(root, 'Override', namespace).some(node => attribute(node, 'PartName') === partName)) return;
  const prefix = root.prefix;
  const tag = prefix ? prefix + ':Override' : 'Override';
  const partAttr = prefix ? prefix + ':PartName' : 'PartName';
  const typeAttr = prefix ? prefix + ':ContentType' : 'ContentType';
  const override = '<' + tag + ' ' + partAttr + '="' + escapeXmlAttribute(partName) +
    '" ' + typeAttr + '="' + COMMENTS_CONTENT_TYPE + '"/>';
  const updated = xml.slice(0, root.contentEnd) + override + xml.slice(root.contentEnd);
  if (XMLValidator.validate(updated) !== true) throw new Error('The Word comments content type could not be added safely.');
  zip.file('[Content_Types].xml', updated);
}

module.exports = {
  MAX_COMMENTS_XML_BYTES,
  MAX_COMMENTS,
  MAX_COMMENT_TEXT_LENGTH,
  MAX_COMMENT_QUOTE_LENGTH,
  readDocxReviewComments,
  applyDocxReviewComments
};
