'use strict';

const MAX_DICTATION_INSERTION_LENGTH = 100_000;

function isNodeInside(editor, node) {
  return Boolean(node && (node === editor || editor.contains(node)));
}

function hasReadOnlyAncestor(editor, node) {
  let current = node?.nodeType === 1 ? node : node?.parentElement || node?.parentNode;
  while (current && current !== editor) {
    if (current.nodeType === 1 && current.getAttribute?.('contenteditable') === 'false') {
      return true;
    }
    current = current.parentElement || current.parentNode;
  }
  return false;
}

function createDictationInsertionController({
  document,
  editor,
  getDocumentIdentity,
  getDocumentRevision,
  maximumTextLength = MAX_DICTATION_INSERTION_LENGTH
} = {}) {
  if (!document || typeof document.getSelection !== 'function') {
    throw new TypeError('A document with Selection support is required.');
  }
  if (!editor || editor.ownerDocument !== document || typeof editor.contains !== 'function') {
    throw new TypeError('A contenteditable editor in the supplied document is required.');
  }
  if (typeof getDocumentIdentity !== 'function' || typeof getDocumentRevision !== 'function') {
    throw new TypeError('Document identity and revision callbacks are required.');
  }
  if (!Number.isSafeInteger(maximumTextLength) || maximumTextLength < 1 ||
      maximumTextLength > MAX_DICTATION_INSERTION_LENGTH) {
    throw new RangeError('The dictation text limit must be between 1 and 100,000 characters.');
  }

  const issuedLeases = new WeakSet();
  const consumedLeases = new WeakSet();

  function contextIsValid() {
    const identity = getDocumentIdentity();
    const revision = getDocumentRevision();
    return identity !== null && identity !== undefined &&
      Number.isSafeInteger(revision) && revision >= 0;
  }

  function captureLease() {
    if (!editor.isConnected || editor.isContentEditable !== true || !contextIsValid()) {
      return { ok: false, reason: 'editor-unavailable' };
    }

    const selection = document.getSelection();
    if (!selection || selection.rangeCount !== 1) {
      return { ok: false, reason: 'selection-unavailable' };
    }

    const range = selection.getRangeAt(0);
    if (!range || !isNodeInside(editor, range.startContainer) ||
        !isNodeInside(editor, range.endContainer) ||
        !isNodeInside(editor, range.commonAncestorContainer) ||
        hasReadOnlyAncestor(editor, range.startContainer) ||
        hasReadOnlyAncestor(editor, range.endContainer)) {
      return { ok: false, reason: 'selection-outside-editable-text' };
    }

    const identity = getDocumentIdentity();
    const revision = getDocumentRevision();
    if (identity === null || identity === undefined ||
        !Number.isSafeInteger(revision) || revision < 0) {
      return { ok: false, reason: 'document-context-unavailable' };
    }

    const lease = Object.freeze({
      editor,
      documentIdentity: identity,
      documentRevision: revision,
      range: range.cloneRange()
    });
    issuedLeases.add(lease);
    return { ok: true, lease };
  }

  function validateLease(lease) {
    if (!lease || typeof lease !== 'object' || !issuedLeases.has(lease) || consumedLeases.has(lease)) {
      return { ok: false, reason: 'invalid-or-consumed-lease' };
    }
    if (!editor.isConnected || lease.editor !== editor) {
      return { ok: false, reason: 'editor-unavailable' };
    }
    if (getDocumentIdentity() !== lease.documentIdentity) {
      return { ok: false, reason: 'document-changed' };
    }
    const revision = getDocumentRevision();
    if (!Number.isSafeInteger(revision) || revision !== lease.documentRevision) {
      return { ok: false, reason: 'document-edited-during-dictation' };
    }
    const range = lease.range;
    if (!range || !isNodeInside(editor, range.startContainer) ||
        !isNodeInside(editor, range.endContainer) ||
        !isNodeInside(editor, range.commonAncestorContainer) ||
        hasReadOnlyAncestor(editor, range.startContainer) ||
        hasReadOnlyAncestor(editor, range.endContainer)) {
      return { ok: false, reason: 'saved-selection-no-longer-valid' };
    }
    return { ok: true };
  }

  function insertFinalText(lease, text) {
    if (typeof text !== 'string') {
      return { ok: false, reason: 'invalid-text' };
    }
    if (text.length === 0 || !text.trim()) {
      return { ok: false, reason: 'empty-text' };
    }
    if (text.length > maximumTextLength) {
      return { ok: false, reason: 'text-too-long' };
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\r\n\t]/u.test(text)) {
      return { ok: false, reason: 'text-requires-structural-editing' };
    }

    const validation = validateLease(lease);
    if (!validation.ok) return validation;

    const selection = document.getSelection();
    if (!selection || typeof selection.removeAllRanges !== 'function' ||
        typeof selection.addRange !== 'function' ||
        typeof document.execCommand !== 'function') {
      return { ok: false, reason: 'undoable-text-insertion-unavailable' };
    }

    editor.focus();
    selection.removeAllRanges();
    selection.addRange(lease.range.cloneRange());

    // Use the editor's native text-insertion command so the whole final result
    // is one plain-text edit and remains in the browser's normal Undo history.
    // Never fall back to innerHTML or an untracked Range mutation.
    consumedLeases.add(lease);
    let inserted = false;
    try {
      inserted = document.execCommand('insertText', false, text) === true;
    } catch {
      inserted = false;
    }
    if (!inserted) {
      consumedLeases.delete(lease);
      return { ok: false, reason: 'undoable-text-insertion-failed' };
    }

    return { ok: true, insertedLength: text.length };
  }

  return Object.freeze({
    captureLease,
    validateLease,
    insertFinalText,
    maximumTextLength
  });
}

const api = Object.freeze({
  MAX_DICTATION_INSERTION_LENGTH,
  createDictationInsertionController
});

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagesDictationInsertion = api;
