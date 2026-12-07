'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/styles.css'), 'utf8');

test('loads the Format Painter helper before the app', () => {
  assert.ok(html.indexOf('src="pages-format-painter.js"') >= 0);
  assert.ok(html.indexOf('src="pages-format-painter.js"') < html.indexOf('src="app.js"'));
});

test('provides a labelled one-shot Format Painter control and editor application handlers', () => {
  assert.match(app, /id = 'pages-format-painter'/);
  assert.match(app, /function capturePagesFormatPainter/);
  assert.match(app, /function applyPagesFormatPainter/);
  assert.match(app, /editor\.addEventListener\('mouseup'/);
  assert.match(app, /editor\.addEventListener\('keyup'/);
  assert.match(css, /\.pages-format-painter\[aria-pressed="true"\]/);
});

test('Escape cancels the active Format Painter mode', () => {
  assert.match(app, /event\.key === 'Escape'.*stopPagesFormatPainter/);
});

test('captures selected text formatting and applies it only to a selected target range', () => {
  assert.match(app, /function pagesFormatPainterColorToHex/);
  assert.match(app, /function capturePagesFormatPainterInlineStyle/);
  assert.match(app, /selection\.isCollapsed/);
  assert.match(app, /applyPagesInlineFormat\('font-family'/);
  assert.match(app, /applyPagesInlineFormat\('font-size'/);
  assert.match(app, /applyPagesInlineFormat\('color'/);
  assert.match(app, /applyPagesInlineFormat\('background-color'/);
  assert.match(app, /targetHasTextSelection/);
  assert.match(app, /document\.execCommand\(command, false, null\)/);
});
