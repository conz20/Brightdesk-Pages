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
  const confirmAt = main.indexOf('const lossWarning = preservingOriginalDocx ? null : getDocxExportWarning(exportPayload, path.extname(filePath));');
  const cancelAt = main.indexOf('if (confirmation.response !== 1) return { canceled: true };', confirmAt);
  const exportAt = main.indexOf('const exportResult = await exportOfficeFile(exportPayload, filePath, { docxPackageStore });', confirmAt);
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
  assert.match(main, /preservingOriginalDocx \? null : getDocxExportWarning/);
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


test('source-backed edited DOCX files use copy-on-write or are blocked from destructive rebuilds', () => {
  const main = read('main.js');
  assert.match(main, /payload\.docxSourceUnchanged !== true/);
  assert.match(main, /docxPackageStore && await docxPackageStore\.hasModel\(payload\.docxSourceId\)/);
  assert.match(main, /transaction\.mappingVersion === 1/);
  assert.match(main, /This document contains formatting, layout or structural changes outside the supported text-only Word edit path/);
  assert.match(main, /return \{ canceled: true, blocked: true \}/);
  assert.match(main, /copyOnWriteTextTransaction: true/);
});
