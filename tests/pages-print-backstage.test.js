'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');

test('Print backstage exposes printer, copy, range and finishing controls', () => {
  const html = read('index.html');
  for (const id of [
    'pages-print-panel', 'pages-print-printer', 'pages-print-copies', 'pages-print-range',
    'pages-print-colour', 'pages-print-duplex', 'pages-print-pages-per-sheet',
    'pages-print-background', 'pages-print-preview', 'pages-print-submit',
    'pages-print-system-dialog', 'pages-print-status'
  ]) assert.match(html, new RegExp('id="' + id + '"'));
});


test('Page range control explains bounded comma-separated ranges', () => {
  const html = read('index.html');
  const input = html.match(/<input id="pages-print-range"[^>]*>/)?.[0] || '';
  const help = html.match(/<p class="pages-print-field-help" id="pages-print-range-help">[^<]*<\/p>/)?.[0] || '';
  assert.match(input, /maxlength="10000"/);
  assert.match(input, /placeholder="All pages or 1-3, 5, 8-10"/);
  assert.match(help, /comma-separated page numbers and ranges/i);
  assert.match(help, /overlapping ranges are not allowed/i);
  assert.match(help, /On macOS, open More printer options and re-enter separate page ranges in the system dialog/i);
  assert.match(help, /Pages does not forward its range list to the direct-print path/i);
});

test('Print action opens the backstage panel and renders a local page overview', () => {
  const app = read('app.js');
  for (const fragment of [
    'function openPagesPrintBackstage',
    'function renderPagesPrintPreview',
    'function refreshPagesPrinters',
    'function submitPagesPrint',
    "case 'print':",
    'window.brightdesk.listPrinters',
    'window.brightdesk.printDocument',
    'window.brightdesk.openSystemPrintDialog',
    "$('pages-print-submit').addEventListener('click', () => { void submitPagesPrint(false); });",
    "$('pages-print-system-dialog').addEventListener('click', () => { void submitPagesPrint(true); });",
    'preview.replaceChildren()'
  ]) assert.ok(app.includes(fragment), `Missing Print Backstage wiring: ${fragment}`);
  const printCase = app.slice(app.indexOf("case 'print':"), app.indexOf('default:', app.indexOf("case 'print':")));
  assert.ok(printCase.includes('openPagesPrintBackstage()'));
  assert.ok(!printCase.includes('window.print()'));
});
test('Preload exposes only dedicated safe printer actions', () => {
  const preload = read('preload.js');
  assert.match(preload, /listPrinters: \(\) => ipcRenderer\.invoke\('printers:list'\)/);
  assert.match(preload, /printDocument: \(payload\) => ipcRenderer\.invoke\('file:print', payload\)/);
  assert.match(preload, /openSystemPrintDialog: \(payload\) => ipcRenderer\.invoke\('file:print-dialog', payload\)/);
});

test('Main process validates the sender and printer settings before native printing', () => {
  const main = read('main.js');
  assert.match(main, /ipcMain\.handle\('printers:list', async event[\s\S]*?senderIsMain\(event\)/);
  assert.match(main, /ipcMain\.handle\('file:print', async \(event, payload\)[\s\S]*?senderIsMain\(event\)/);
  assert.match(main, /webContents\.getPrintersAsync\(\)/);
  assert.match(main, /webContents\.print\(/);
  assert.match(main, /normalisePrintOptions/);
  assert.match(main, /ipcMain\.handle\('file:print-dialog'/);
});

test('Print page preview is local, legible and excluded from printed output', () => {
  const css = read('styles.css');
  for (const fragment of [
    '.pages-print-workspace',
    '.pages-print-settings',
    '.pages-print-preview-area',
    '.pages-print-preview',
    '@media print',
    '.pages-file-backstage',
    '.pages-document-page'
  ]) assert.ok(css.includes(fragment), `Missing Print workspace styling: ${fragment}`);
});


test('Print Backstage reports selected-printer capability uncertainty and disables unverified controls', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  assert.match(html, /id="pages-print-capability-note"[^>]*role="status"/);
  assert.match(app, /function applyPagesPrinterCapabilities/);
  assert.match(app, /select\.disabled = !supported \|\| values\.length < 2/);
  assert.match(app, /printer\?\.capabilities/);
  assert.match(app, /pages-print-copies/);
  assert.match(app, /pages-print-colour/);
  assert.match(app, /pages-print-duplex/);
  assert.match(app, /pages-print-pages-per-sheet/);
  assert.match(app, /pages-print-collate/);
  assert.match(app, /not reported|not verified|use More printer options/i);
});

test('Print Backstage refreshes the capability controls when the selected printer changes', () => {
  const root = path.resolve(__dirname, '..');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  assert.match(app, /pages-print-printer['"]\)\.addEventListener\(['"]change['"]/);
  assert.match(app, /applyPagesPrinterCapabilities\(/);
});


test('the main process returns only normalized printer capabilities and re-reads them before direct printing', () => {
  const main = read('main.js');
  assert.match(main, /capabilities:\s*normalisePrinterCapabilities\(printer\.options\)/);
  assert.match(main, /normalisePrintOptions\([\s\S]*?process\.platform,[\s\S]*?capabilities/);
  assert.doesNotMatch(main, /return printers\.map\(printer => \(\{[\s\S]*?options:\s*printer\.options/);
});
