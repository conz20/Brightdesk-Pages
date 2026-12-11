'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  createDictationInsertionController,
  MAX_DICTATION_INSERTION_LENGTH
} = require('../src/pages-dictation-insertion');

function makeHarness({
  documentIdentity = { id: 'document-1' },
  documentRevision = 0,
  insideEditor = true,
  readOnly = false,
  execResult = true,
  maximumTextLength = MAX_DICTATION_INSERTION_LENGTH
} = {}) {
  const textNode = { nodeType: 3, isConnected: true, parentElement: null };
  const readOnlyElement = {
    nodeType: 1,
    isConnected: true,
    parentElement: null,
    getAttribute(name) { return name === 'contenteditable' && readOnly ? 'false' : null; }
  };
  const editor = {
    ownerDocument: null,
    isConnected: true,
    isContentEditable: true,
    focusCalls: 0,
    contains(node) {
      return node === this || (insideEditor && (node === textNode || node === readOnlyElement));
    },
    focus() { this.focusCalls += 1; }
  };
  readOnlyElement.parentElement = editor;
  textNode.parentElement = readOnly ? readOnlyElement : editor;

  const range = {
    startContainer: textNode,
    endContainer: textNode,
    commonAncestorContainer: editor,
    cloneCalls: 0,
    cloneRange() {
      this.cloneCalls += 1;
      return {
        startContainer: this.startContainer,
        endContainer: this.endContainer,
        commonAncestorContainer: this.commonAncestorContainer,
        cloneRange: this.cloneRange
      };
    }
  };
  const selection = {
    rangeCount: 1,
    range,
    removed: 0,
    added: [],
    getRangeAt(index) {
      if (index !== 0) throw new RangeError('only one selection range exists');
      return this.range;
    },
    removeAllRanges() { this.removed += 1; this.added = []; },
    addRange(next) { this.added.push(next); }
  };
  const calls = [];
  const document = {
    getSelection() { return selection; },
    execCommand(...args) {
      calls.push(args);
      return execResult;
    }
  };
  editor.ownerDocument = document;

  const controller = createDictationInsertionController({
    document,
    editor,
    getDocumentIdentity: () => documentIdentity,
    getDocumentRevision: () => documentRevision,
    maximumTextLength
  });

  return {
    controller,
    editor,
    document,
    selection,
    range,
    calls,
    setDocumentIdentity(value) { documentIdentity = value; },
    setDocumentRevision(value) { documentRevision = value; },
    setSelectionInside(value) { insideEditor = value; },
    setEditorConnected(value) { editor.isConnected = value; },
    setReadOnly(value) { readOnly = value; readOnlyElement.getAttribute = name => name === 'contenteditable' && readOnly ? 'false' : null; }
  };
}

test('captures a saved insertion point only inside the live Pages editor', () => {
  const harness = makeHarness();
  const result = harness.controller.captureLease();

  assert.equal(result.ok, true);
  assert.equal(harness.controller.validateLease(result.lease).ok, true);
  assert.equal(harness.range.cloneCalls, 1);
});

test('inserts final speech as plain text through one native undoable insertion command', () => {
  const harness = makeHarness();
  const acquired = harness.controller.captureLease();

  const result = harness.controller.insertFinalText(acquired.lease, '<script>alert("not HTML")</script>');

  assert.deepEqual(result, { ok: true, insertedLength: 34 });
  assert.equal(harness.editor.focusCalls, 1);
  assert.equal(harness.selection.removed, 1);
  assert.equal(harness.selection.added.length, 1);
  assert.deepEqual(harness.calls, [['insertText', false, '<script>alert("not HTML")</script>']]);
  assert.equal(harness.controller.insertFinalText(acquired.lease, 'replay').reason, 'invalid-or-consumed-lease');
});

test('refuses to insert when the active document changes during dictation', () => {
  const harness = makeHarness();
  const acquired = harness.controller.captureLease();
  harness.setDocumentIdentity({ id: 'document-2' });

  assert.equal(harness.controller.insertFinalText(acquired.lease, 'stale text').reason, 'document-changed');
  assert.equal(harness.calls.length, 0);
});

