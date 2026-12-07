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

test('Print action opens the backstage panel and renders a local page overview', () => {
  const app = read('app.js');
  assert.match(app, /function openPagesPrintBackstage/);
  assert.match(app, /function renderPagesPrintPreview/);
  assert.match(app, /function refreshPagesPrinters/);
  assert.match(app, /function submitPagesPrint/);
  assert.match(app, /case 'print':[\\s\\S]*?openPagesPrintBackstage/);
  assert.match(app, /window\\.brightdesk\\.listPrinters/);
  assert.match(app, /window\\.brightdesk\\.printDocument/);
  assert.match(app, /window\\.brightdesk\\.openSystemPrintDialog/);
  assert.ok(app.includes("$('pages-print-submit').addEventListener('click', () => { void submitPagesPrint(false); });"));
  assert.ok(app.includes("$('pages-print-system-dialog').addEventListener('click', () => { void submitPagesPrint(true); });"));
  assert.match(app, /preview\\.replaceChildren\\(\\)/);
  assert.doesNotMatch(app.match(/case 'print':[\\s\\S]*?default:/)?.[0] || '', /window\\.print\\(\\)/);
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

test('Print page preview is local and excluded from printed output', () => {
  const css = read('styles.css');
  assert.match(css, /@media print[\s\S]*?\.pages-file-backstage\{display:none/);
  assert.match(css, /\.pages-print-preview/);
  assert.match(css, /@media print[\s\S]*?\.pages-document-page/);
});
