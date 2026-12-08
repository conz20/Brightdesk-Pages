'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const shortcuts = require('../src/pages-keyboard-shortcuts');

test('browser script exposes the same shortcut registry without CommonJS globals', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pages-keyboard-shortcuts.js'), 'utf8');
  const browserGlobal = {};
  vm.runInNewContext(source, browserGlobal, { filename: 'pages-keyboard-shortcuts.js' });
  assert.equal(typeof browserGlobal.BrightdeskPagesKeyboardShortcuts?.getDefaultSettings, 'function');
  assert.deepEqual(
    Array.from(browserGlobal.BrightdeskPagesKeyboardShortcuts.COMMANDS, command => command.id),
    shortcuts.COMMANDS.map(command => command.id)
  );
});

test('shortcut catalogue uses stable command IDs and provides Word-familiar defaults', () => {
  const ids = shortcuts.COMMANDS.map(command => command.id);
  assert.ok(ids.includes('save'));
  assert.ok(ids.includes('new-document'));
  assert.ok(ids.includes('open-document'));
  assert.ok(ids.includes('print'));
  assert.ok(ids.includes('find'));
  assert.ok(ids.includes('replace'));
  assert.ok(ids.includes('bold'));
  assert.ok(ids.includes('italic'));
  assert.ok(ids.includes('underline'));
  assert.ok(ids.includes('undo'));
  assert.ok(ids.includes('redo'));
  assert.ok(ids.includes('insert-page-break'));
  assert.ok(ids.includes('open-file-backstage'));
  assert.ok(ids.includes('open-command-search'));
  assert.equal(new Set(ids).size, ids.length);

  const windows = shortcuts.getDefaultSettings('win32');
  const mac = shortcuts.getDefaultSettings('darwin');
  assert.deepEqual(windows.assignments.save, ['Ctrl+KeyS']);
  assert.deepEqual(windows.assignments['new-document'], ['Ctrl+KeyN']);
  assert.deepEqual(windows.assignments['open-document'], ['Ctrl+KeyO']);
  assert.deepEqual(windows.assignments.print, ['Ctrl+KeyP']);
  assert.deepEqual(windows.assignments.find, ['Ctrl+KeyF']);
  assert.deepEqual(windows.assignments.replace, ['Ctrl+KeyH']);
  assert.deepEqual(windows.assignments.bold, ['Ctrl+KeyB']);
  assert.deepEqual(windows.assignments.italic, ['Ctrl+KeyI']);
  assert.deepEqual(windows.assignments.underline, ['Ctrl+KeyU']);
  assert.deepEqual(windows.assignments.undo, ['Ctrl+KeyZ']);
  assert.deepEqual(windows.assignments.redo, ['Ctrl+KeyY']);
  assert.deepEqual(mac.assignments.save, ['Meta+KeyS']);
  assert.deepEqual(mac.assignments.redo, ['Meta+Shift+KeyZ']);
  assert.notDeepEqual(mac.assignments.replace, windows.assignments.replace);
});

test('shortcut matching uses physical key codes and respects platform modifiers', () => {
  const event = { code: 'KeyS', key: 'ß', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
  assert.equal(shortcuts.getShortcutFromEvent(event, 'win32'), 'Ctrl+KeyS');
  assert.equal(shortcuts.getShortcutFromEvent({ ...event, ctrlKey: false, metaKey: true }, 'darwin'), 'Meta+KeyS');
  assert.equal(shortcuts.getShortcutFromEvent({ ...event, ctrlKey: false, metaKey: false }, 'win32'), null);
  assert.equal(shortcuts.getShortcutFromEvent({ ...event, altGraphKey: true }, 'win32'), null);
  assert.equal(shortcuts.getShortcutFromEvent({ ...event, getModifierState: name => name === 'AltGraph' }, 'win32'), null);
  assert.equal(shortcuts.getShortcutFromEvent({ ...event, isComposing: true }, 'win32'), null);
});

test('shortcut resolution selects the configured command without using display labels', () => {
  const windows = shortcuts.getDefaultSettings('win32');
  const mac = shortcuts.getDefaultSettings('darwin');
  assert.equal(shortcuts.resolveShortcutCommand(windows, {
    code: 'KeyS', key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false
  }, 'win32'), 'save');
  assert.equal(shortcuts.resolveShortcutCommand(mac, {
    code: 'KeyS', key: 's', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false
  }, 'darwin'), 'save');
  assert.equal(shortcuts.resolveShortcutCommand(windows, {
    code: 'KeyS', key: 's', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false
  }, 'win32'), null);
});

test('settings validation rejects unknown schema versions, commands, malformed and duplicate shortcuts', () => {
  const defaults = shortcuts.getDefaultSettings('win32');
  assert.equal(shortcuts.validateSettings({ schemaVersion: 2, assignments: {} }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({ schemaVersion: 1, assignments: { mystery: ['Ctrl+KeyM'] } }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({ schemaVersion: 1, assignments: { save: ['Ctrl+KeyS', 'Ctrl+KeyS'] } }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({ schemaVersion: 1, assignments: { save: ['KeyS'] } }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({ schemaVersion: 1, assignments: { save: ['Ctrl+KeyS'], undo: ['Ctrl+KeyS'] } }, 'win32').ok, false);
  assert.deepEqual(shortcuts.normaliseSettings({ schemaVersion: 2, assignments: {} }, 'win32'), defaults);
});

test('settings import rejects platform-reserved shortcuts and operating-system key sequences', () => {
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Alt+F4'] }
  }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+KeyQ'] }
  }, 'darwin').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Ctrl+Alt+Delete'] }
  }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+Space'] }
  }, 'darwin').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+KeyL'] }
  }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+Tab'] }
  }, 'linux').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Alt+Space'] }
  }, 'win32').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+Shift+Digit5'] }
  }, 'darwin').ok, false);
  assert.equal(shortcuts.validateSettings({
    schemaVersion: 1, assignments: { save: ['Meta+Alt+Escape'] }
  }, 'darwin').ok, false);
});

