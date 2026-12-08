'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages has a screen-reader-announced DOCX import warning panel', () => {
  const html = read('index.html');
  for (const id of ['pages-import-warning', 'pages-import-warning-title', 'pages-import-warning-list']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' exists');
  }
  assert.match(html, /role="status" aria-live="polite"/);
  assert.match(html, /pages-import-warning\.css/);
});

test('DOCX import warnings are rendered as text nodes, not trusted HTML', () => {
  const app = read('app.js');
  assert.match(app, /function normalisePagesImportWarnings\(value\)/);
  assert.match(app, /\.slice\(0, 20\)/);
  assert.match(app, /function renderPagesImportWarning\(\)/);
  assert.match(app, /document\.createElement\('li'\)/);
  assert.match(app, /item\.textContent = warning/);
  assert.match(app, /list\.append\(item\)/);
  assert.doesNotMatch(app, /list\.innerHTML\s*=.*importWarnings/);
});

test('DOCX import warnings remain attached to the imported local Pages document', () => {
  const app = read('app.js');
  assert.match(app, /importWarnings:normalisePagesImportWarnings\(data\.importWarnings\)/);
  assert.match(app, /state\.docs\.pages\.importWarnings = normalisePagesImportWarnings/);
  assert.match(app, /renderPagesImportWarning\(\);/);
});

test('DOCX import warning styling has light and dark theme treatments', () => {
  const css = read('pages-import-warning.css');
  assert.match(css, /\.pages-import-warning\[hidden\]\s*\{/);
  assert.match(css, /html\.pages-dark-mode \.pages-import-warning/);
  assert.match(css, /border-left/);
});


test('structured DOCX loss findings survive import and render as safe text nodes', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const id of ['pages-import-loss-details', 'pages-import-loss-findings']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' exists');
  }
  assert.match(app, /function normalisePagesDocxLossReport\(value\)/);
  assert.match(app, /docxLossReport:normalisePagesDocxLossReport\(data\.docxLossReport\)/);
  assert.match(app, /docxLossReport: normalisePagesDocxLossReport\(doc\.docxLossReport\)/);
  assert.match(app, /findingItem\.textContent = finding\.message/);
  assert.match(app, /actionItem\.textContent = finding\.safeNextAction/);
  assert.match(app, /normalisePagesDocxLossReport\(state\.docs\.pages\?\.docxLossReport\)/);
  assert.doesNotMatch(app, /pages-import-loss-findings\.innerHTML/);
});

test('structured DOCX loss findings are retained in local recovery snapshots', () => {
  const app = read('app.js');
  const service = read('recovery-service.js');
  assert.match(app, /docxLossReport: normalisePagesDocxLossReport\(doc\.docxLossReport\)/);
  assert.match(app, /docxLossReport: normalisePagesDocxLossReport\(record\.docxLossReport\)/);
  assert.match(service, /normaliseDocxLossReport\(value\.docxLossReport\)/);
});


test('structured DOCX loss report helper loads before the Pages editor and its details theme correctly', () => {
  const html = read('index.html');
  const css = read('pages-import-warning.css');
  assert.ok(html.indexOf('docx-loss-report.js') < html.indexOf('app.js'));
  assert.match(css, /\.pages-import-loss-details\[hidden\]/);
  assert.match(css, /html\.pages-dark-mode \.pages-import-loss-details/);
});

test('strict DOCX preservation is visible for imported Word documents and flows into export payloads', () => {
  const html = read('index.html');
  const app = read('app.js');
  assert.match(html, /id="pages-strict-docx-export"/);
  assert.match(html, /for="pages-strict-docx-export"/);
  assert.match(app, /strictToggle\.checked = state\.docs\.pages\?\.strictDocxExport === true/);
  assert.match(app, /state\.docs\.pages\.strictDocxExport = strictToggle\.checked/);
  assert.match(app, /strictToggle\.onchange =/);
  assert.match(app, /strictDocxExport: doc\.strictDocxExport === true/);
  assert.match(app, /hasWarnings \|\| Boolean\(doc\.docxSourceId\) \|\| doc\.strictDocxExport === true/);
});

