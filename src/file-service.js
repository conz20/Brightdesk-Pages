const fs = require('node:fs/promises');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const appCatalog = require('./app-catalog');
const { inspectDocxPackage } = require('./docx-package-inspection');
const { normaliseDocxLossReport } = require('./docx-loss-report');
const { normaliseReviewComments } = require('./pages-review-comments');
const { inspectDocxOpcPackage } = require('./docx-opc-inventory');
const { assertSafeDocxRelationships } = require('./docx-relationship-safety');
const { readWordprocessingDocument, validateWordprocessingModel } = require('./docx-wordprocessing-model');
const { wordprocessingModelToHtml } = require('./docx-wordprocessing-html');
const { assertDocxZipEntryCount } = require('./docx-zip-preflight');
const { applyDocxTextTransaction } = require('./docx-text-transaction');
const { readDocxReviewComments, applyDocxReviewComments } = require('./docx-comments');

const MAX_PROJECT_BYTES = 50 * 1024 * 1024;
const MAX_DOCUMENT_TEXT_BYTES = 10 * 1024 * 1024;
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
    const hasInvalidSegment = segments.some((segment, index) =>
      segment === '.' ||
      segment === '..' ||
      (segment === '' && !(entry.dir === true && index === segments.length - 1))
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
      if (doc.strictDocxExport !== undefined && typeof doc.strictDocxExport !== 'boolean') {
        throw new Error('The Brightdesk Pages document has an invalid strict DOCX export preference.');
      }
      if (doc.docxLossReport !== undefined && doc.docxLossReport !== null) {
        const normalizedLossReport = normaliseDocxLossReport(doc.docxLossReport);
        if (!normalizedLossReport) throw new Error('The Brightdesk Pages document has an invalid structured DOCX loss report.');
        doc.docxLossReport = normalizedLossReport;
      } else if (doc.docxLossReport === null) {
        delete doc.docxLossReport;
      }
      if (doc.reviewComments !== undefined && doc.reviewComments !== null) {
        const normalizedReviewComments = normaliseReviewComments(doc.reviewComments);
        if (!normalizedReviewComments) throw new Error('The Brightdesk Pages document has invalid anchored review comments.');
        doc.reviewComments = normalizedReviewComments;
      } else if (doc.reviewComments === null) {
        delete doc.reviewComments;
      }
      if (doc.docxSourceModel !== undefined) validateWordprocessingModel(doc.docxSourceModel);
      const hasSourceId = doc.docxSourceId !== undefined;
      const hasFingerprint = doc.docxSourceFingerprint !== undefined;
      const hasLayoutFingerprint = doc.docxSourceLayoutFingerprint !== undefined;
      if (hasSourceId !== hasFingerprint ||
          (hasSourceId && (typeof doc.docxSourceId !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceId))) ||
          (hasFingerprint && (typeof doc.docxSourceFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceFingerprint))) ||
          (hasLayoutFingerprint && (!hasSourceId || !hasFingerprint || typeof doc.docxSourceLayoutFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(doc.docxSourceLayoutFingerprint)))) {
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
        if (!isPlainObject(slide) || (slide.title !== undefined && typeof slide.title !== 'string') || (slide.body !== undefined && typeof slide.body !== 'string')) {
          throw new Error('The Brightdesk Decks presentation contains an invalid slide.');
        }
      }
      if (doc.current !== undefined && (!Number.isInteger(doc.current) || doc.current < 0 || (doc.slides.length && doc.current >= doc.slides.length))) {
        throw new Error('The Brightdesk Decks presentation has an invalid selected slide.');
      }
    }
  }
  let serialized;
  try { serialized = JSON.stringify(project); } catch { throw new Error('This Brightdesk project cannot be saved as JSON.'); }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PROJECT_BYTES) throw new Error('This Brightdesk project exceeds the 50 MB size limit.');
  return project;
}

