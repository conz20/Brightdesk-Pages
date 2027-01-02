'use strict';

const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const { assertDocxZipEntryCount } = require('./docx-zip-preflight');
const { inspectDocxOpcPackage } = require('./docx-opc-inventory');
const {
  assertXmlDepth,
  readWordprocessingDocument,
  MAX_WORDPROCESSING_DOCUMENT_XML_BYTES
} = require('./docx-wordprocessing-model');

const MAX_DOCX_TEXT_EDITS = 2_000;
const MAX_DOCX_TEXT_EDIT_BYTES = 1024 * 1024;
const MAX_DOCX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_DOCX_PACKAGE_ENTRIES = 20_000;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function localName(qName) {
  return String(qName).split(':').pop();
}

function prefixOf(qName) {
  const separator = String(qName).indexOf(':');
  return separator < 0 ? '' : String(qName).slice(0, separator);
}

function assertValidXmlText(value) {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    const valid = codePoint === 0x09 ||
      codePoint === 0x0a ||
      codePoint === 0x0d ||
      (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
      (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
      (codePoint >= 0x10000 && codePoint <= 0x10ffff);
    if (!valid) {
      throw new Error('A DOCX text edit contains a character that is not valid XML text.');
    }
  }
}

function validateEdits(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('A DOCX text transaction must include at least one text edit.');
  }
  if (value.length > MAX_DOCX_TEXT_EDITS) {
    throw new Error(`A DOCX text transaction cannot contain more than ${MAX_DOCX_TEXT_EDITS} edits.`);
  }

  const seen = new Set();
  let totalBytes = 0;
  return value.map((edit, index) => {
    if (!isPlainObject(edit) ||
        !Number.isSafeInteger(edit.paragraphIndex) || edit.paragraphIndex < 0 ||
        !Number.isSafeInteger(edit.runIndex) || edit.runIndex < 0 ||
        typeof edit.expectedText !== 'string' ||
        typeof edit.text !== 'string') {
      throw new Error(`DOCX text edit ${index + 1} has an invalid shape.`);
    }

    const key = `${edit.paragraphIndex}:${edit.runIndex}`;
    if (seen.has(key)) {
      throw new Error('A DOCX text transaction contains a duplicate run edit target.');
    }
    seen.add(key);

    const expectedBytes = Buffer.byteLength(edit.expectedText, 'utf8');
    const replacementBytes = Buffer.byteLength(edit.text, 'utf8');
    if (expectedBytes > MAX_DOCX_TEXT_EDIT_BYTES || replacementBytes > MAX_DOCX_TEXT_EDIT_BYTES) {
      throw new Error('A DOCX text edit exceeds the 1 MB per-run limit.');
    }
    totalBytes += expectedBytes + replacementBytes;
    if (totalBytes > MAX_WORDPROCESSING_DOCUMENT_XML_BYTES) {
      throw new Error('A DOCX text transaction exceeds the 10 MB total edit limit.');
    }
    assertValidXmlText(edit.text);
    if (/[\t\r\n]/u.test(edit.text)) {
      throw new Error('Tabs and line breaks require structural editing and are not supported by this text-only DOCX transaction.');
    }
    return {
      paragraphIndex: edit.paragraphIndex,
      runIndex: edit.runIndex,
      expectedText: edit.expectedText,
      text: edit.text
    };
  });
}

function findTagEnd(xml, start) {
  let quote = null;
  for (let index = start + 1; index < xml.length; index++) {
    const character = xml[index];
    if (quote) {
      if (character === quote) quote = null;
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      return index + 1;
    }
  }
  throw new Error('The Word document contains an unterminated XML tag.');
}

function parseStartTagAttributes(source, nameLength) {
  const attributes = [];
  const remainder = source.slice(nameLength);
  const pattern = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = pattern.exec(remainder)) !== null) {
    attributes.push([match[1], match[2] ?? match[3] ?? '']);
  }
  return attributes;
}

function namespaceBindingsFor(parent, qName, attributes) {
  let bindings = parent?.namespaces || new Map([['xml', 'http://www.w3.org/XML/1998/namespace']]);
  const namespaceDeclarations = attributes.filter(([name]) =>
    name === 'xmlns' || name.startsWith('xmlns:')
  );
  if (namespaceDeclarations.length) {
    bindings = new Map(bindings);
    for (const [name, value] of namespaceDeclarations) {
      const prefix = name === 'xmlns' ? '' : name.slice(6);
      bindings.set(prefix, value);
    }
  }
  return { bindings, namespaceUri: bindings.get(prefixOf(qName)) || null };
}

