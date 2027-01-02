/* global editor, state, pagesIsTracking, persist */
// Puts things right while someone types in Pages. Each correction is a step of its own, so Undo takes back only that.
window.BrightdeskPagesTypingWindow = (() => {
  'use strict';

  const KEY = 'brightdesk-pages-typing-v1';
  const CHOICES = [
    ['quotes', 'Curly quotes'],
    ['words', 'Correct common slips, dashes and signs (English)'],
    ['capitals', 'Start sentences with a capital letter'],
    ['blocks', 'Make lists and headings from - , 1. and #']
  ];
  const on = Object.fromEntries(CHOICES.map(([id]) => [id, true]));
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || '{}');
    CHOICES.forEach(([id]) => {
      if (typeof kept[id] === 'boolean') on[id] = kept[id];
    });
  } catch (error) {
    console.warn('The typing choices could not be read, so all of them are on.', error);
  }
  let busy = false;
  let held = false;
  let last = null;

  // The line the caret is in, and the words before the caret.
  function writing() {
    const selection = window.getSelection();
    if (!selection.isCollapsed || !selection.anchorNode || !editor.contains(selection.anchorNode)) return null;
    const { anchorNode: node, anchorOffset: offset } = selection;
    if (node.nodeType !== Node.TEXT_NODE) return null;
    const line = node.parentElement.closest('p, h1, h2, h3, h4, h5, h6, li, blockquote, td, th, div');
    if (!line || node.parentElement.closest('code, pre, .pages-toc')) return null;
    const range = document.createRange();
    range.setStart(line, 0);
    range.setEnd(node, offset);
    return { node, offset, line, before: range.toString() };
  }
  function choose(node, from, to) {
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  function put({ node, offset, line }, fix) {
    const end = offset - fix.after;
    // Letters in different styles are left as they are, because one correction cannot keep them all.
    if (end - fix.length < 0) return;
    busy = true;
    try {
      if (fix.block) {
        if (line.tagName !== 'P' && line.tagName !== 'DIV') return;
        choose(node, end - fix.length, end);
        document.execCommand('delete');
        if (fix.block.startsWith('H')) document.execCommand('formatBlock', false, fix.block);
        else document.execCommand(fix.block === 'bullets' ? 'insertUnorderedList' : 'insertOrderedList');
        persist();
        return;
      }
      choose(node, end - fix.length, end);
      last = { before: window.getSelection().toString(), after: fix.after };
      document.execCommand('insertText', false, fix.text);
      for (let step = 0; step < fix.after; step += 1) window.getSelection().modify('move', 'forward', 'character');
    } finally {
      busy = false;
    }
  }
  const ready = () => !busy && state.app === 'pages' && !pagesIsTracking();

  function putRight() {
    if (!ready()) return;
    const place = writing();
    const fix = place && window.BrightdeskPagesTyping.correct(place.before, on);
    if (fix) put(place, fix);
  }
  // A letter that a macro writes. The browser takes no second change while it is still making the first,
  // so the correction waits until the letter is in.
  function write(letter) {
    held = true;
    let isIn;
    try {
      isIn = document.execCommand('insertText', false, letter);
    } finally {
      held = false;
    }
    putRight();
    return isIn;
  }

  function start() {
    editor.addEventListener('input', event => {
      // Undo leaves the old word chosen, and the next key would wipe it. The caret goes back to where the writer was.
      if (event.inputType === 'historyUndo' && last && window.getSelection().toString() === last.before) {
        const selection = window.getSelection();
        selection.collapseToEnd();
        for (let step = 0; step < last.after; step += 1) selection.modify('move', 'forward', 'character');
        last = null;
        return;
      }
      if (held || event.isComposing || event.inputType !== 'insertText' || event.data?.length !== 1) return;
      putRight();
    });
    // Enter finishes a word too. The word is put right first, then the new line starts as usual.
    editor.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || !ready()) return;
      const place = writing();
      const fix = place && window.BrightdeskPagesTyping.correct(`${place.before}\n`, on);
      if (fix && !fix.block && fix.after) put(place, { ...fix, after: fix.after - 1 });
    });
  }

  const settings = () => ({
    title: 'While you type',
    items: CHOICES.map(([id, caption]) => ({
      caption,
      current: () => on[id],
      pick() {
        on[id] = !on[id];
        localStorage.setItem(KEY, JSON.stringify(on));
      }
    }))
  });
  return Object.freeze({ start, settings, write });
})();
