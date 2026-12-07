'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages has a persistent accessible status bar with page count, word count and zoom controls', () => {
  const html = read('index.html');
  const styles = read('styles.css');
  assert.ok(html.includes('id="pages-status-bar"'));
  assert.ok(html.includes('id="pages-status-page-count"'));
  assert.ok(html.includes('id="pages-status-word-count"'));
  assert.ok(html.includes('id="pages-status-zoom"'));
  assert.ok(html.includes('data-pages-zoom="-10"'));
  assert.ok(html.includes('data-pages-zoom="reset"'));
  assert.ok(html.includes('data-pages-zoom="10"'));
  assert.ok(styles.includes('.pages-status-bar'));
});

test('Pages status reports real page numbers from pagination data and current visible page', () => {
  const app = read('app.js');
  assert.ok(app.includes('function getCurrentPagesPageNumber()'));
  assert.ok(app.includes("editor.querySelectorAll('.pages-document-page[data-page-number]')"));
  assert.ok(app.includes("page.dataset.pageNumber"));
  assert.ok(app.includes('function updatePagesStatusBar()'));
  assert.ok(app.includes("editor.querySelectorAll('.pages-document-page[data-page-number]')"));
});

test('Pages status word count uses current editor text and zoom reflects the actual editor zoom state', () => {
  const app = read('app.js');
  assert.ok(app.includes('(editor.innerText.trim().match(/\\S+/g) || []).length'));
  assert.ok(app.includes("$('pages-status-zoom').textContent = `${state.editorZoom}%`"));
  assert.ok(app.includes('state.editorZoom = Math.max(70, Math.min(160'));
});

test('Pages refreshes the status after pagination, text edits, selection changes and workspace rendering', () => {
  const app = read('app.js');
  const paginationStart = app.indexOf('function paginatePagesDocument()');
  const paginationEnd = app.indexOf('\nfunction schedulePagesPagination()', paginationStart);
  assert.ok(app.slice(paginationStart, paginationEnd).includes('updatePagesStatusBar()'));
  const inputStart = app.indexOf("editor.addEventListener('input'");
  const inputEnd = app.indexOf("\n$('pages-outline-search')", inputStart);
  assert.ok(app.slice(inputStart, inputEnd).includes('updatePagesStatusBar()'));
  assert.ok(app.includes("document.addEventListener('selectionchange', updatePagesStatusBar)"));
  assert.ok(app.includes('updatePagesStatusBar();'));
});

test('Pages status zoom buttons invoke the existing bounded zoom controls', () => {
  const app = read('app.js');
  assert.ok(app.includes("document.querySelectorAll('[data-pages-zoom]')"));
  assert.ok(app.includes("button.dataset.pagesZoom === 'reset'"));
  assert.ok(app.includes('changeEditorZoom(Number(button.dataset.pagesZoom))'));
  assert.ok(app.includes('applyEditorZoom()'));
});


test('Pages chooses the caret page first and otherwise falls back to the page nearest the viewport centre', () => {
  const app = read('app.js');
  assert.ok(app.includes('const selection = window.getSelection()'));
  assert.ok(app.includes("anchor?.closest?.('.pages-document-page[data-page-number]')"));
  assert.ok(app.includes("const column = editor.closest('.pages-editor-column')"));
  assert.ok(app.includes('const viewportCentre = columnRect.top'));
  assert.ok(app.includes('Math.abs(centre - viewportCentre)'));
});

test('Pages status bar zoom slider stays in sync and uses the same bounded zoom state', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');
  assert.ok(html.includes('id="pages-status-zoom-slider"'));
  assert.ok(html.includes('type="range"'));
  assert.ok(app.includes("$('pages-status-zoom-slider').addEventListener('input'"));
  assert.ok(app.includes("slider.value = String(state.editorZoom)"));
  assert.ok(app.includes('Math.max(70, Math.min(160, Number(event.target.value) || 100))'));
  assert.ok(styles.includes('.pages-status-zoom-slider'));
});
test('Pages refreshes visible-page status while scrolling and resizing without unbounded event work', () => {
  const app = read('app.js');
  assert.ok(app.includes('function schedulePagesStatusBarUpdate()'));
  assert.ok(app.includes('window.requestAnimationFrame'));
  assert.ok(app.includes("document.querySelector('.pages-editor-column')?.addEventListener('scroll', schedulePagesStatusBarUpdate"));
  assert.ok(app.includes('window.addEventListener(\'resize\', schedulePagesStatusBarUpdate)'));
});
