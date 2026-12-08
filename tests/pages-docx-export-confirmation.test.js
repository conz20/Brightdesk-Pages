'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages passes detected DOCX warnings into the native export flow', () => {
  const app = read('app.js');
  assert.match(app, /importWarnings:normalisePagesImportWarnings\(doc\.importWarnings\)/);
  const main = read('main.js');
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
  assert.match(main, /dialog\.showMessageBox\(mainWindow/);
});

test('DOCX export cancellation returns before writing the new file', () => {
  const main = read('main.js');
  const confirmAt = main.indexOf('const lossWarning = preservingOriginalDocx || applyingDocxTextTransaction ? null : getDocxExportWarning(exportPayload, path.extname(filePath));');
  const cancelAt = main.indexOf('if (confirmation.response !== 1) return { canceled: true };', confirmAt);
  const exportAt = main.indexOf('exportResult = await exportOfficeFile(exportPayload, filePath, { docxPackageStore });', confirmAt);
  assert.ok(confirmAt >= 0);
  assert.ok(cancelAt > confirmAt);
  assert.ok(exportAt > cancelAt);
});

test('lossy DOCX export confirmation defaults to cancel and does not alter HTML export', () => {
  const policy = read('docx-export-policy.js');
  const main = read('main.js');
  assert.match(policy, /defaultId: 0/);
  assert.match(policy, /cancelId: 0/);
  assert.match(policy, /buttons: \['Cancel export', 'Export anyway'\]/);
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
});

test('an unchanged DOCX source skips conversion-loss confirmation and is passed to the package store', () => {
  const main = read('main.js');
  assert.match(main, /preservingOriginalDocx\s*=\s*payload\.kind === 'pages'[\s\S]*?payload\.docxSourceUnchanged === true/);
  assert.match(main, /preservingOriginalDocx \|\| applyingDocxTextTransaction \? null : getDocxExportWarning/);
  assert.match(main, /exportOfficeFile\(exportPayload, filePath, \{ docxPackageStore \}\)/);
  assert.match(main, /preservedSourcePackage: true/);
});

test('missing or corrupted local DOCX source requires a warning before conversion fallback', () => {
  const main = read('main.js');
  assert.match(main, /docxPackageStore && await docxPackageStore\.has\(payload\.docxSourceId\)/);
  assert.match(main, /retained original DOCX package is not available or failed its integrity check/);
  assert.match(main, /docxSourceUnchanged: false/);
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
  assert.match(main, /exportOfficeFile\(exportPayload, filePath, \{ docxPackageStore \}\)/);
});
test('a rejected safe DOCX transaction requires a second cancel-first conversion confirmation', () => {
  const main = read('main.js');
  assert.match(main, /error\?\.code !== 'DOCX_TEXT_TRANSACTION_REJECTED'/);
  assert.match(main, /The safe text-only DOCX transaction could not be applied/);
  assert.match(main, /const fallbackWarning = getDocxExportWarning\(fallbackPayload/);
  assert.match(main, /if \(confirmation\.response !== 1\) return \{ canceled: true \};/);
  assert.match(main, /exportOfficeFile\(fallbackPayload, filePath, \{ docxPackageStore \}\)/);
});
test('safe text-only DOCX edits bypass conversion warning only after source and layout verification', () => {
  const main = read('main.js');
  assert.match(main, /payload\.docxSourceLayoutUnchanged === true/);
  assert.match(main, /buildDocxTextEditsFromProjection\(sourceModel, payload\.docxProjection\)/);
  assert.match(main, /mapped\.supported && mapped\.edits\.length > 0/);
  assert.match(main, /preservingOriginalDocx \|\| applyingDocxTextTransaction \? null : getDocxExportWarning/);
  const app = read('app.js');
  assert.match(app, /function bindPagesDocxSourceParagraphs\(doc\)/);
  assert.match(app, /fingerprintPagesDocxLayoutState\(doc\)/);
  assert.match(app, /data-bd-docx-source-paragraph/);
});

test('Pages binds text-edit markers to simple DOCX paragraphs inside table cells', () => {
  const app = read('app.js');
  assert.match(app, /function projectDocxSourceNode\(node\)/);
  assert.match(app, /kind: 'table', rows/);
  assert.match(app, /cells\.push\(\{ colSpan: Number\(cellNode\.colSpan\) \|\| 1, blocks \}\)/);
  assert.match(app, /function collectDocxSourceParagraphNodes\(nodes\)/);
  assert.match(app, /const paragraphNodes = collectDocxSourceParagraphNodes\(nodes\)/);
  assert.match(app, /paragraphNodes\.forEach\(\(node, index\) => node\.setAttribute\('data-bd-docx-source-paragraph'/);
});
