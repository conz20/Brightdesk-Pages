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
  assert.match(main, /getDocxExportWarning\(payload, path\.extname\(filePath\)\)/);
  assert.match(main, /dialog\.showMessageBox\(mainWindow/);
});

test('DOCX export cancellation returns before writing the new file', () => {
  const main = read('main.js');
  const confirmAt = main.indexOf('const lossWarning = getDocxExportWarning(payload, path.extname(filePath));');
  const cancelAt = main.indexOf('if (confirmation.response !== 1) return { canceled: true };', confirmAt);
  const exportAt = main.indexOf('await exportOfficeFile(payload, filePath);', confirmAt);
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
  assert.match(main, /getDocxExportWarning\(payload, path\.extname\(filePath\)\)/);
});
