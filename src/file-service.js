const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { TextDecoder } = require('node:util');
const appCatalog = require('./app-catalog');
const { writeWord } = require('./pages-word-writer');
const { createWordFontCarrier } = require('./word-fonts');
const { createWordComments } = require('./word-comments');
const { createWordPictures } = require('./word-pictures');
const { createWordPages, pageFromWord } = require('./word-page');
const { createWordSpacing } = require('./word-spacing');
const { createWordTables } = require('./word-tables');
const { notesFromWord, notesForWeb, runningFromWord } = require('./pages-running');
const { inspectDocxPackage, WARNING_MESSAGES } = require('./docx-package-inspection');
const { inspectDocxOpcPackage } = require('./docx-opc-inventory');
const { assertSafeDocxRelationships } = require('./docx-relationship-safety');
const { readWordprocessingDocument, validateWordprocessingModel } = require('./docx-wordprocessing-model');
const { wordprocessingModelToHtml } = require('./docx-wordprocessing-html');
const { assertDocxZipEntryCount } = require('./docx-zip-preflight');
const { applyDocxTextTransaction } = require('./docx-text-transaction');

const pagesFormats = require('./pages-formats');
const officePassword = require('./office-password');
const { factsFromWord } = require('./word-facts');
const MAX_PROJECT_BYTES = 50 * 1024 * 1024;
const MAX_WORDCRAFT_DOCX_EXPORT_BYTES = 50 * 1024 * 1024;
const MAX_WORDCRAFT_DOCX_CHUNK_BYTES = 256 * 1024;
const MAX_DOCUMENT_TEXT_BYTES = 10 * 1024 * 1024;
// The converter leaves underlining out unless asked. Pages has three heading levels, so deeper ones become the third.
const WORD_LOOKS = ['u => u', ...[4, 5, 6].map(level => `p[style-name='heading ${level}'] => h3:fresh`)];
const MAX_DOCX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024;
const MAX_SHEET_CELLS = 250_000;
const MAX_SLIDES = 2_000;
const KNOWN_APP_IDS = new Set(appCatalog.map(app => app.id));
const EXCLUDED_APP_IDS = new Set(['teams', 'outlook', 'onedrive']);

/*
 * Load format-specific libraries only when the corresponding format is used.
 * This keeps lightweight project/CSV operations and unit tests usable before
 * the full desktop dependency set has been installed. Every package remains
 * declared in package.json for normal application installs and release builds.
 */

function decodeUtf8(buffer, errorMessage) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
  } catch {
    throw new Error(errorMessage);
  }
}

function assertDocumentTextLimit(byteLength) {
  if (byteLength > MAX_DOCUMENT_TEXT_BYTES) {
    throw new Error('The imported document exceeds the 10 MB text limit.');
  }
}

function assertSafeDocxEntryNames(zip) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('This DOCX file is not a valid Office Open XML package.');
  }

  for (const entry of Object.values(zip.files)) {
    if (!entry || typeof entry.name !== 'string') {
      throw new Error('The DOCX package contains an invalid package part name.');
    }

    const name = entry.name;
    const originalName = entry.unsafeOriginalName;
    const segments = name.split('/');
    const hasInvalidSegment = segments.some(
      (segment, index) => segment === '.' || segment === '..' || (segment === '' && !(entry.dir === true && index === segments.length - 1))
    );

    if (
      !name ||
      (typeof originalName === 'string' && originalName !== name) ||
      name.startsWith('/') ||
      name.startsWith('\\') ||
      name.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(name) ||
      hasInvalidSegment
    ) {
      throw new Error('The DOCX package contains an unsafe package part path.');
    }
  }

  return true;
}

function assertDocxPackageSize(zip) {
  if (!zip || !zip.files || typeof zip.files !== 'object') {
    throw new Error('This DOCX file is not a valid Office Open XML package.');
  }
  let totalUncompressedBytes = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const size = entry._data?.uncompressedSize;
    if (!Number.isSafeInteger(size) || size < 0) {
      throw new Error('The DOCX package contains invalid uncompressed size metadata.');
    }
    totalUncompressedBytes += size;
    if (totalUncompressedBytes > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new Error('The DOCX package exceeds the 200 MB uncompressed size limit.');
    }
  }
  return totalUncompressedBytes;
}

