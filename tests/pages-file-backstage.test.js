'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const keyboardShortcuts = require('../src/pages-keyboard-shortcuts');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages File backstage is part of the current accessible ribbon shell', () => {
  const html = read('index.html');
  const app = read('app.js');
  const styles = read('styles.css');

  assert.ok(html.includes('id="pages-file-button"'));
  assert.ok(html.includes('id="pages-file-backstage"'));
  assert.ok(html.includes('data-pages-file-action="start"'));
  assert.ok(html.includes('id="pages-recent-documents"'));
  assert.ok(html.includes('id="pages-recent-clear"'));
  assert.ok(html.includes('id="pages-file-back"'));
  assert.ok(html.includes('aria-orientation="horizontal"'));
  assert.ok(html.includes('role="tabpanel"'));
  assert.ok(styles.includes('.pages-file-open > :not(#pages-file-backstage)'));
  assert.ok(app.includes("pagesRibbonControls.executeQuickCommand(command"));
  assert.ok(app.includes("pagesRibbonControls.getNextTabKey(availableTabs, tabKey, event.key)"));
});

test('File actions are connected to real local Pages operations', () => {
  const html = read('index.html');
  const app = read('app.js');
  const actions = ['start', 'new', 'open', 'save', 'save-project', 'export', 'pdf', 'print'];

  for (const action of actions) {
    assert.ok(html.includes(`data-pages-file-action="${action}"`), `missing File action ${action}`);
    assert.ok(app.includes(`case '${action}'`), `missing handler for ${action}`);
  }

  assert.ok(app.includes("$('pages-file-button').addEventListener('click', openPagesBackstage)"));
  assert.ok(app.includes("$('pages-file-back').addEventListener('click', closePagesBackstage)"));
  assert.ok(app.includes("button.addEventListener('click', () => { void executePagesFileAction(button.dataset.pagesFileAction); })"));
  assert.ok(app.includes('function openPagesBackstage()'));
  assert.ok(app.includes('function closePagesBackstage()'));
});

test('New does not replace the current document unless its save succeeds or it is empty', () => {
  const app = read('app.js');
  const start = app.indexOf("async function executePagesFileAction(action)");
  const end = app.indexOf("\nfunction setApp(app)", start);
  assert.ok(start >= 0 && end > start);
  const action = app.slice(start, end);
  const newStart = action.indexOf("case 'new':");
  const newEnd = action.indexOf("case 'open':", newStart);
  const newAction = action.slice(newStart, newEnd);

  assert.ok(newAction.includes('pageHasRecoverableState(activeDoc())'));
  assert.ok(newAction.includes('const saved = await saveProject()'));
  assert.ok(newAction.indexOf('if (!saved) return false') < newAction.indexOf('await clearPageRecoverySnapshot()'));
  assert.ok(newAction.includes('state.docs.pages = clone(defaults.pages)'));
  assert.ok(newAction.includes('editor.focus()'));
});

test('File actions preserve cancellation and failure results', () => {
  const app = read('app.js');
  const start = app.indexOf("async function executePagesFileAction(action)");
  const end = app.indexOf("\nfunction setApp(app)", start);
  const action = app.slice(start, end);

  assert.ok(action.includes('return await openFile()'));
  assert.ok(action.includes('return await exportCurrent()'));
  assert.ok(action.includes('return await exportPdf()'));
  assert.ok(app.includes('if (!data) return false;'));
  assert.ok(app.includes('async function importOpenedFile(data)'));
  assert.ok(app.includes('async function openRecentPagesDocument(id)'));
  assert.ok(app.includes('catch(error){alert(`Export failed: ${error.message}`);return false;}'));
  assert.ok(app.includes('if(result?.canceled)return false;'));
});

test('Returning from File restores the previous focus and keeps Escape support', () => {
  const app = read('app.js');
  assert.ok(app.includes('pagesFileReturnFocus = active'));
  assert.ok(app.includes('if (target?.isConnected && !target.closest(\'[hidden]\')) target.focus()'));
  assert.ok(app.includes("state.fileBackstageOpen && event.key === 'Escape'"));
  assert.ok(app.includes('closePagesBackstage()'));
});

test('File uses Word-familiar New, Print and File shortcuts through the shared registry', () => {
  const app = read('app.js');
  const windows = keyboardShortcuts.getDefaultSettings('win32').assignments;
  const mac = keyboardShortcuts.getDefaultSettings('darwin').assignments;
  assert.deepEqual(windows['open-file-backstage'], ['Alt+KeyF']);
  assert.deepEqual(windows['new-document'], ['Ctrl+KeyN']);
  assert.deepEqual(windows.print, ['Ctrl+KeyP']);
  assert.deepEqual(mac['open-file-backstage'], ['Meta+Alt+KeyF']);
  assert.deepEqual(mac['new-document'], ['Meta+KeyN']);
  assert.deepEqual(mac.print, ['Meta+KeyP']);
  assert.ok(app.includes("case 'open-file-backstage':"));
  assert.ok(app.includes("case 'new-document':"));
  assert.ok(app.includes("case 'print':"));
  assert.ok(app.includes('pagesKeyboardShortcuts.resolveShortcutCommand('));
  assert.ok(app.includes("executePagesFileAction('new')"));
  assert.ok(app.includes("executePagesFileAction('print')"));
});
