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