test('refuses to insert when the document is edited after the insertion point is leased', () => {
  const harness = makeHarness();
  const acquired = harness.controller.captureLease();
  harness.setDocumentRevision(1);

  assert.equal(harness.controller.insertFinalText(acquired.lease, 'stale text').reason, 'document-edited-during-dictation');
  assert.equal(harness.calls.length, 0);
});

test('refuses to insert into a detached editor or a selection outside the editor', () => {
  const detached = makeHarness();
  const detachedLease = detached.controller.captureLease().lease;
  detached.setEditorConnected(false);
  assert.equal(detached.controller.insertFinalText(detachedLease, 'text').reason, 'editor-unavailable');

  const outside = makeHarness({ insideEditor: false });
  assert.equal(outside.controller.captureLease().reason, 'selection-outside-editable-text');
});

test('refuses to capture or insert inside contenteditable=false document objects', () => {
  const harness = makeHarness({ readOnly: true });
  assert.equal(harness.controller.captureLease().reason, 'selection-outside-editable-text');
});

test('empty, oversized, newline and control-character text are rejected', () => {
  const harness = makeHarness({ maximumTextLength: 5 });
  const acquired = harness.controller.captureLease();
  assert.equal(harness.controller.insertFinalText(acquired.lease, '').reason, 'empty-text');
  assert.equal(harness.controller.insertFinalText(acquired.lease, '     ').reason, 'empty-text');
  assert.equal(harness.controller.insertFinalText(acquired.lease, '123456').reason, 'text-too-long');
  assert.equal(harness.controller.insertFinalText(acquired.lease, 'line one\nline two').reason, 'text-requires-structural-editing');
  assert.equal(harness.controller.insertFinalText(acquired.lease, 'bad\u0001text').reason, 'text-requires-structural-editing');
  assert.equal(harness.calls.length, 0);
});

test('unavailable native insertion fails closed instead of mutating the DOM outside Undo', () => {
  const harness = makeHarness({ execResult: false });
  const acquired = harness.controller.captureLease();

  assert.equal(harness.controller.insertFinalText(acquired.lease, 'final transcript').reason, 'undoable-text-insertion-failed');
  assert.deepEqual(harness.calls, [['insertText', false, 'final transcript']]);
});

test('construction rejects missing editor context and unsafe length limits', () => {
  assert.throws(() => createDictationInsertionController({}), /document with Selection support/i);
  const harness = makeHarness();
  assert.throws(() => createDictationInsertionController({
    document: harness.document,
    editor: harness.editor,
    getDocumentIdentity: () => ({}),
    getDocumentRevision: () => 0,
    maximumTextLength: MAX_DICTATION_INSERTION_LENGTH + 1
  }), /between 1 and 100,000/i);
});

test('Pages exposes the lease only from its active document editor', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /pagesDictationInsertionApi\.createDictationInsertionController/);
  assert.match(app, /getDocumentIdentity: \(\) => state\.docs\.pages/);
  assert.match(app, /getDocumentRevision: \(\) => pagesDocumentRevision/);
  assert.match(app, /captureInsertionLease\(\)/);
  assert.match(app, /insertFinalText\(lease, text\)/);
  assert.match(app, /state\.app !== 'pages' \|\| state\.view !== 'workspace'/);
});

test('Pages invalidates a saved insertion lease when the editor is edited or left', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  assert.match(app, /editor\.addEventListener\('input',[\s\S]*?pagesDocumentRevision \+= 1/);
  assert.match(app, /function setApp\(app\)[\s\S]*?pagesDocumentRevision \+= 1/);
  assert.match(app, /function commitPagesSearchReplacement\(\)[\s\S]*?pagesDocumentRevision \+= 1/);
});

test('Pages loads the local insertion boundary before the application code', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  assert.match(html, /<script src="pages-dictation-insertion\.js"><\/script>\s*<script src="app\.js"><\/script>/);
});

test('the insertion boundary never opens a microphone or performs network requests', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages-dictation-insertion.js'), 'utf8');
  assert.doesNotMatch(source, /getUserMedia|fetch\s*\(|XMLHttpRequest|WebSocket|innerHTML/);
  assert.match(source, /execCommand\('insertText'/);
});