function assertSheetDimensions(rowCount, columnCount) {
  if (!Number.isSafeInteger(rowCount) || !Number.isSafeInteger(columnCount) || rowCount < 0 || columnCount < 0) {
    throw new Error('The imported spreadsheet has invalid worksheet dimensions.');
  }
  const boundedRows = Math.max(1, rowCount);
  const boundedColumns = Math.max(1, columnCount);
  if (boundedRows > Math.floor(MAX_SHEET_CELLS / boundedColumns)) {
    throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
  }
}

function assertSheetCellLimit(rows) {
  let cellCount = 0;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    cellCount += row.length;
    if (cellCount > MAX_SHEET_CELLS) {
      throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
    }
  }
}

function assertPresentationSlideLimit(slideCount) {
  if (slideCount > MAX_SLIDES) {
    throw new Error('The imported presentation exceeds the 2,000-slide limit.');
  }
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateProject(project) {
  if (!isPlainObject(project)) throw new Error('This Brightdesk project is not a valid project object.');
  if (project.docs !== undefined && !isPlainObject(project.docs)) throw new Error('This Brightdesk project has an invalid document collection.');
  const docs = project.docs || {};
  for (const [appId, doc] of Object.entries(docs)) {
    if (EXCLUDED_APP_IDS.has(appId) || !KNOWN_APP_IDS.has(appId)) throw new Error(`This project contains an unsupported app module: ${appId}.`);
    if (!isPlainObject(doc)) throw new Error(`The ${appId} document is not valid.`);
    if (doc.title !== undefined && (typeof doc.title !== 'string' || Buffer.byteLength(doc.title, 'utf8') > 1000)) {
      throw new Error(`The ${appId} document has an invalid title.`);
    }
    if (appId === 'pages' && doc.html !== undefined && (typeof doc.html !== 'string' || Buffer.byteLength(doc.html, 'utf8') > MAX_DOCUMENT_TEXT_BYTES)) {
      throw new Error('The Brightdesk Pages document content is invalid or exceeds the 10 MB limit.');
    }
    if (appId === 'pages') {
      if (doc.docxSourceModel !== undefined) validateWordprocessingModel(doc.docxSourceModel);
      const hasSourceId = doc.docxSourceId !== undefined;
      const hasFingerprint = doc.docxSourceFingerprint !== undefined;
      const hasLayoutFingerprint = doc.docxSourceLayoutFingerprint !== undefined;
      if (
        hasSourceId !== hasFingerprint ||
        (hasSourceId && (typeof doc.docxSourceId !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceId))) ||
        (hasFingerprint && (typeof doc.docxSourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceFingerprint))) ||
        (hasLayoutFingerprint &&
          (!hasSourceId || !hasFingerprint || typeof doc.docxSourceLayoutFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceLayoutFingerprint)))
      ) {
        throw new Error('The Brightdesk Pages document has invalid retained DOCX package metadata.');
      }
    }
    if (appId === 'notes' && doc.text !== undefined && (typeof doc.text !== 'string' || Buffer.byteLength(doc.text, 'utf8') > MAX_DOCUMENT_TEXT_BYTES)) {
      throw new Error('The Brightdesk Notes content is invalid or exceeds the 10 MB limit.');
    }
    if (appId === 'sheets' && doc.cells !== undefined) {
      if (!Array.isArray(doc.cells)) throw new Error('The Brightdesk Sheets workbook has an invalid cell grid.');
      let cellCount = 0;
      for (const row of doc.cells) {
        if (!Array.isArray(row)) throw new Error('The Brightdesk Sheets workbook contains an invalid row.');
        cellCount += row.length;
        if (cellCount > MAX_SHEET_CELLS) throw new Error('The Brightdesk Sheets workbook exceeds the 250,000-cell project limit.');
        if (row.some(cell => cell !== null && !['string', 'number', 'boolean'].includes(typeof cell))) {
          throw new Error('The Brightdesk Sheets workbook contains an unsupported cell value.');
        }
      }
    }
    if (appId === 'slides' && doc.slides !== undefined) {
      if (!Array.isArray(doc.slides) || doc.slides.length > MAX_SLIDES) throw new Error('The Brightdesk Decks presentation has an invalid slide collection.');
      for (const slide of doc.slides) {
        if (
          !isPlainObject(slide) ||
          (slide.title !== undefined && typeof slide.title !== 'string') ||
          (slide.body !== undefined && typeof slide.body !== 'string')
        ) {
          throw new Error('The Brightdesk Decks presentation contains an invalid slide.');
        }
      }
      if (doc.current !== undefined && (!Number.isInteger(doc.current) || doc.current < 0 || (doc.slides.length && doc.current >= doc.slides.length))) {
        throw new Error('The Brightdesk Decks presentation has an invalid selected slide.');
      }
    }
  }
  let serialized;
  try {
    serialized = JSON.stringify(project);
  } catch {
    throw new Error('This Brightdesk project cannot be saved as JSON.');
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PROJECT_BYTES) throw new Error('This Brightdesk project exceeds the 50 MB size limit.');
  return project;
}

