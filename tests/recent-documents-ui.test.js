'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Start page provides local recent documents without exposing full paths', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const fragment of [
    'data-pages-file-action="start"',
    'id="pages-recent-documents"',
    'id="pages-recent-clear"',
    'role="list"',
    'aria-label="Recent documents"'
  ]) assert.ok(html.includes(fragment), `Missing Start page element: ${fragment}`);
  for (const fragment of [
    'function renderPagesRecentDocuments',
    'function openRecentPagesDocument',
    'function showPagesStartBackstage',
    'window.brightdesk.listRecentDocuments',
    'window.brightdesk.openRecentDocument',
    'window.brightdesk.setRecentDocumentPinned',
    'window.brightdesk.removeRecentDocument',
    'window.brightdesk.clearRecentDocuments',
    'record.available !== true',
    'record.displayName'
  ]) assert.ok(app.includes(fragment), `Missing Recent document behaviour: ${fragment}`);
  assert.ok(!app.includes('record.filePath'));
});

test('Recent document controls use accessible open, pin, remove and clear actions', () => {
  const app = read('app.js');
  for (const fragment of [
    "button.dataset.pagesRecentAction === 'open'",
    "button.dataset.pagesRecentAction === 'pin'",
    "button.dataset.pagesRecentAction === 'remove'",
    "button.dataset.pagesRecentAction",
    "await window.brightdesk.clearRecentDocuments()",
    "This will not delete any files."
  ]) assert.ok(app.includes(fragment), `Missing recent action: ${fragment}`);
  assert.ok(app.includes("open.setAttribute('aria-label'"));
  assert.ok(app.includes("pin.setAttribute('aria-label'"));
  assert.ok(app.includes("remove.setAttribute('aria-label'"));
});

test('Recent document IPC actions validate the renderer and keep file paths in the main process', () => {
  const main = read('main.js');
  const preload = read('preload.js');
  for (const channel of [
    'recent-documents:list',
    'recent-documents:open',
    'recent-documents:pin',
    'recent-documents:remove',
    'recent-documents:clear'
  ]) {
    assert.ok(main.includes(`ipcMain.handle('${channel}'`), `missing main handler ${channel}`);
  }
  assert.ok(main.includes('if (!senderIsMain(event)) throw new Error(\'Invalid sender.\')'));
  assert.ok(main.includes('recentDocumentsService.resolvePath(id)'));
  assert.ok(main.includes('openLocalOfficeDocument(filePath)'));
  assert.ok(preload.includes("ipcRenderer.invoke('recent-documents:list')"));
  assert.ok(preload.includes("ipcRenderer.invoke('recent-documents:open', id)"));
  assert.ok(preload.includes("ipcRenderer.invoke('recent-documents:pin', { id, pinned })"));
  assert.ok(preload.includes("ipcRenderer.invoke('recent-documents:remove', id)"));
  assert.ok(preload.includes("ipcRenderer.invoke('recent-documents:clear')"));
});

test('Opening or saving local files updates recent history without logging paths', () => {
  const main = read('main.js');
  assert.ok(main.includes('async function rememberRecentDocument(filePath)'));
  assert.ok(main.includes('async function openLocalOfficeDocument(filePath)'));
  assert.ok(main.includes('await rememberRecentDocument(filePath)'));
  assert.ok(main.includes("console.warn('Recent document history could not be updated.')"));
  assert.ok(main.includes("recentDocumentsService = new RecentDocumentsService(app.getPath('userData'))"));
});

test('Recent file controls and rows have responsive light and dark styling', () => {
  const css = read('styles.css');
  for (const fragment of [
    '.pages-file-recent',
    '.pages-recent-entry',
    '.pages-recent-open:focus-visible',
    '.pages-recent-action:focus-visible',
    '.pages-recent-unavailable',
    'html.pages-dark-mode .pages-recent-open',
    '@media(max-width:640px)'
  ]) assert.ok(css.includes(fragment), `Missing Recent list styling: ${fragment}`);
});