test('assigning an occupied shortcut requires explicit conflict replacement', () => {
  const current = shortcuts.getDefaultSettings('win32');
  const blocked = shortcuts.assignShortcut(current, 'bold', 'Ctrl+KeyS', { platform: 'win32' });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'conflict');
  assert.deepEqual(blocked.conflicts, ['save']);

  const replaced = shortcuts.assignShortcut(current, 'bold', 'Ctrl+KeyS', {
    platform: 'win32', replaceConflict: true
  });
  assert.equal(replaced.ok, true);
  assert.deepEqual(replaced.settings.assignments.save, []);
  assert.deepEqual(replaced.settings.assignments.bold, ['Ctrl+KeyB', 'Ctrl+KeyS']);
  assert.equal(shortcuts.resolveShortcutCommand(replaced.settings, {
    code: 'KeyS', key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false
  }, 'win32'), 'bold');
});

test('essential clipboard and select-all shortcuts cannot be reassigned', () => {
  for (const shortcut of ['Ctrl+KeyC','Ctrl+KeyX','Ctrl+KeyV','Ctrl+KeyA']) {
    const blocked = shortcuts.assignShortcut(shortcuts.getDefaultSettings('win32'), 'save', shortcut, {
      platform: 'win32', replaceConflict: true
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, 'reserved');
    assert.match(blocked.message, /essential editing shortcut/);
  }
});

test('reserved operating-system key combinations return clear explanations', () => {
  assert.match(shortcuts.getReservedReason('Meta+KeyL', 'win32'), /operating system or desktop environment/);
  assert.match(shortcuts.getReservedReason('Meta+Tab', 'linux'), /operating system or desktop environment/);
  assert.match(shortcuts.getReservedReason('Alt+Space', 'win32'), /window menu/);
  assert.match(shortcuts.getReservedReason('Meta+Alt+Escape', 'darwin'), /Force Quit/);
  assert.match(shortcuts.getReservedReason('Meta+Shift+Digit5', 'darwin'), /screenshot and recording/);
});

test('reserved shortcuts are rejected even when the user requests conflict replacement', () => {
  const result = shortcuts.assignShortcut(shortcuts.getDefaultSettings('darwin'), 'save', 'Meta+KeyQ', {
    platform: 'darwin', replaceConflict: true
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'reserved');
});

test('removing a shortcut changes only the selected command assignment', () => {
  const current = shortcuts.getDefaultSettings('win32');
  const updated = shortcuts.removeShortcut(current, 'save', 'Ctrl+KeyS', 'win32');
  assert.deepEqual(updated.assignments.save, []);
  assert.deepEqual(updated.assignments.undo, ['Ctrl+KeyZ']);
});

test('resetting one command and all commands restores platform defaults', () => {
  const current = shortcuts.getDefaultSettings('win32');
  const changed = shortcuts.assignShortcut(current, 'save', 'Ctrl+Shift+KeyS', { platform: 'win32' });
  assert.equal(changed.ok, true);
  assert.deepEqual(shortcuts.resetCommand(changed.settings, 'save', 'win32').assignments.save, ['Ctrl+KeyS']);
  assert.deepEqual(shortcuts.resetAll(changed.settings, 'win32'), shortcuts.getDefaultSettings('win32'));
});

test('shortcut labels use familiar Mac and Windows conventions', () => {
  assert.equal(shortcuts.formatShortcut('Meta+Shift+KeyZ', 'darwin'), '⌘ + Shift + Z');
  assert.equal(shortcuts.formatShortcut('Ctrl+KeyS', 'win32'), 'Ctrl + S');
  assert.equal(shortcuts.formatShortcut('Ctrl+F1', 'linux'), 'Ctrl + F1');
});