function cleanFileName(value) {
  return (
    String(value || 'Brightdesk file')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .slice(0, 120) || 'Brightdesk file'
  );
}
function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [],
    cell = '',
    quoted = false,
    quoteClosed = false,
    fieldStarted = false,
    cellCount = 0;
  const pushCell = () => {
    cellCount++;
    if (cellCount > MAX_SHEET_CELLS) {
      throw new Error('The imported spreadsheet exceeds the 250,000-cell limit.');
    }
    row.push(cell);
    cell = '';
    quoteClosed = false;
    fieldStarted = false;
  };
  const rejectMalformedQuotes = () => {
    throw new Error('This delimited file contains invalid quotation marks.');
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isNewline = ch === '\n' || ch === '\r';

    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else cell += ch;
      continue;
    }

    if (quoteClosed) {
      if (ch === delimiter) {
        pushCell();
        continue;
      }
      if (isNewline) {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        pushCell();
        rows.push(row);
        row = [];
        continue;
      }
      rejectMalformedQuotes();
    }

    if (ch === '"') {
      if (fieldStarted) rejectMalformedQuotes();
      quoted = true;
      fieldStarted = true;
    } else if (ch === delimiter) {
      pushCell();
    } else if (isNewline) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushCell();
      rows.push(row);
      row = [];
    } else {
      cell += ch;
      fieldStarted = true;
    }
  }

  if (quoted) rejectMalformedQuotes();
  if (fieldStarted || row.length) {
    pushCell();
    rows.push(row);
  }
  return rows;
}
function parseCsv(text) {
  return parseDelimited(text, ',');
}
function parseTsv(text) {
  return parseDelimited(text, '\t');
}
function ensureExtension(filePath, defaultExtension) {
  const extension = String(defaultExtension || '').replace(/^\./, '');
  if (!extension) return filePath;
  const currentExtension = path.extname(filePath);
  if (currentExtension && currentExtension !== '.') return filePath;
  const basePath = currentExtension === '.' ? filePath.slice(0, -1) : filePath;
  return `${basePath}.${extension}`;
}

