'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createAutosave } = require('../src/pages-autosave');
const { guardUnsavedClose } = require('../src/unsaved-close-guard');
const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

function notebook(enabled, works = () => true) {
  const page = { text: 'first', disk: 'first', last: null };
  const autosave = createAutosave({
    enabled,
    read: () => page.text,
    write: () => {
      if (!works()) return false;
      page.disk = page.text;
      return true;
    },
    onChange: status => {
      page.last = status;
    }
  });
  return { page, autosave };
}

test('with AutoSave on, every change is stored straight away', () => {
  const { page, autosave } = notebook(true);
  page.text = 'second';
  assert.equal(autosave.change(), true);
  assert.equal(page.disk, 'second');
  assert.equal(autosave.hasUnsavedChanges(), false);
});

test('with AutoSave off, nothing is stored until Save is used', () => {
  const { page, autosave } = notebook(false);
  page.text = 'second';
  autosave.change();
  assert.equal(page.disk, 'first');
  assert.equal(autosave.hasUnsavedChanges(), true);
  autosave.save();
  assert.equal(page.disk, 'second');
  assert.equal(autosave.hasUnsavedChanges(), false);
});

test('with AutoSave off, undoing back to the saved text leaves nothing unsaved', () => {
  const { page, autosave } = notebook(false);
  page.text = 'second';
  autosave.change();
  page.text = 'first';
  autosave.change();
  assert.equal(autosave.hasUnsavedChanges(), false);
});

test('switching AutoSave on stores waiting changes; switching it off stores nothing', () => {
  const { page, autosave } = notebook(false);
  page.text = 'second';
  autosave.change();
  autosave.setEnabled(true);
  assert.equal(page.disk, 'second');
  autosave.setEnabled(false);
  page.text = 'third';
  autosave.change();
  assert.equal(page.disk, 'second');
});

test('a failed save is reported and the changes stay marked as unsaved', () => {
  let works = false;
  const { page, autosave } = notebook(true, () => works);
  page.text = 'second';
  assert.equal(autosave.change(), false);
  assert.deepEqual(page.last, { enabled: true, unsaved: true, failed: true });
  works = true;
  assert.equal(autosave.save(), true);
  assert.equal(autosave.hasUnsavedChanges(), false);
});

function closingWindow(response, finishResult = true) {
  const log = [];
  let listener;
  let destroyed = false;
  const window = {
    on: (_name, handler) => {
      listener = handler;
    },
    isDestroyed: () => destroyed,
    close() {
      let prevented = false;
      listener({
        preventDefault: () => {
          prevented = true;
        }
      });
      if (!prevented) destroyed = true;
    }
  };
  const guard = guardUnsavedClose({
    window,
    showMessageBox: async () => {
      log.push('asked');
      return { response };
    },
    finish: async choice => {
      log.push(choice);
      return finishResult;
    },
    onCancelled: () => log.push('stayed open')
  });
  return { window, guard, log };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('a window with everything saved closes without a question', async () => {
  const { window, log } = closingWindow(0);
  window.close();
  await settle();
  assert.equal(window.isDestroyed(), true);
  assert.deepEqual(log, []);
});

test('closing with unsaved changes offers Save, Do not save and Cancel', async () => {
  for (const [response, expected, closed] of [
    [0, ['asked', 'save'], true],
    [1, ['asked', 'discard'], true],
    [2, ['asked', 'stayed open'], false]
  ]) {
    const { window, guard, log } = closingWindow(response);
    guard.setUnsaved(true);
    window.close();
    window.close();
    await settle();
    assert.deepEqual(log, expected);
    assert.equal(window.isDestroyed(), closed);
  }
});

test('the window stays open when saving fails', async () => {
  const { window, guard, log } = closingWindow(0, false);
  guard.setUnsaved(true);
  window.close();
  await settle();
  assert.equal(window.isDestroyed(), false);
  assert.deepEqual(log, ['asked', 'save', 'stayed open']);
});

test('the page has a labelled AutoSave switch and no other way round it', () => {
  assert.match(read('index.html'), /id="pages-autosave"[^>]*role="switch"[^>]*aria-checked="true"/);
  const app = read('app.js');
  // Only the writer that AutoSave controls may store documents, plus the first-run identity.
  assert.equal(app.match(/writeJsonValue\(localStorage, 'brightdesk-docs-v3'/g).length, 2);
  assert.ok(app.includes('if (pagesAutosave && !pagesAutosave.isEnabled()) return documentId;'));
});
