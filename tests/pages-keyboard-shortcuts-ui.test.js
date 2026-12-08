'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = name => fs.readFileSync(require('node:path').join(__dirname, '..', 'src', name), 'utf8');

test('File Backstage exposes an accessible local keyboard shortcut Options workspace', () => {
  const html = read('index.html');
  assert.match(html, /data-pages-file-action="options">Options<\/button>/);
  assert.match(html, /id="pages-options-panel"[^>]*aria-labelledby="pages-options-title"[^>]*hidden/);
  assert.match(html, /id="pages-shortcut-search"[^>]*type="search"/);
  assert.match(html, /id="pages-shortcut-command"[^>]*aria-describedby="pages-shortcut-list-help"/);
  assert.match(html, /id="pages-shortcut-capture"[^>]*aria-pressed="false"/);
  assert.match(html, /id="pages-shortcut-capture-status" role="status" aria-live="polite"/);
  assert.match(html, /id="pages-shortcut-assign"[^>]*disabled/);
  assert.match(html, /id="pages-shortcut-remove"/);
  assert.match(html, /id="pages-shortcut-reset-command"/);
  assert.match(html, /id="pages-shortcut-reset-all"/);
  assert.match(html, /id="pages-shortcut-export"/);
  assert.match(html, /id="pages-shortcut-import-file" type="file" accept="application\/json,.json"/);
  assert.match(html, /id="pages-shortcut-settings-status"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('Pages loads the keyboard shortcut registry before the application controller', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('pages-keyboard-shortcuts.js') < html.indexOf('app.js'));
});

test('File Options opens and closes the local shortcut workspace without changing document content', () => {
  const app = read('app.js');
  assert.match(app, /function openPagesOptionsBackstage\(view\s*=\s*'keyboard'\)\s*\{/);
  assert.match(app, /case 'options':\s+openPagesOptionsBackstage\(\)/);
  assert.match(app, /\$\('pages-options-panel'\)\.hidden = false/);
  assert.match(app, /\$\('pages-options-panel'\)\.hidden = true/);
  assert.match(app, /function closePagesBackstage\(\)/);
});

test('keyboard shortcuts resolve through the shared registry and stable command IDs', () => {
  const app = read('app.js');
  assert.match(app, /pagesKeyboardShortcuts\.resolveShortcutCommand\(\s*pagesShortcutSettings, event, pagesShortcutPlatform/);
  assert.match(app, /function executePagesKeyboardCommand\(commandId, event\)/);
  for (const id of ['save','new-document','open-document','print','open-file-backstage','open-command-search','find','replace','bold','italic','underline','undo','redo','insert-page-break','toggle-ribbon']) {
    assert.ok(app.includes(`case '${id}'`), `missing command handler for ${id}`);
  }
  assert.doesNotMatch(app, /event\.key\.toLowerCase\(\) === 'n'/);
  assert.doesNotMatch(app, /event\.key\.toLowerCase\(\) === 'p'/);
});

test('shortcut preferences are local, versioned and rejected before replacement when invalid', () => {
  const app = read('app.js');
  assert.match(app, /PAGES_SHORTCUT_SETTINGS_KEY = 'brightdesk-pages-keyboard-shortcuts-v1'/);
  assert.match(app, /localStorage\.getItem\(PAGES_SHORTCUT_SETTINGS_KEY\)/);
  assert.match(app, /localStorage\.setItem\(PAGES_SHORTCUT_SETTINGS_KEY, JSON\.stringify\(settings\)\)/);
  assert.match(app, /pagesKeyboardShortcuts\.validateSettings\(candidate, pagesShortcutPlatform\)/);
  assert.match(app, /file\.size > 65536/);
  assert.match(app, /if \(!validation\.ok\)/);
  assert.match(app, /if \(!confirm\('Import shortcut settings for '/);
});

test('shortcut conflicts require explicit replacement confirmation', () => {
  const app = read('app.js');
  assert.match(app, /result\.reason === 'conflict'/);
  assert.match(app, /Replace that assignment\?/);
  assert.match(app, /replaceConflict: true/);
  assert.match(app, /pagesShortcutCapturing/);
  assert.match(app, /event\.stopPropagation\(\)/);
});

test('the Options panel exports and imports only local JSON shortcut settings', () => {
  const app = read('app.js');
  assert.match(app, /Brightdesk-Pages-Keyboard-Shortcuts\.json/);
  assert.match(app, /new Blob\(\[JSON\.stringify\(pagesShortcutSettings, null, 2\)/);
  assert.match(app, /async function importPagesShortcutSettings\(file\)/);
  assert.match(app, /await file\.text\(\)/);
  assert.match(app, /URL\.createObjectURL\(blob\)/);
  assert.doesNotMatch(app, /fetch\(.*shortcut/i);
});