function collectXmlText(value, output = []) {
  if (Array.isArray(value)) value.forEach(item => collectXmlText(item, output));
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'a:t' || key === 't') {
        if (Array.isArray(child)) child.forEach(v => output.push(String(v)));
        else if (child !== undefined && typeof child !== 'object') output.push(String(child));
      } else collectXmlText(child, output);
    }
  }
  return output;
}
async function openOfficeFile(filePath, options = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = await fs.stat(filePath);
  if (stat.size > 50 * 1024 * 1024) throw new Error('This file is over the 50 MB import limit.');
  let buffer = await fs.readFile(filePath);
  if (officePassword.isLocked(buffer)) {
    buffer = officePassword.unlock(buffer, options.password);
    // A copy without the password must not stay on this computer.
    options = {};
  }
  if (ext === '.doc' || ext === '.dot') {
    const { html, warnings } = require('./old-word-file').readOldWord(buffer);
    return { kind: 'pages', title: path.basename(filePath, path.extname(filePath)), html, importWarnings: warnings };
  }
  if (ext === '.tex') {
    assertDocumentTextLimit(buffer.byteLength);
    const { warnings, title, ...made } = require('./pages-latex').fromLatex(decodeUtf8(buffer, 'This LaTeX file is not valid UTF-8 text.'));
    return { kind: 'pages', title: title || path.basename(filePath, path.extname(filePath)), ...made, importWarnings: warnings };
  }
  if (ext === '.docx') {
    assertDocxZipEntryCount(buffer);
    const JSZip = require('jszip');
    let zip;
    try {
      zip = await JSZip.loadAsync(buffer);
    } catch {
      throw new Error('This DOCX file is not a valid Office Open XML package.');
    }
    assertSafeDocxEntryNames(zip);
    assertDocxPackageSize(zip);
    if (!zip.file('[Content_Types].xml')) {
      throw new Error('This DOCX file is missing required Office Open XML package parts.');
    }
    // Validate untrusted relationship targets before reporting missing package
    // parts so an unsafe target cannot be hidden by an otherwise incomplete ZIP.
    await assertSafeDocxRelationships(zip);
    if (!zip.file('_rels/.rels')) {
      throw new Error('This DOCX file is missing required Office Open XML package parts.');
    }
    const inventory = await inspectDocxOpcPackage(zip);
    let docxSourceModel = null;
    let unsafeDocx = false;
    try {
      docxSourceModel = await readWordprocessingDocument(zip, inventory);
    } catch (error) {
      unsafeDocx = error.code === 'DOCX_UNSAFE_XML';
      // Structured source extraction is an additive read-only capability.
      // The existing HTML conversion remains available if a feature is not yet modelled.
    }
    const inspection = await inspectDocxPackage(zip, {
      mainDocumentPart: inventory.mainDocumentPart
    });
    const importWarnings = inspection.warnings.map(item => item.message).filter(Boolean);
    let html = null;
    let pictures = [];
    let conversionMessages = [];

    // Mammoth's converter expects the conventional /word/document.xml path and
    // Transitional markup. Strict files and valid packages with a different
    // main-part location use Pages' explicit, escaped source-model projection.
    const canUseMammoth = inventory.mainDocumentPart === 'word/document.xml' && docxSourceModel?.conformance === 'transitional';
    if (canUseMammoth) {
      try {
        const mammoth = require('mammoth');
        const fonts = createWordFontCarrier(docxSourceModel);
        const wordPages = createWordPages(docxSourceModel);
        const wordSpacing = createWordSpacing(docxSourceModel);
        const wordTables = createWordTables(docxSourceModel);
        const documentXml = await zip.file('word/document.xml').async('string');
        const wordPictures = createWordPictures(documentXml);
        const wordComments = await createWordComments(async name => (await zip.file(name)?.async('string')) ?? null, documentXml);
        let source = buffer;
        if (wordComments) {
          const marked = await JSZip.loadAsync(buffer);
          marked.file('word/document.xml', wordComments.documentXml);
          source = await marked.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
        }
        const result = await mammoth.convertToHtml(
          { buffer: source },
          {
            includeEmbeddedStyleMap: false,
            ...fonts.options,
            styleMap: [...fonts.options.styleMap, ...WORD_LOOKS, ...wordPages.styleMap],
            convertImage: mammoth.images.imgElement(wordPictures.convert),
            transformDocument: document => {
              const styled = fonts.options.transformDocument(document);
              wordPictures.match(styled);
              return wordPages.transformDocument(wordSpacing.transformDocument(wordTables.transformDocument(styled)));
            }
          }
        );
        html = wordPages.finish(fonts.finish(notesFromWord(result.value), MAX_DOCUMENT_TEXT_BYTES));
        html = wordTables.finish(wordSpacing.finish(html, MAX_DOCUMENT_TEXT_BYTES));
        if (wordComments) {
          const commented = wordComments.finish(html, MAX_DOCUMENT_TEXT_BYTES);
          html = commented.html;
          const notShown = importWarnings.indexOf(WARNING_MESSAGES.comments);
          if (commented.complete && notShown >= 0) importWarnings.splice(notShown, 1);
        }
        pictures = wordPictures.large;
        if (result.messages.some(item => /^Unrecognised (?:paragraph|run|table) style/.test(item.message)))
          conversionMessages = ['Some Word styles look different in Pages.'];
      } catch (error) {
        if (!docxSourceModel) throw new Error(`This DOCX file could not be converted: ${error.message}`);
        importWarnings.push(
          'Pages used its structured Word source projection because the HTML conversion engine could not read this file. Some advanced layout, numbering and visual features are shown as a simplified preview; the original package is retained separately.'
        );
      }
    } else if (docxSourceModel) {
      importWarnings.push(
        docxSourceModel.conformance === 'strict'
          ? 'This is a Strict OOXML document. Pages built a simplified local preview from its structured source model; advanced drawing, layout, field and numbering presentation is not yet fully rendered.'
          : 'This document uses a non-standard main document part location. Pages built a simplified local preview from its structured source model.'
      );
    }

    if (!html && !docxSourceModel && !unsafeDocx && typeof options.readDocxAnotherWay === 'function') {
      try {
        html = await options.readDocxAnotherWay(buffer, path.basename(filePath, ext));
        importWarnings.push(
          'Pages used a simpler way to read this Word file. Pictures and some of its layout may be missing. The original file has not been changed.'
        );
      } catch (error) {
        console.warn('The Rust Word import was not used.', error.message);
      }
    }
    if (!html) {
      if (!docxSourceModel) {
        throw new Error('Pages could not build a structured preview for this DOCX package. The document has not been edited or changed.');
      }
      html = wordprocessingModelToHtml(docxSourceModel);
    }
    assertDocumentTextLimit(Buffer.byteLength(html, 'utf8'));
    importWarnings.push(...conversionMessages);
    if (!docxSourceModel) {
      importWarnings.push(
        'Pages could not build a structured Word source model for every element in this document. The original package remains the preservation reference; unsupported editing is not enabled.'
      );
    }
    let running = null;
    let facts = null;
    try {
      const parts = await require('jszip').loadAsync(buffer);
      const read = async name => {
        const entry = parts.file(name);
        return entry && (entry._data?.uncompressedSize || 0) <= MAX_DOCUMENT_TEXT_BYTES ? entry.async('string') : null;
      };
      facts = await factsFromWord(read);
      running = await runningFromWord(read);
    } catch {
      importWarnings.push('The header and footer of this Word file could not be read.');
    }
    const page = pageFromWord(docxSourceModel);
    let docxSourceId;
    if (typeof options.retainDocxPackage === 'function') {
      try {
        docxSourceId = await options.retainDocxPackage(buffer);
      } catch {
        importWarnings.push(
          'The original DOCX package could not be retained locally. The document is still available, but later DOCX export will use conversion and may lose unsupported Word content.'
        );
      }
    }
    if (docxSourceId && docxSourceModel && typeof options.retainDocxModel === 'function') {
      try {
        await options.retainDocxModel(docxSourceId, docxSourceModel);
      } catch {
        importWarnings.push(
          'Pages could not retain its structured Word source model locally. The original DOCX package is still preserved; the model can be rebuilt when the file is imported again.'
        );
      }
    }
    return {
      kind: 'pages',
      title: path.basename(filePath, ext),
      html,
      importWarnings: importWarnings.slice(0, 20),
      docxLossReport: inspection.lossReport,
      ...(pictures.length ? { pictures } : {}),
      ...(page ? { page } : {}),
      ...(running ? { running } : {}),
      ...(facts ? { extras: facts } : {}),
      ...(docxSourceId ? { docxSourceId } : {})
    };
  }
  if (ext === '.xlsx' || ext === '.xlsm') {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return { kind: 'sheets', title: path.basename(filePath, ext), cells: [[]] };
    assertSheetDimensions(sheet.rowCount, sheet.columnCount);
    const rows = [];
    sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      rows[rowNumber - 1] = [];
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        rows[rowNumber - 1][colNumber - 1] = cell.formula ? `=${cell.formula}` : (cell.value?.result ?? cell.value ?? '');
      });
    });
    assertSheetCellLimit(rows);
    return { kind: 'sheets', title: path.basename(filePath, ext), cells: rows };
  }
  if (ext === '.csv' || ext === '.tsv') {
    const text = decodeUtf8(buffer, 'This imported file is not valid UTF-8 text.').replace(/^\uFEFF/, '');
    const rows = ext === '.tsv' ? parseTsv(text) : parseCsv(text);
    assertSheetCellLimit(rows);
    return { kind: 'sheets', title: path.basename(filePath, ext), cells: rows };
  }
  if (ext === '.pptx') {
    const JSZip = require('jszip');
    const { XMLParser } = require('fast-xml-parser');
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.values(zip.files).filter(entry => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
    const totalSlideBytes = slideEntries.reduce((total, entry) => total + (entry._data?.uncompressedSize || 0), 0);
    if (totalSlideBytes > 50 * 1024 * 1024) throw new Error('The presentation contains too much uncompressed slide XML to import safely.');
    const names = Object.keys(zip.files)
      .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
    assertPresentationSlideLimit(names.length);
    const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: false });
    const slides = [];
    for (const name of names) {
      const xml = await zip.files[name].async('string');
      const texts = collectXmlText(parser.parse(xml)).filter(Boolean);
      slides.push({ title: texts[0] || `Slide ${slides.length + 1}`, body: texts.slice(1).join('\n') });
    }
    return { kind: 'slides', title: path.basename(filePath, ext), slides: slides.length ? slides : [{ title: 'Imported presentation', body: '' }] };
  }
  if (ext === '.txt' || ext === '.md' || ext === '.html') {
    assertDocumentTextLimit(buffer.byteLength);
    const title = path.basename(filePath, path.extname(filePath));
    const problem = 'This imported file is not valid UTF-8 text.';
    if (options.product === 'pages' && ext !== '.html') {
      const plainText = require('./plain-text-file');
      const words = plainText.readText(buffer);
      if (words === null) throw new Error(problem);
      const html = await (ext === '.md' ? require('./markdown-file') : plainText).toHtml(words);
      assertDocumentTextLimit(Buffer.byteLength(html, 'utf8'));
      return { kind: 'pages', title, html };
    }
    const text = decodeUtf8(buffer, problem);
    return { kind: ext === '.txt' ? 'notes' : 'pages', title, text, html: ext === '.html' ? text : undefined };
  }
  if (ext === '.bdesk') {
    const jsonText = decodeUtf8(buffer, 'This Brightdesk project file is not valid UTF-8 JSON.');
    let project;
    try {
      project = JSON.parse(jsonText);
    } catch {
      throw new Error('This Brightdesk project file is not valid JSON.');
    }
    return validateProject(project);
  }
  throw new Error(`Brightdesk cannot open ${ext || 'this file type'} yet. Supported: DOCX, DOC, XLSX, CSV, PPTX, TXT, MD, HTML, TEX and BDESK.`);
}
function htmlToBlocks(html) {
  const stripped = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n');
  const noTags = stripped
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
  return noTags
    .split(/\n+/)
    .map(text => text.trim())
    .filter(Boolean);
}
// A save or export replaces the old file only with a complete new one (OF-005). The new contents go
// to a new file beside it, are flushed to the disk, and only then take the old file's name. If the
// program, the disk or the computer stops at any point before that, the old file is still whole and
// the unfinished copy is removed. `io` exists so tests can stop the save at each step.
async function writeFileSafely(filePath, contents, io = fs) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) throw new Error('A file can only be saved to a full path.');
  const data = typeof contents === 'string' ? Buffer.from(contents, 'utf8') : contents;
  if (!Buffer.isBuffer(data) && !(data instanceof Uint8Array)) throw new Error('Only text or bytes can be saved.');
  const partial = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.part`);
  let handle;
  try {
    handle = await io.open(partial, 'wx', 0o666);
    let offset = 0;
    while (offset < data.length) {
      const { bytesWritten } = await handle.write(data, offset, data.length - offset, null);
      if (!bytesWritten) throw new Error('The file could not be written completely.');
      offset += bytesWritten;
    }
    await handle.sync();
    await handle.close();
    handle = null;
    await io.rename(partial, filePath);
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await io.rm(partial, { force: true }).catch(() => {});
    throw error;
  }
  // Make the new name itself last. Not every system can open a folder for this, and the file is
  // already complete, so a failure here is not a failed save.
  let folder;
  try {
    folder = await io.open(path.dirname(filePath), 'r');
    await folder.sync();
  } catch {
    // Windows cannot flush a folder; the rename is already done.
  } finally {
    if (folder) await folder.close().catch(() => {});
  }
}
async function exportOfficeFile(payload, filePath, options = {}) {
  const kind = payload.kind;
  const ext = path.extname(filePath).toLowerCase();
  const { password } = options;
  if (password && !['.bdesk', '.docx'].includes(ext)) throw new Error('Only Word files and Brightdesk files can have a password.');
  // The old file is replaced only by a complete new one. With a password, only the locked file is ever written to the disk.
  const put = contents => writeFileSafely(filePath, password ? officePassword.lock(Buffer.from(contents), password) : contents);
  if (ext === '.bdesk') {
    const project = validateProject(payload.project);
    await put(JSON.stringify(project, null, 2));
    return;
  }
  if (kind === 'pages' && ext === '.docx' && payload.wordcraftDocxBase64 !== undefined) {
    const encoded = payload.wordcraftDocxBase64;
    if (typeof encoded !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      throw new Error('The WordCraft DOCX export is not valid base64.');
    }
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length < 4 || bytes.length > 700 * 1024 || bytes.toString('base64') !== encoded || !bytes.subarray(0, 2).equals(Buffer.from('PK'))) {
      throw new Error('The WordCraft DOCX export is invalid or exceeds the 700 KB first-pass limit.');
    }
    await put(bytes);
    return { exportedWordCraftDocx: true, bytes: bytes.length };
  }
  if (kind === 'pages' && ext === '.docx') {
    if (payload.docxTextEdits !== undefined) {
      if (
        !Array.isArray(payload.docxTextEdits) ||
        payload.docxTextEdits.length === 0 ||
        typeof payload.docxSourceId !== 'string' ||
        payload.docxSourceUnchanged !== false ||
        payload.docxSourceLayoutUnchanged !== true
      ) {
        throw new Error('A DOCX text transaction requires a verified source package, one or more edits and an unchanged layout baseline.');
      }
      if (!options.docxPackageStore || typeof options.docxPackageStore.read !== 'function') {
        throw new Error('The retained original DOCX package is not available for safe text editing.');
      }
      let originalPackage;
      try {
        originalPackage = await options.docxPackageStore.read(payload.docxSourceId);
      } catch (error) {
        error.code = 'DOCX_TEXT_TRANSACTION_REJECTED';
        throw error;
      }
      let transaction;
      try {
        transaction = await applyDocxTextTransaction(originalPackage, { edits: payload.docxTextEdits });
      } catch (error) {
        error.code = 'DOCX_TEXT_TRANSACTION_REJECTED';
        throw error;
      }
      await put(transaction.buffer);
      return {
        appliedDocxTextTransaction: true,
        changedRunCount: transaction.changedRunCount,
        changedParagraphCount: transaction.changedParagraphCount,
        preservedPartCount: transaction.preservedPartCount
      };
    }
    if (payload.docxSourceUnchanged === true && payload.docxSourceId) {
      if (!options.docxPackageStore || typeof options.docxPackageStore.read !== 'function') {
        throw new Error('The retained original DOCX package is not available on this device.');
      }
      const originalPackage = await options.docxPackageStore.read(payload.docxSourceId);
      await put(originalPackage);
      return { preservedSourcePackage: true };
    }
    const blocks = payload.blocks?.length ? payload.blocks : htmlToBlocks(payload.html).map(text => ({ text, type: 'paragraph' }));
    const rich = Array.isArray(payload.rich)
      ? payload.rich
      : blocks.map(({ type, text, bold, italic, underline, runs }) => ({
          type: /^h[1-6]$/.test(type) ? type : 'p',
          ...(type === 'li' ? { list: 'bullets', level: 0 } : {}),
          runs: runs || [{ text: text || '', bold, italic, underline }]
        }));
    const contents = await writeWord({ rich, page: payload.page, title: payload.title, running: payload.running, extras: payload.extras });
    await put(contents);
    return;
  }
  if (kind === 'sheets' && (ext === '.xlsx' || ext === '.xlsm')) {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(payload.title || 'Sheet 1');
    (payload.rows || []).forEach((row, r) =>
      row.forEach((value, c) => {
        const cell = sheet.getCell(r + 1, c + 1);
        if (typeof value === 'string' && value.startsWith('=')) cell.value = { formula: value.slice(1) };
        else cell.value = value === '' || value == null ? null : Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : value;
      })
    );
    sheet.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
    sheet.columns.forEach(col => {
      col.width = 16;
    });
    await workbook.xlsx.writeFile(filePath);
    return;
  }
  if (kind === 'sheets' && ext === '.csv') {
    const csv = (payload.rows || []).map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    await writeFileSafely(filePath, '\uFEFF' + csv);
    return;
  }
  if (kind === 'slides' && ext === '.pptx') {
    const PptxGenJS = require('pptxgenjs');
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.author = 'Brightdesk';
    pptx.subject = 'Brightdesk presentation';
    for (const data of payload.slides || []) {
      const slide = pptx.addSlide();
      slide.background = { color: 'F6F5FF' };
      slide.addText(data.title || '', { x: 0.8, y: 1.1, w: 11, h: 1.2, fontFace: 'Aptos Display', fontSize: 30, bold: true, color: '38356F' });
      slide.addText(data.body || '', { x: 0.85, y: 2.65, w: 10.8, h: 3.7, fontFace: 'Aptos', fontSize: 20, color: '55566B', breakLine: false, valign: 'top' });
    }
    await pptx.writeFile({ fileName: filePath });
    return;
  }
  if (kind === 'pages' && ext === '.tex') {
    await put(require('./pages-latex').toLatex(payload.rich || [], { title: payload.title, page: payload.page, facts: payload.extras?.facts }));
    return;
  }
  if (kind === 'pages' && pagesFormats.canWrite(ext)) {
    const contents = await pagesFormats.write(ext, payload);
    await put(contents);
    return;
  }
  if (kind === 'pages' && ext === '.html') {
    const html = notesForWeb(String(payload.html || '')).replace(/\sdata-bd-docx-source-paragraph="(?:0|[1-9]\d{0,5})"/g, '');
    await writeFileSafely(filePath, html);
    return;
  }
  if (kind === 'notes' && (ext === '.md' || ext === '.txt')) {
    await writeFileSafely(filePath, payload.text || '');
    return;
  }
  throw new Error(`This export format is not available for ${kind}.`);
}

async function writeWordCraftDocxFromChunks(filePath, options = {}) {
  if (
    typeof filePath !== 'string' ||
    !path.isAbsolute(filePath) ||
    !Number.isSafeInteger(options.expectedBytes) ||
    options.expectedBytes < 4 ||
    options.expectedBytes > MAX_WORDCRAFT_DOCX_EXPORT_BYTES ||
    typeof options.expectedSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(options.expectedSha256) ||
    !options.chunks ||
    !(Symbol.asyncIterator in Object(options.chunks) || Symbol.iterator in Object(options.chunks))
  ) {
    throw new Error('The chunked WordCraft DOCX export metadata is invalid.');
  }

  const temporaryPath = `${filePath}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  const hash = crypto.createHash('sha256');
  const prefix = [];
  let byteCount = 0;
  let handle;
  try {
    handle = await fs.open(temporaryPath, 'wx', 0o600);
    for await (const chunk of options.chunks) {
      if (!Buffer.isBuffer(chunk) || chunk.length === 0 || chunk.length > MAX_WORDCRAFT_DOCX_CHUNK_BYTES) {
        throw new Error('A WordCraft DOCX export chunk is invalid or exceeds 256 KB.');
      }
      byteCount += chunk.length;
      if (byteCount > options.expectedBytes || byteCount > MAX_WORDCRAFT_DOCX_EXPORT_BYTES) {
        throw new Error('The WordCraft DOCX export exceeded its declared size.');
      }
      for (const value of chunk) {
        if (prefix.length >= 4) break;
        prefix.push(value);
      }
      hash.update(chunk);
      let offset = 0;
      while (offset < chunk.length) {
        const written = await handle.write(chunk, offset, chunk.length - offset, null);
        if (!written.bytesWritten) throw new Error('The WordCraft DOCX export could not be written completely.');
        offset += written.bytesWritten;
      }
    }

    const actualSha256 = hash.digest('hex');
    if (byteCount !== options.expectedBytes) {
      throw new Error('The WordCraft DOCX export did not match its declared size.');
    }
    if (actualSha256 !== options.expectedSha256) {
      throw new Error('The WordCraft DOCX export failed its SHA-256 integrity check.');
    }
    if (prefix.length !== 4 || prefix[0] !== 0x50 || prefix[1] !== 0x4b || prefix[2] !== 0x03 || prefix[3] !== 0x04) {
      throw new Error('The WordCraft export is not a valid ZIP-based DOCX package.');
    }

    await handle.sync();
    await handle.close();
    handle = null;
    if (typeof options.finalize === 'function') await options.finalize();
    await fs.rename(temporaryPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => {});
    return { exportedWordCraftDocx: true, bytes: byteCount, sha256: actualSha256 };
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await fs.unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

module.exports = {
  cleanFileName,
  parseCsv,
  parseTsv,
  ensureExtension,
  openOfficeFile,
  exportOfficeFile,
  validateProject,
  assertSheetDimensions,
  assertDocxPackageSize,
  assertSafeDocxEntryNames,
  writeWordCraftDocxFromChunks,
  writeFileSafely
};