function scanXmlElements(xml) {
  const nodes = [];
  const stack = [];
  let offset = 0;

  while (offset < xml.length) {
    const start = xml.indexOf('<', offset);
    if (start < 0) break;

    if (xml.startsWith('<!--', start)) {
      const end = xml.indexOf('-->', start + 4);
      if (end < 0) throw new Error('The Word document contains an unterminated XML comment.');
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', start)) {
      const end = xml.indexOf(']]>', start + 9);
      if (end < 0) throw new Error('The Word document contains an unterminated CDATA section.');
      offset = end + 3;
      continue;
    }
    if (xml.startsWith('<?', start)) {
      const end = xml.indexOf('?>', start + 2);
      if (end < 0) throw new Error('The Word document contains an unterminated XML processing instruction.');
      offset = end + 2;
      continue;
    }
    if (xml.startsWith('<!', start)) {
      throw new Error('The Word document contains an unsupported XML declaration.');
    }

    const tagEnd = findTagEnd(xml, start);
    const inside = xml.slice(start + 1, tagEnd - 1).trim();
    if (inside.startsWith('/')) {
      const qName = inside.slice(1).trim();
      const node = stack.pop();
      if (!node || node.qName !== qName) {
        throw new Error('The Word document contains mismatched XML element names.');
      }
      node.contentEnd = start;
      node.end = tagEnd;
      node.selfClosing = false;
      offset = tagEnd;
      continue;
    }

    const selfClosing = /\/\s*$/.test(inside);
    const nameMatch = inside.match(/^([^\s/>]+)/);
    if (!nameMatch) throw new Error('The Word document contains an invalid XML element name.');
    const qName = nameMatch[1];
    const parent = stack.at(-1) || null;
    const attributes = parseStartTagAttributes(inside, qName.length);
    const namespaceInfo = namespaceBindingsFor(parent, qName, attributes);
    const node = {
      qName,
      localName: localName(qName),
      prefix: prefixOf(qName),
      namespaceUri: namespaceInfo.namespaceUri,
      namespaces: namespaceInfo.bindings,
      start,
      startTagEnd: tagEnd,
      contentStart: tagEnd,
      contentEnd: selfClosing ? tagEnd : null,
      end: selfClosing ? tagEnd : null,
      selfClosing,
      parent,
      children: []
    };
    if (node.parent) node.parent.children.push(node);
    nodes.push(node);

    if (!selfClosing) {
      stack.push(node);
      if (stack.length > 64) {
        throw new Error('The Word document exceeds the safe XML nesting limit for text editing.');
      }
    }
    offset = tagEnd;
  }

  if (stack.length) throw new Error('The Word document contains incomplete XML element content.');
  return nodes;
}

function xmlDecodeText(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const codePoint = lower.startsWith('#x')
      ? Number.parseInt(lower.slice(2), 16)
      : Number.parseInt(lower.slice(1), 10);
    if (!Number.isSafeInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
      throw new Error('The Word document contains an invalid XML character reference.');
    }
    return String.fromCodePoint(codePoint);
  });
}

