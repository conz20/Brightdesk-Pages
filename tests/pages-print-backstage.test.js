'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const readRoot = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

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


test('printer picker exposes only the allow-listed capability summary from the correct platform provider', () => {
  const main = read('main.js');
  assert.ok(main.includes("require('./native-printer-capability-provider')"));
  assert.ok(main.includes('queryNativePrinterCapabilities('));
  assert.ok(main.includes('getPrinterCapabilitySummary(printer, nativeCapabilities)'));
  assert.ok(main.includes('derivePrinterCapabilitySummary(printer?.options, process.platform)'));
  assert.ok(main.includes("evidence?.source || null"));
  assert.ok(main.includes("if (process.platform === 'linux') return new Map();"));
  assert.ok(!main.includes('options: printer.options'));
  assert.ok(!main.includes('description: String(printer.description'));
});

test('native printer helper resources are packaged only for their matching Pages platform build', () => {
  const builder = readRoot('electron-builder.app.config.js');
  const build = readRoot('scripts/build-app.js');
  assert.ok(builder.includes("appId === 'pages' && buildPlatform === 'win'"));
  assert.ok(builder.includes("appId === 'pages' && buildPlatform === 'mac'"));
  assert.ok(builder.includes("to: path.join('native', 'windows', 'printer-capabilities.ps1')"));
  assert.ok(builder.includes("to: path.join('native', 'macos', 'brightdesk-printer-capabilities')"));
  assert.ok(builder.includes("'!src/native/**'"));
  assert.ok(build.includes("scripts/build-macos-printer-capabilities.js"));
  assert.ok(build.includes("platform === 'mac' && process.platform !== 'darwin'"));
});

test('Print Backstage explains unknown capabilities and leaves printer-specific choices to the system dialog', () => {
  const html = read('index.html');
  const app = read('app.js');
  const main = read('main.js');
  assert.ok(html.includes('id="pages-print-capability-note"'));
  assert.ok(app.includes('function applyPagesPrintCapabilityControls'));
  assert.ok(app.toLowerCase().includes('cannot be confirmed'));
  assert.ok(main.includes("if (typeof payload?.color === 'boolean') options.color = payload.color"));
});


test('print preview navigation clamps the selected page and reports boundary controls', () => {
  const { getPageNavigation } = require('../src/pages-print-preview');

  assert.deepEqual(getPageNavigation(-1, 3), {
    pageIndex: 0,
    pageNumber: 1,
    pageCount: 3,
    previousDisabled: true,
    nextDisabled: false
  });
  assert.deepEqual(getPageNavigation(2, 3), {
    pageIndex: 2,
    pageNumber: 3,
    pageCount: 3,
    previousDisabled: false,
    nextDisabled: true
  });
  assert.deepEqual(getPageNavigation(8, 0), {
    pageIndex: 0,
    pageNumber: 1,
    pageCount: 1,
    previousDisabled: true,
    nextDisabled: true
  });
});

test('Print preview provides accessible previous and next page navigation', () => {
  const html = read('index.html');
  const app = read('app.js');
  const css = read('styles.css');

  for (const id of ['pages-print-preview-navigation', 'pages-print-preview-previous', 'pages-print-preview-next']) {
    assert.ok(html.includes('id="' + id + '"'), `Missing print preview control: ${id}`);
  }
  assert.match(html, /aria-label="Previous preview page"/);
  assert.match(html, /aria-label="Next preview page"/);
  assert.ok(app.includes('function navigatePagesPrintPreview'));
  assert.ok(app.includes('pagesPrintPreview.getPageNavigation'));
  assert.ok(app.includes("$('pages-print-preview-previous').addEventListener"));
  assert.ok(app.includes("$('pages-print-preview-next').addEventListener"));
  assert.ok(css.includes('.pages-print-preview-navigation'));
});