function cleanFileName(value) {
  return String(value || 'Brightdesk file').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 120) || 'Brightdesk file';
}
function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [], cell = '', quoted = false, quoteClosed = false, fieldStarted = false, cellCount = 0;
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
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; quoteClosed = true; }
      } else cell += ch;
      continue;
    }

    if (quoteClosed) {
      if (ch === delimiter) { pushCell(); continue; }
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
function parseCsv(text) { return parseDelimited(text, ','); }
function parseTsv(text) { return parseDelimited(text, '\t'); }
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
  const buffer = await fs.readFile(filePath);
  if (ext === '.docx') {
    assertDocxZipEntryCount(buffer);
    const JSZip = require('jszip');
    let zip;
    try { zip = await JSZip.loadAsync(buffer); }
    catch { throw new Error('This DOCX file is not a valid Office Open XML package.'); }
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
    try {
      docxSourceModel = await readWordprocessingDocument(zip, inventory);
    } catch {
      // Structured source extraction is an additive read-only capability.
      // The existing HTML conversion remains available if a feature is not yet modelled.
    }
    const stylesRelationship = inventory.relationships.find(item =>
      item.sourcePart === inventory.mainDocumentPart &&
      item.targetMode === 'Internal' &&
      item.type.endsWith('/styles')
    );
    const inspection = await inspectDocxPackage(zip, {
      mainDocumentPart: inventory.mainDocumentPart,
      ...(stylesRelationship?.targetPart ? { stylesPart: stylesRelationship.targetPart } : {}),
      themeParts: inventory.relationships
        .filter(item => item.targetMode === 'Internal' && item.type.endsWith('/theme') && item.targetPart)
        .map(item => item.targetPart)
    });
    let importedDocxComments = { comments: [], unsupported: [] };
    let importWarningsFromCommentError = '';
    if (docxSourceModel) {
      try {
        importedDocxComments = await readDocxReviewComments(zip, inventory, docxSourceModel);
      } catch (error) {
        importWarningsFromCommentError = String(error?.message || 'Word comments could not be read safely.').slice(0, 500);
      }
    }
    const importedAllWordComments = importedDocxComments.comments.length > 0 &&
      importedDocxComments.unsupported.length === 0 && !importWarningsFromCommentError;
    const filteredLossReport = importedAllWordComments
      ? normaliseDocxLossReport({
          schemaVersion: 1,
          findings: (inspection.lossReport?.findings || []).filter(item => item.code !== 'comments')
        })
      : inspection.lossReport;
    const importWarnings = inspection.warnings
      .filter(item => !(importedAllWordComments && item.code === 'comments'))
      .map(item => item.message)
      .filter(Boolean);
    if (importWarningsFromCommentError) {
      importWarnings.push('Word comments could not be imported safely: ' + importWarningsFromCommentError);
    }
    if (importedDocxComments.unsupported.length) {
      importWarnings.push(importedDocxComments.unsupported.length +
        ' Word comment(s) could not be anchored safely in Pages. The original comments remain in the retained Word package.');
    }
    let html = null;
    let conversionMessages = [];

    // Mammoth's converter expects the conventional /word/document.xml path and
    // Transitional markup. Strict files and valid packages with a different
    // main-part location use Pages' explicit, escaped source-model projection.
    const canUseMammoth = inventory.mainDocumentPart === 'word/document.xml' &&
      docxSourceModel?.conformance === 'transitional';
    if (canUseMammoth) {
      try {
        const mammoth = require('mammoth');
        const result = await mammoth.convertToHtml(
          { buffer },
          { includeEmbeddedStyleMap: false }
        );
        html = result.value;
        conversionMessages = result.messages.slice(0, 10)
          .map(item => `DOCX conversion note: ${String(item.message || 'An unsupported document feature was encountered.').slice(0, 800)}`);
      } catch (error) {
        if (!docxSourceModel) throw new Error(`This DOCX file could not be converted: ${error.message}`);
        importWarnings.push('Pages used its structured Word source projection because the HTML conversion engine could not read this file. Some advanced layout, numbering and visual features are shown as a simplified preview; the original package is retained separately.');
      }
    } else if (docxSourceModel) {
      importWarnings.push(docxSourceModel.conformance === 'strict'
        ? 'This is a Strict OOXML document. Pages built a simplified local preview from its structured source model; advanced drawing, layout, field and numbering presentation is not yet fully rendered.'
        : 'This document uses a non-standard main document part location. Pages built a simplified local preview from its structured source model.');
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
      importWarnings.push('Pages could not build a structured Word source model for every element in this document. The original package remains the preservation reference; unsupported editing is not enabled.');
    }
    let docxSourceId;
    if (typeof options.retainDocxPackage === 'function') {
      try {
        docxSourceId = await options.retainDocxPackage(buffer);
      } catch {
        importWarnings.push('The original DOCX package could not be retained locally. The document is still available, but later DOCX export will use conversion and may lose unsupported Word content.');
      }
    }
    if (docxSourceId && docxSourceModel && typeof options.retainDocxModel === 'function') {
      try {
        await options.retainDocxModel(docxSourceId, docxSourceModel);
      } catch {
        importWarnings.push('Pages could not retain its structured Word source model locally. The original DOCX package is still preserved; the model can be rebuilt when the file is imported again.');
      }
    }
    return {
      kind: 'pages',
      title: path.basename(filePath, ext),
      html,
      importWarnings: importWarnings.slice(0, 20),
      docxLossReport: filteredLossReport,
      ...(importedDocxComments.comments.length
        ? { docxImportedComments: importedDocxComments.comments }
        : {}),
      ...(docxSourceId ? { docxSourceId } : {})
    };
  }
  if (ext === '.xlsx' || ext === '.xlsm') {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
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
    const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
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
    const text = decodeUtf8(buffer, 'This imported file is not valid UTF-8 text.');
    return { kind: ext === '.txt' ? 'notes' : 'pages', title: path.basename(filePath, ext), text, html: ext === '.html' ? text : undefined };
  }
  if (ext === '.bdesk') {
    const jsonText = decodeUtf8(buffer, 'This Brightdesk project file is not valid UTF-8 JSON.');
    let project;
    try { project = JSON.parse(jsonText); }
    catch { throw new Error('This Brightdesk project file is not valid JSON.'); }
    return validateProject(project);
  }
  throw new Error(`Brightdesk cannot open ${ext || 'this file type'} yet. Supported: DOCX, XLSX, CSV, PPTX, TXT, MD, HTML and BDESK.`);
}
function htmlToBlocks(html) {
  const stripped = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li)>/gi, '\n');
  const noTags = stripped.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  return noTags.split(/\n+/).map(text => text.trim()).filter(Boolean);
}
async function exportOfficeFile(payload, filePath, options = {}) {
  const kind = payload.kind;
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.bdesk') {
    const project = validateProject(payload.project);
    await fs.writeFile(filePath, JSON.stringify(project, null, 2));
    return;
  }
  if (kind === 'pages' && ext === '.docx') {
    const hasReviewComments = Array.isArray(payload.docxReviewComments) && payload.docxReviewComments.length > 0;
    const hasTextEdits = payload.docxTextEdits !== undefined;
    const updateRetainedPackage = hasTextEdits || (hasReviewComments &&
      typeof payload.docxSourceId === 'string' && payload.docxSourceUnchanged === true);
    if (updateRetainedPackage) {
      if (hasTextEdits && (!Array.isArray(payload.docxTextEdits) || payload.docxTextEdits.length === 0 ||
          typeof payload.docxSourceId !== 'string' || payload.docxSourceUnchanged !== false ||
          payload.docxSourceLayoutUnchanged !== true)) {
        throw new Error('A DOCX text transaction requires a verified source package, one or more edits and an unchanged layout baseline.');
      }
      if (!hasTextEdits && (typeof payload.docxSourceId !== 'string' || payload.docxSourceUnchanged !== true)) {
        throw new Error('A Word comment update requires an unchanged retained source package.');
      }
      if (!options.docxPackageStore || typeof options.docxPackageStore.read !== 'function') {
        throw new Error('The retained original DOCX package is not available for safe Word updates.');
      }
      let outputBuffer;
      try {
        outputBuffer = await options.docxPackageStore.read(payload.docxSourceId);
      } catch (error) {
        if (hasTextEdits || hasReviewComments) error.code = 'DOCX_TEXT_TRANSACTION_REJECTED';
        throw error;
      }
      let transaction = null;
      if (hasTextEdits) {
        try {
          transaction = await applyDocxTextTransaction(outputBuffer, { edits: payload.docxTextEdits });
          outputBuffer = transaction.buffer;
        } catch (error) {
          error.code = 'DOCX_TEXT_TRANSACTION_REJECTED';
          throw error;
        }
      }
      let commentResult = null;
      if (hasReviewComments || hasTextEdits) {
        try {
          commentResult = await applyDocxReviewComments(outputBuffer, {
            comments: payload.docxReviewComments || [],
            changedParagraphIndices: hasTextEdits
              ? [...new Set(payload.docxTextEdits.map(edit => edit.paragraphIndex))]
              : []
          });
          outputBuffer = commentResult.buffer;
        } catch (error) {
          error.code = 'DOCX_TEXT_TRANSACTION_REJECTED';
          throw error;
        }
      }
      await fs.writeFile(filePath, outputBuffer);
      return {
        ...(transaction ? {
          appliedDocxTextTransaction: true,
          changedRunCount: transaction.changedRunCount,
          changedParagraphCount: transaction.changedParagraphCount,
          preservedPartCount: transaction.preservedPartCount
        } : {}),
        ...(commentResult && hasReviewComments ? {
          appliedDocxReviewComments: true,
          addedCommentCount: commentResult.addedCount,
          updatedCommentCount: commentResult.updatedCount
        } : {})
      };
    }
    if (payload.docxSourceUnchanged === true && payload.docxSourceId) {
      if (!options.docxPackageStore || typeof options.docxPackageStore.read !== 'function') {
        throw new Error('The retained original DOCX package is not available on this device.');
      }
      const originalPackage = await options.docxPackageStore.read(payload.docxSourceId);
      await fs.writeFile(filePath, originalPackage);
      return { preservedSourcePackage: true };
    }
    const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require('docx');
    const blocks = payload.blocks?.length ? payload.blocks : htmlToBlocks(payload.html).map(text => ({ text, type: 'paragraph' }));
    const children = blocks.map(block => new Paragraph({
      heading: block.type === 'h1' ? HeadingLevel.HEADING_1 : block.type === 'h2' ? HeadingLevel.HEADING_2 : block.type === 'h3' ? HeadingLevel.HEADING_3 : undefined,
      bullet: block.type === 'li' ? { indent: 360 } : undefined,
      children: [new TextRun({ text: block.text || '', bold: !!block.bold, italics: !!block.italic, underline: block.underline ? {} : undefined })]
    }));
    const doc = new Document({ sections: [{ children }] });
    let outputBuffer = await Packer.toBuffer(doc);
    let commentResult = null;
    if (hasReviewComments) {
      commentResult = await applyDocxReviewComments(outputBuffer, { comments: payload.docxReviewComments });
      outputBuffer = commentResult.buffer;
    }
    await fs.writeFile(filePath, outputBuffer);
    return commentResult ? {
      appliedDocxReviewComments: true,
      addedCommentCount: commentResult.addedCount,
      updatedCommentCount: commentResult.updatedCount
    } : undefined;
  }
  if (kind === 'sheets' && (ext === '.xlsx' || ext === '.xlsm')) {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet(payload.title || 'Sheet 1');
    (payload.rows || []).forEach((row, r) => row.forEach((value, c) => {
      const cell = sheet.getCell(r + 1, c + 1);
      if (typeof value === 'string' && value.startsWith('=')) cell.value = { formula: value.slice(1) };
      else cell.value = value === '' || value == null ? null : (Number.isFinite(Number(value)) && String(value).trim() !== '' ? Number(value) : value);
    }));
    sheet.views = [{ state: 'frozen', ySplit: 1, xSplit: 1 }];
    sheet.columns.forEach(col => { col.width = 16; });
    await workbook.xlsx.writeFile(filePath); return;
  }
  if (kind === 'sheets' && ext === '.csv') {
    const csv = (payload.rows || []).map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    await fs.writeFile(filePath, '\uFEFF' + csv, 'utf8'); return;
  }
  if (kind === 'slides' && ext === '.pptx') {
    const PptxGenJS = require('pptxgenjs');
    const pptx = new PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.author = 'Brightdesk'; pptx.subject = 'Brightdesk presentation';
    for (const data of (payload.slides || [])) {
      const slide = pptx.addSlide(); slide.background = { color: 'F6F5FF' };
      slide.addText(data.title || '', { x: 0.8, y: 1.1, w: 11, h: 1.2, fontFace: 'Aptos Display', fontSize: 30, bold: true, color: '38356F' });
      slide.addText(data.body || '', { x: 0.85, y: 2.65, w: 10.8, h: 3.7, fontFace: 'Aptos', fontSize: 20, color: '55566B', breakLine: false, valign: 'top' });
    }
    await pptx.writeFile({ fileName: filePath }); return;
  }
  if (kind === 'pages' && ext === '.html') {
    const html = String(payload.html || '').replace(/\sdata-bd-docx-source-paragraph="(?:0|[1-9]\d{0,5})"/g, '');
    await fs.writeFile(filePath, html, 'utf8');
    return;
  }
  if (kind === 'notes' && (ext === '.md' || ext === '.txt')) { await fs.writeFile(filePath, payload.text || '', 'utf8'); return; }
  throw new Error(`This export format is not available for ${kind}.`);
}
module.exports = { cleanFileName, parseCsv, parseTsv, ensureExtension, openOfficeFile, exportOfficeFile, validateProject, assertSheetDimensions, assertDocxPackageSize, assertSafeDocxEntryNames };