function xmlEscapeText(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ensureSpacePreserve(startTag, required) {
  if (!required) return startTag;
  const existing = startTag.match(/\bxml:space\s*=\s*(["'])(.*?)\1/i);
  if (existing) {
    if (existing[2] === 'preserve') return startTag;
    return startTag.replace(existing[0], 'xml:space="preserve"');
  }

  const closing = /\/\s*>$/.test(startTag) ? '/>' : '>';
  return startTag.replace(/\/\s*>$|>$/, ` xml:space="preserve"${closing}`);
}

function nodeInnerText(xml, textNodes) {
  return textNodes.map(node => {
    if (node.children.length) {
      throw new Error('The target Word text node contains nested XML and cannot be edited safely.');
    }
    if (node.selfClosing) return '';
    const rawText = xml.slice(node.contentStart, node.contentEnd);
    if (rawText.includes('<')) {
      throw new Error('The target Word text node contains markup that cannot be edited safely.');
    }
    return xmlDecodeText(rawText);
  }).join('');
}

function paragraphIsEditable(paragraph, wordNamespace) {
  if (!paragraph.parent ||
      paragraph.parent.namespaceUri !== wordNamespace ||
      !['body', 'tc'].includes(paragraph.parent.localName)) {
    return false;
  }
  return paragraph.children.every(child =>
    child.namespaceUri === wordNamespace && ['pPr', 'r', 'proofErr', 'bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd'].includes(child.localName)
  );
}

function getEditableRun(paragraph, wordNamespace, runIndex) {
  const run = paragraph.children.filter(child =>
    child.namespaceUri === wordNamespace && child.localName === 'r'
  )[runIndex];
  if (!run) throw new Error('The DOCX text edit run index is out of range.');
  // Word leaves a note of where its last page ended. It holds no words.
  if (!run.children.every(child =>
    child.namespaceUri === wordNamespace && ['rPr', 't', 'lastRenderedPageBreak'].includes(child.localName)
  )) {
    throw new Error('The target Word run contains unsupported inline elements and cannot be edited safely.');
  }
  if (!run.children.some(child => child.namespaceUri === wordNamespace && child.localName === 't')) {
    throw new Error('The target Word run does not contain a text node that Pages can safely edit.');
  }
  return run;
}

function patchTextNode(xml, node, text, keepText) {
  let openingTag = xml.slice(node.start, node.startTagEnd);
  const closingTag = node.selfClosing ? `</${node.qName}>` : xml.slice(node.contentEnd, node.end);
  if (node.selfClosing) {
    openingTag = openingTag.replace(/\/\s*>$/, '>');
  }
  openingTag = ensureSpacePreserve(openingTag, keepText && (/^\s/u.test(text) || /\s$/u.test(text)));
  const replacement = keepText ? xmlEscapeText(text) : '';
  return {
    start: node.start,
    end: node.end,
    value: openingTag + replacement + closingTag
  };
}

async function validatePackageBuffer(input) {
  if (!Buffer.isBuffer(input) && !(input instanceof Uint8Array)) {
    throw new Error('A DOCX package buffer is required for a text transaction.');
  }
  const bytes = Buffer.from(input);
  assertDocxZipEntryCount(bytes);
  let zip;
  try { zip = await JSZip.loadAsync(bytes); }
  catch { throw new Error('The retained DOCX package is not a valid ZIP archive.'); }

  let uncompressedBytes = 0;
  const entries = Object.values(zip.files).filter(entry => entry && entry.dir !== true);
  for (const entry of entries) {
    const size = entry._data?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error('The retained DOCX package contains invalid uncompressed size metadata.');
    }
    uncompressedBytes += size;
    if (uncompressedBytes > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new Error('The retained DOCX package exceeds the 200 MB uncompressed size limit.');
    }
  }
  if (entries.length > MAX_DOCX_PACKAGE_ENTRIES) {
    throw new Error('The retained DOCX package exceeds the 20,000-part count limit.');
  }

  const inventory = await inspectDocxOpcPackage(zip);
  const model = await readWordprocessingDocument(zip, inventory);
  const documentEntry = zip.file(inventory.mainDocumentPart);
  if (!documentEntry) throw new Error('The retained DOCX package main document part is missing.');
  const documentXml = await documentEntry.async('string');
  if (Buffer.byteLength(documentXml, 'utf8') > MAX_WORDPROCESSING_DOCUMENT_XML_BYTES) {
    throw new Error('The Word document XML exceeds the safe text-edit limit.');
  }
  assertXmlDepth(documentXml, 'document');
  if (XMLValidator.validate(documentXml) !== true) {
    throw new Error('The Word document contains malformed XML and cannot be edited safely.');
  }
  return { bytes, zip, inventory, model, documentXml };
}

function findParagraphs(documentXml) {
  const nodes = scanXmlElements(documentXml);
  const documentRoot = nodes[0];
  if (!documentRoot || documentRoot.localName !== 'document' || !documentRoot.namespaceUri) {
    throw new Error('The Word document main part is missing its document root namespace.');
  }
  const wordNamespace = documentRoot.namespaceUri;
  return {
    wordNamespace,
    paragraphs: nodes.filter(node => node.localName === 'p' && node.namespaceUri === wordNamespace)
  };
}

/** The paragraphs of the document part, numbered as the edits of a transaction number them. */
async function openDocxParagraphs(input) {
  const { documentXml } = await validatePackageBuffer(input);
  return {
    ...findParagraphs(documentXml),
    textOf: textNodes => nodeInnerText(documentXml, textNodes),
    tagOf: node => documentXml.slice(node.start, node.startTagEnd),
    sourceOf: node => documentXml.slice(node.start, node.end)
  };
}

async function applyDocxTextTransaction(input, payload) {
  const edits = validateEdits(payload?.edits);
  const validated = await validatePackageBuffer(input);
  const { zip, inventory, model } = validated;
  const documentXml = validated.documentXml;
  const { wordNamespace, paragraphs } = findParagraphs(documentXml);

  const patches = [];
  const changedParagraphs = new Set();
  const usedTargets = new Set();

  for (const edit of edits) {
    const paragraph = paragraphs[edit.paragraphIndex];
    if (!paragraph) throw new Error('The DOCX text edit paragraph index is out of range.');
    if (!paragraphIsEditable(paragraph, wordNamespace)) {
      throw new Error('The target paragraph contains unsupported Word structures and is outside the supported direct paragraph run edit boundary.');
    }

    const run = getEditableRun(paragraph, wordNamespace, edit.runIndex);

    const targetKey = `${edit.paragraphIndex}:${edit.runIndex}`;
    if (usedTargets.has(targetKey)) throw new Error('A DOCX text transaction contains a duplicate run edit target.');
    usedTargets.add(targetKey);

    const textNodes = run.children.filter(child =>
      child.namespaceUri === wordNamespace && child.localName === 't'
    );
    const existingText = nodeInnerText(documentXml, textNodes);
    if (existingText !== edit.expectedText) {
      throw new Error('The target Word run changed since the edit transaction was prepared.');
    }
    if (existingText === edit.text) continue;

    textNodes.forEach((node, index) => {
      patches.push(patchTextNode(documentXml, node, index === 0 ? edit.text : '', index === 0));
    });
    changedParagraphs.add(edit.paragraphIndex);
  }

  if (!patches.length) {
    return {
      buffer: Buffer.from(validated.bytes),
      mainDocumentPart: inventory.mainDocumentPart,
      conformance: model.conformance,
      changedRunCount: 0,
      changedParagraphCount: 0,
      preservedPartCount: entriesExceptMain(zip, inventory.mainDocumentPart)
    };
  }

  let updatedXml = documentXml;
  patches.sort((a, b) => b.start - a.start);
  for (const patch of patches) {
    updatedXml = updatedXml.slice(0, patch.start) + patch.value + updatedXml.slice(patch.end);
  }
  if (XMLValidator.validate(updatedXml) !== true) {
    throw new Error('The Word text transaction produced invalid XML; no output package was created.');
  }
  assertXmlDepth(updatedXml, 'document');
  if (Buffer.byteLength(updatedXml, 'utf8') > MAX_WORDPROCESSING_DOCUMENT_XML_BYTES) {
    throw new Error('The edited Word document XML exceeds the safe text-edit limit.');
  }

  zip.file(inventory.mainDocumentPart, updatedXml);
  const output = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  return {
    buffer: output,
    mainDocumentPart: inventory.mainDocumentPart,
    conformance: model.conformance,
    changedRunCount: edits.filter(edit => {
      const paragraph = paragraphs[edit.paragraphIndex];
      const run = paragraph?.children.filter(child =>
        child.namespaceUri === wordNamespace && child.localName === 'r'
      )[edit.runIndex];
      return Boolean(run && nodeInnerText(documentXml, run.children.filter(child =>
        child.namespaceUri === wordNamespace && child.localName === 't'
      )) !== edit.text);
    }).length,
    changedParagraphCount: changedParagraphs.size,
    preservedPartCount: entriesExceptMain(zip, inventory.mainDocumentPart)
  };
}

function entriesExceptMain(zip, mainDocumentPart) {
  return Object.values(zip.files).filter(entry =>
    entry && entry.dir !== true && entry.name !== mainDocumentPart
  ).length;
}

module.exports = {
  MAX_DOCX_TEXT_EDITS,
  MAX_DOCX_TEXT_EDIT_BYTES,
  applyDocxTextTransaction,
  openDocxParagraphs
};
