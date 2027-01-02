/* global $, editor, state, activeDoc, safeHtml, serializePagesDocument, paginatePagesDocument, finishPagesFormattingChange, pagesTool, pagesToolStack, ribbonGroup, openPagesMenu, openPagesDialog, makePagesElement, makePagesField, putPagesCaretBack, rememberPagesEditorSelection, renderToolbar, setStatus, launchAppId, persist */
/* exported arrangePagesReview, addPagesReviewGroups, pagesIsTracking, trackPagesText, replacePagesTracked, undoPagesReview, readPagesFinalText, pagesHasReviewMarks */
// Comments, tracked changes and the pane beside the page.

const pagesReview = window.BrightdeskPagesReview;
const PAGES_REVIEWER_KEY = 'brightdesk-pages-reviewer';
const PAGES_INITIALS_KEY = 'brightdesk-pages-initials';
const PAGES_MARKUP = [
  ['all', 'All markup'],
  ['final', 'No markup'],
  ['original', 'Original']
];
const PAGES_REVIEW_STYLES = `
#editor ins { color: #1f5fbf; text-decoration: underline; text-underline-offset: 2px; }
#editor del { color: #b3261e; text-decoration: line-through; }
#editor:is([data-markup="final"], [data-markup="original"]) :is(ins, del) { color: inherit; text-decoration: none; }
#editor[data-markup="final"] del, #editor[data-markup="original"] ins { display: none; }
@media screen {
#editor [data-pages-comment] { background: #fff1bf; border-bottom: 2px solid #e0a800; }
#editor [data-pages-comment].is-current { background: #ffe08a; }
#editor [data-pages-comment*='"done":true'], #editor:not([data-markup="all"]) [data-pages-comment] { background: none; border-bottom: 0; }
html.pages-window .pages-comments { display: flex; flex: 0 0 290px; flex-direction: column; gap: 10px; box-sizing: border-box; min-height: 0; padding: 12px; overflow-y: auto; color: var(--pl-ink); background: var(--pl-pane); border-left: 1px solid var(--pl-line); font-size: 13px; }
html.pages-window .pages-comments[hidden], html.pages-window .focus-mode .pages-comments { display: none; }
html.pages-window .pages-comments > header { display: flex; align-items: center; justify-content: space-between; font-size: 14px; font-weight: 600; }
html.pages-window .pages-comments p { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
html.pages-window .pages-comments .is-quiet { color: var(--pl-muted); font-size: 12px; }
html.pages-window .pages-comment-card { display: grid; gap: 7px; padding: 10px 12px; background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 7px; }
html.pages-window .pages-comment-card.is-current { border-color: var(--pl-accent); box-shadow: inset 3px 0 0 var(--pl-accent); }
html.pages-window .pages-comment-card.is-done { opacity: .72; }
html.pages-window .pages-comment-card q { overflow: hidden; color: var(--pl-muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
html.pages-window .pages-comment-card b { font-weight: 600; }
html.pages-window .pages-comment-initials { display: inline-grid; place-items: center; min-width: 24px; height: 24px; margin-inline-end: 8px; padding: 0 5px; box-sizing: border-box; color: #fff; background: #4550d2; border-radius: 12px; font-size: 11px; font-weight: 600; }
html.pages-window .pages-comment-reply { padding-left: 10px; border-left: 2px solid var(--pl-line); }
html.pages-window .pages-comments textarea { box-sizing: border-box; width: 100%; min-height: 58px; padding: 7px 9px; resize: vertical; color: var(--pl-ink); background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 5px; font: inherit; }
html.pages-window .pages-comments .pages-comment-answer { min-height: 32px; height: 32px; }
html.pages-window .pages-comment-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
html.pages-window .pages-comments button { min-height: 0; height: 28px; padding: 0 10px; color: var(--pl-ink); background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 5px; box-shadow: none; font: inherit; font-size: 12.5px; cursor: pointer; }
html.pages-window .pages-comments button:hover { background: var(--pl-tint); }
html.pages-window .pages-comments button.is-main { color: #fff; background: var(--pl-fill); border-color: var(--pl-fill); }
html.pages-window .pages-comments header button { width: 28px; padding: 0; border: 0; background: none; font-size: 17px; }
html.pages-window .pages-markup-field { display: flex; align-items: center; height: 24px; margin: 0; padding: 0 6px; font-size: 12px; }
html.pages-window .pages-markup-field select { height: 22px; min-height: 0; padding: 0 4px; color: var(--pl-ink); background: var(--pl-field); border: 1px solid var(--pl-line); border-radius: 3px; font: inherit; }
}
@media screen and (max-width: 1150px) {
html.pages-window #pages-editor-layout:has(.pages-comments:not([hidden])) #pages-navigation-pane { display: none; }
html.pages-window .pages-comments { flex-basis: 250px; }
}
@media print { .pages-comments { display: none !important; } }`;

let pagesCommentsPane = null;
let pagesMarkup = 'all';
let pagesReviewTimer = null;
const pagesReviewer = () => {
  const name = localStorage.getItem(PAGES_REVIEWER_KEY) || '';
  return pagesReview.isName(name) ? name : 'Author';
};
// Initials that somebody wrote, or nothing.
const pagesOwnInitials = () => {
  const initials = localStorage.getItem(PAGES_INITIALS_KEY) || '';
  return pagesReview.isInitials(initials) ? initials : '';
};
const pagesInitials = () => pagesOwnInitials() || pagesReview.initialsOf(pagesReviewer());
function setPagesInitials(written) {
  const initials = String(written).trim().slice(0, 9).trim();
  // The initials of the name need not be kept: they follow when the name changes.
  if (pagesReview.isInitials(initials) && initials !== pagesReview.initialsOf(pagesReviewer())) localStorage.setItem(PAGES_INITIALS_KEY, initials);
  else localStorage.removeItem(PAGES_INITIALS_KEY);
}
const pagesIsTracking = () => state.app === 'pages' && activeDoc().trackChanges === true;
const pagesChanges = () => [...editor.querySelectorAll('ins, del')];
const pagesHasReviewMarks = () => Boolean(editor.querySelector('ins, del, [data-pages-comment]'));

/* ---------- undo for changes made here ---------- */
// The browser can only undo what it changed itself. These steps keep whole copies, in order.
const pagesReviewHistory = {
  past: [],
  future: [],
  now: null,
  kind: '',
  time: 0
};

function pagesCaretPlace() {
  const selection = window.getSelection();
  if (!selection.rangeCount || !editor.contains(selection.anchorNode)) return null;
  const before = document.createRange();
  before.selectNodeContents(editor);
  before.setEnd(selection.getRangeAt(0).startContainer, selection.getRangeAt(0).startOffset);
  return before.toString().length;
}

function putPagesCaretAt(place) {
  if (place === null) return;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let left = place;
  while (walker.nextNode()) {
    const { length } = walker.currentNode;
    if (left <= length) return setPagesCaret(walker.currentNode, left);
    left -= length;
  }
}

function setPagesCaret(node, offset) {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

// Call before a change. Steps from before a change made elsewhere no longer fit, so they are dropped.
function startPagesReviewStep() {
  const html = serializePagesDocument();
  if (pagesReviewHistory.now?.html === html) pagesReviewHistory.now.place = pagesCaretPlace();
  else
    Object.assign(pagesReviewHistory, {
      past: [],
      future: [],
      kind: '',
      now: { html, place: pagesCaretPlace() }
    });
}

function keepPagesReviewStep(kind) {
  const steps = pagesReviewHistory;
  const html = serializePagesDocument();
  if (!steps.now || steps.now.html === html) return;
  const time = Date.now();
  const sameBurst = kind !== 'other' && kind === steps.kind && time - steps.time < 900 && steps.past.length;
  if (!sameBurst) steps.past.push(steps.now);
  if (steps.past.length > 100) steps.past.shift();
  Object.assign(steps, {
    now: { html, place: pagesCaretPlace() },
    future: [],
    kind,
    time
  });
}

function undoPagesReview(redo = false) {
  const { past, future, now } = pagesReviewHistory;
  const from = redo ? future : past;
  if (state.app !== 'pages' || !from.length || now.html !== serializePagesDocument()) return false;
  (redo ? past : future).push(now);
  const next = from.pop();
  Object.assign(pagesReviewHistory, { now: next, kind: '' });
  editor.innerHTML = next.html;
  paginatePagesDocument();
  next.html = serializePagesDocument();
  editor.focus();
  putPagesCaretAt(next.place);
  finishPagesFormattingChange();
  refreshPagesReview();
  return true;
}

function changePagesReview(kind, action) {
  startPagesReviewStep();
  action();
  keepPagesReviewStep(kind);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
  schedulePagesReview();
}

/* ---------- writing while changes are tracked ---------- */
const isPagesBlank = node => node?.nodeType === Node.TEXT_NODE && !node.length;
function dropPagesBlanks(node) {
  while (isPagesBlank(node?.previousSibling)) node.previousSibling.remove();
  while (isPagesBlank(node?.nextSibling)) node.nextSibling.remove();
}
const pagesChangeAround = (node, tag) => {
  const found = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest(tag);
  return found && editor.contains(found) ? found : null;
};
const isMyPagesChange = (node, tag) => node?.nodeType === Node.ELEMENT_NODE && node.tagName === tag && node.getAttribute('data-by') === pagesReviewer();

function makePagesChange(tag) {
  const change = document.createElement(tag);
  change.setAttribute('data-by', pagesReviewer());
  change.setAttribute('datetime', new Date().toISOString());
  return change;
}

function pagesTextIn(range) {
  const root = range.commonAncestorContainer;
  if (root.nodeType === Node.TEXT_NODE) return [{ node: root, start: range.startOffset, end: range.endOffset }].filter(part => part.end > part.start);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!range.intersectsNode(node)) continue;
    const start = node === range.startContainer ? range.startOffset : 0;
    const end = node === range.endContainer ? range.endOffset : node.length;
    // Text straight inside a list, table or page is only the gap between blocks.
    if (end > start && node.parentElement.closest('p, h1, h2, h3, li, blockquote, td, th')) parts.push({ node, start, end });
  }
  return parts;
}

// Cuts the part out as its own text node.
function splitPagesText({ node, start, end }) {
  if (end < node.length) node.splitText(end);
  return start ? node.splitText(start) : node;
}

// Marks words as deleted. My own new words simply go. Returns false when there were no words to delete.
function markPagesDeleted(range, backwards) {
  const parts = pagesTextIn(range);
  if (!parts.length) return false;
  let first = null;
  let last = null;
  const touched = place => {
    first = place;
    last ||= place;
  };
  for (const part of parts.reverse()) {
    const deleted = pagesChangeAround(part.node, 'del');
    if (deleted) {
      touched(deleted);
      continue;
    }
    const text = splitPagesText(part);
    const mine = pagesChangeAround(text, 'ins');
    if (mine && isMyPagesChange(mine, 'INS')) {
      const mark = document.createTextNode('');
      text.replaceWith(mark);
      if (!mine.textContent) mine.replaceWith(mark);
      touched(mark);
      continue;
    }
    dropPagesBlanks(text);
    if (isMyPagesChange(text.nextSibling, 'DEL')) {
      const { nextSibling } = text;
      nextSibling.prepend(text);
      touched(nextSibling);
    } else if (isMyPagesChange(text.previousSibling, 'DEL')) {
      const { previousSibling } = text;
      previousSibling.append(text);
      touched(previousSibling);
    } else {
      const change = makePagesChange('del');
      text.replaceWith(change);
      change.append(text);
      touched(change);
    }
  }
  const caret = document.createRange();
  if (backwards) caret.setStartBefore(first);
  else caret.setStartAfter(last);
  caret.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  return true;
}

// Two spaces in a row, or one at the end, would not be drawn, so they are kept as fixed spaces.
function joinPagesWords(before, words, after) {
  const start = /[^\s]\u00a0$/.test(before) && /^\S/.test(words) ? `${before.slice(0, -1)} ` : before;
  const kept = words
    .replace(/ (?= )/g, '\u00a0')
    .replace(/^ /, /\s$/.test(start) || !start ? '\u00a0' : ' ')
    .replace(/ $/, after && !/^\s/.test(after) ? ' ' : '\u00a0');
  return { text: start + kept + after, caret: start.length + kept.length };
}

function putPagesWords(words) {
  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  const deleted = pagesChangeAround(range.startContainer, 'del');
  if (deleted) {
    const atStart = range.startOffset === 0 && !range.startContainer.previousSibling;
    if (atStart) range.setStartBefore(deleted);
    else range.setStartAfter(deleted);
    range.collapse(true);
  }
  let { startContainer: node, startOffset: offset } = range;
  // Just beside my own new words: go on with them.
  if (node.nodeType === Node.ELEMENT_NODE || offset === 0) {
    let beside = node.nodeType === Node.ELEMENT_NODE ? node.childNodes[offset - 1] : node.previousSibling;
    while (isPagesBlank(beside)) beside = beside.previousSibling;
    if (isMyPagesChange(beside, 'INS') && beside.lastChild?.nodeType === Node.TEXT_NODE) {
      node = beside.lastChild;
      offset = node.length;
    }
  }
  const inside = pagesChangeAround(node, 'ins');
  if (inside && isMyPagesChange(inside, 'INS') && node.nodeType === Node.TEXT_NODE) {
    const { text, caret } = joinPagesWords(node.data.slice(0, offset), words, node.data.slice(offset));
    node.data = text;
    setPagesCaret(node, caret);
    return;
  }
  range.setStart(node, offset);
  range.collapse(true);
  if (inside) {
    // Someone else's new words are cut in two, and mine go between them.
    const rest = document.createRange();
    rest.setStart(node, offset);
    rest.setEndAfter(inside);
    const tail = rest.extractContents();
    inside.after(tail);
    range.setStartAfter(inside);
    range.collapse(true);
  }
  const change = makePagesChange('ins');
  const beforeText = node.nodeType === Node.TEXT_NODE && !inside ? node.data.slice(0, offset) : '';
  const afterText = node.nodeType === Node.TEXT_NODE && !inside ? node.data.slice(offset) : '';
  const { text } = joinPagesWords(beforeText.slice(-1), words, afterText.slice(0, 1));
  change.textContent = text.slice(beforeText ? 1 : 0, afterText ? -1 : undefined);
  range.insertNode(change);
  dropPagesBlanks(change);
  if (change.nextSibling?.nodeName === 'BR' && !change.nextSibling.nextSibling) change.nextSibling.remove();
  if (!change.parentElement.closest('p, h1, h2, h3, li, blockquote, td, th, .pages-toc')) {
    const paragraph = document.createElement('p');
    change.replaceWith(paragraph);
    paragraph.append(change);
  }
  setPagesCaret(change.firstChild, change.firstChild.length);
}

function writePagesTracked(words) {
  const selection = window.getSelection();
  if (!selection.isCollapsed) markPagesDeleted(selection.getRangeAt(0), false);
  words.split(/\r?\n/).forEach((line, index) => {
    if (index) document.execCommand('insertParagraph');
    if (line) putPagesWords(line);
  });
}

function trackPagesText(words) {
  putPagesCaretBack();
  changePagesReview('other', () => writePagesTracked(words));
}

function replacePagesTracked(range, words) {
  startPagesReviewStep();
  markPagesDeleted(range, false);
  if (words) putPagesWords(words);
  keepPagesReviewStep('other');
  schedulePagesReview();
}

function watchPagesWriting(event) {
  if (!pagesIsTracking() || event.defaultPrevented) return;
  const { inputType: type } = event;
  if (type === 'historyUndo' || type === 'historyRedo') {
    if (undoPagesReview(type === 'historyRedo')) event.preventDefault();
    return;
  }
  if (event.isComposing || type === 'insertCompositionText') return;
  startPagesReviewStep();
  const target = event.getTargetRanges()[0];
  const range = document.createRange();
  if (target) {
    range.setStart(target.startContainer, target.startOffset);
    range.setEnd(target.endContainer, target.endOffset);
  }
  if (type.startsWith('delete')) {
    if (!target || range.collapsed || !markPagesDeleted(range, !type.endsWith('Forward'))) return;
    event.preventDefault();
    finishPagesWriting('delete');
    return;
  }
  if (['insertText', 'insertReplacementText', 'insertFromPaste', 'insertFromDrop', 'insertFromYank'].includes(type)) {
    const words = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
    if (!words) return;
    event.preventDefault();
    if (target) {
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    }
    writePagesTracked(words);
    finishPagesWriting(type === 'insertText' ? 'typing' : 'other');
    return;
  }
  // A new paragraph over chosen words would remove them without a trace.
  if (['insertParagraph', 'insertLineBreak'].includes(type) && !range.collapsed && markPagesDeleted(range, false)) {
    event.preventDefault();
    document.execCommand(type);
  }
}

function finishPagesWriting(kind) {
  pagesReviewHistory.kindNow = kind;
  editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

function watchPagesWritten() {
  if (state.app !== 'pages') return;
  if (pagesIsTracking()) keepPagesReviewStep(pagesReviewHistory.kindNow || 'other');
  pagesReviewHistory.kindNow = '';
  schedulePagesReview();
}

// Letters built up from several keys arrive already written, so they are taken back and written as a change.
function trackPagesComposition(event) {
  if (!pagesIsTracking() || !event.data) return;
  const { startContainer: node, startOffset: end } = window.getSelection().getRangeAt(0);
  const start = end - event.data.length;
  if (node.nodeType !== Node.TEXT_NODE || start < 0 || node.data.slice(start, end) !== event.data) return;
  if (isMyPagesChange(pagesChangeAround(node, 'ins'), 'INS')) return;
  node.deleteData(start, event.data.length);
  setPagesCaret(node, start);
  putPagesWords(event.data);
  finishPagesWriting('other');
}

/* ---------- accepting and rejecting ---------- */
function pagesChangeGroups() {
  const follows = (one, two) => {
    let next = one.nextSibling;
    while (isPagesBlank(next)) next = next.nextSibling;
    return next === two;
  };
  return pagesReview.groupChanges(pagesChanges(), follows, change => change.getAttribute('data-by'));
}

// The change the cursor is in, or the next one after it.
function currentPagesChange() {
  const groups = pagesChangeGroups();
  const selection = window.getSelection();
  if (!selection.rangeCount || !editor.contains(selection.anchorNode)) return groups[0];
  const range = selection.getRangeAt(0);
  return groups.find(group => range.comparePoint(group.at(-1), group.at(-1).childNodes.length) >= 0) || groups[0];
}

function selectPagesNodes(first, last) {
  const range = document.createRange();
  range.setStart(first, 0);
  range.setEnd(last, last.childNodes.length);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  first.scrollIntoView({ block: 'center' });
  rememberPagesEditorSelection();
}

function settlePagesChange(change, accept) {
  let parent = change.parentNode;
  const stays = (change.tagName === 'INS') === accept;
  if (stays) change.replaceWith(...change.childNodes);
  else change.remove();
  // A paragraph that was added or deleted as a whole goes as a whole.
  if (
    !stays &&
    change.hasAttribute('data-block') &&
    !parent.textContent &&
    !parent.querySelector('img, svg') &&
    parent.matches('p, h1, h2, h3, li, blockquote')
  ) {
    const list = parent.parentElement;
    parent.remove();
    if (list.matches('ul, ol') && !list.children.length) list.remove();
    return;
  }
  // Bold, a link or a comment with no words left goes too. An empty paragraph stays, as an empty line.
  while (!parent.textContent && !parent.querySelector('img, br') && parent.matches('a, b, strong, i, em, u, s, span, ins, del')) {
    const empty = parent;
    parent = parent.parentNode;
    empty.remove();
  }
  if (!parent.hasChildNodes()) parent.append(document.createElement('br'));
  parent.normalize();
}

function settlePagesChanges(accept, all) {
  if (all !== true) putPagesCaretBack();
  const group = all ? pagesChanges() : currentPagesChange();
  if (!group?.length) return setStatus('There are no changes to review');
  const place = document.createRange();
  place.setStartBefore(group[0]);
  changePagesReview('other', () => group.forEach(change => settlePagesChange(change, accept)));
  const word = accept ? 'accepted' : 'rejected';
  if (all) return setStatus(`Every change ${word}`);
  setPagesCaret(place.startContainer, place.startOffset);
  const next = currentPagesChange();
  if (next) selectPagesNodes(next[0], next.at(-1));
  setStatus(next ? `Change ${word}` : `Change ${word}. That was the last one`);
}

function stepPagesChange(by) {
  const groups = pagesChangeGroups();
  if (!groups.length) return setStatus('There are no changes in this document');
  putPagesCaretBack();
  const range = window.getSelection().getRangeAt(0);
  const sides = groups.map(group => (range.intersectsNode(group[0]) ? 0 : range.comparePoint(group[0], 0)));
  const next = by > 0 ? sides.indexOf(1) : sides.lastIndexOf(-1);
  const group = groups[next < 0 ? (by > 0 ? 0 : groups.length - 1) : next];
  selectPagesNodes(group[0], group.at(-1));
}

function setPagesTracking(on) {
  if (on) activeDoc().trackChanges = true;
  else delete activeDoc().trackChanges;
  Object.assign(pagesReviewHistory, {
    past: [],
    future: [],
    now: null,
    kind: ''
  });
  persist();
  renderToolbar();
  setStatus(on ? 'Changes are being tracked' : 'Changes are no longer tracked');
}

function setPagesMarkup(markup) {
  pagesMarkup = markup;
  editor.dataset.markup = markup;
}

// The words as they will be once every change is accepted.
function readPagesFinalText(read) {
  if (!editor.querySelector('del')) return read();
  editor.dataset.markup = 'final';
  try {
    return read();
  } finally {
    editor.dataset.markup = pagesMarkup;
  }
}

/* ---------- comments ---------- */
function pagesComments() {
  const found = new Map();
  editor.querySelectorAll('[data-pages-comment]').forEach(span => {
    const comment = pagesReview.readComment(span.getAttribute('data-pages-comment'));
    if (!comment) return;
    const known = found.get(comment.id);
    if (known) known.spans.push(span);
    else found.set(comment.id, { comment, spans: [span] });
  });
  return [...found.values()];
}

function currentPagesComment() {
  const { anchorNode } = window.getSelection();
  const span = anchorNode && editor.contains(anchorNode) ? pagesChangeAround(anchorNode, '[data-pages-comment]') : null;
  return span ? pagesComments().find(({ spans }) => spans.includes(span)) : undefined;
}

const keepPagesComment = ({ spans }, comment) =>
  changePagesReview('other', () => spans.forEach(span => span.setAttribute('data-pages-comment', pagesReview.writeComment(comment))));
const deletePagesComment = ({ spans }) =>
  changePagesReview('other', () =>
    spans.forEach(span => {
      const parent = span.parentNode;
      span.replaceWith(...span.childNodes);
      parent.normalize();
    })
  );
const saidNow = text => ({
  by: pagesReviewer(),
  at: new Date().toISOString(),
  text,
  ...(pagesOwnInitials() ? { initials: pagesOwnInitials() } : {})
});

function startPagesComment() {
  putPagesCaretBack();
  const selection = window.getSelection();
  if (selection.isCollapsed) {
    selection.modify('move', 'backward', 'word');
    selection.modify('extend', 'forward', 'word');
  }
  const range = selection.getRangeAt(0).cloneRange();
  if (!range.toString().trim()) return setStatus('Choose the words to comment on first');
  showPagesComments(true);
  const words = makePagesElement('textarea', {
    maxLength: 5000,
    placeholder: 'Write a comment'
  });
  words.setAttribute('aria-label', 'New comment');
  const card = makePagesElement('section', {
    className: 'pages-comment-card is-current is-new'
  });
  const send = () => {
    const text = words.value.trim();
    if (!text) return words.focus();
    const comment = {
      id: crypto.randomUUID(),
      ...saidNow(text),
      done: false,
      replies: []
    };
    card.remove();
    changePagesReview('other', () => {
      for (const part of pagesTextIn(range).reverse()) {
        const span = document.createElement('span');
        span.setAttribute('data-pages-comment', pagesReview.writeComment(comment));
        const piece = splitPagesText(part);
        piece.replaceWith(span);
        span.append(piece);
      }
    });
    refreshPagesReview();
  };
  words.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send();
    if (event.key === 'Escape') card.remove();
  });
  card.append(
    makePagesElement('q', { text: range.toString().trim().slice(0, 80) }),
    words,
    pagesCommentButtons([
      ['Comment', send, true],
      ['Cancel', () => card.remove()]
    ])
  );
  pagesCommentsPane.querySelector('.is-new')?.remove();
  pagesCommentsPane.querySelector('header').after(card);
  words.focus();
}

function pagesCommentButtons(choices) {
  const row = makePagesElement('div', { className: 'pages-comment-buttons' });
  choices.forEach(([text, action, main]) => {
    const button = makePagesElement('button', {
      type: 'button',
      text,
      className: main ? 'is-main' : ''
    });
    button.addEventListener('click', event => {
      event.stopPropagation();
      action();
    });
    row.append(button);
  });
  return row;
}

function drawPagesWords({ by, at, text, initials }, className = '') {
  const part = makePagesElement('div', { className });
  const when = new Date(at).toLocaleString(state.displayLanguage, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit'
  });
  const name = makePagesElement('p', {});
  const sign = makePagesElement('span', { className: 'pages-comment-initials', text: initials || pagesReview.initialsOf(by) });
  sign.dataset.ownWords = '';
  sign.setAttribute('aria-hidden', 'true');
  name.append(sign, makePagesElement('b', { text: by }), makePagesElement('span', { className: 'is-quiet', text: `  ${when}` }));
  part.append(name, makePagesElement('p', { text }));
  return part;
}

function drawPagesComment(entry, current) {
  const { comment, spans } = entry;
  const card = makePagesElement('section', { className: 'pages-comment-card' });
  card.classList.toggle('is-current', current?.comment.id === comment.id);
  card.classList.toggle('is-done', comment.done);
  card.dataset.comment = comment.id;
  card.append(
    makePagesElement('q', {
      text: spans
        .map(span => span.textContent)
        .join('')
        .slice(0, 80)
    }),
    drawPagesWords(comment)
  );
  if (comment.done) card.append(makePagesElement('p', { className: 'is-quiet', text: 'Resolved' }));
  else {
    comment.replies.forEach(reply => card.append(drawPagesWords(reply, 'pages-comment-reply')));
    const answer = makePagesElement('textarea', {
      className: 'pages-comment-answer',
      placeholder: 'Reply',
      maxLength: 5000
    });
    answer.setAttribute('aria-label', `Reply to ${comment.by}`);
    const send = () => {
      const text = answer.value.trim();
      if (!text) return answer.focus();
      keepPagesComment(entry, {
        ...comment,
        replies: [...comment.replies, saidNow(text)]
      });
      refreshPagesReview(true);
    };
    answer.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        send();
      }
    });
    card.append(answer);
  }
  card.append(
    pagesCommentButtons([
      [
        comment.done ? 'Reopen' : 'Resolve',
        () => {
          keepPagesComment(entry, { ...comment, done: !comment.done });
          refreshPagesReview(true);
        }
      ],
      [
        'Delete',
        () => {
          deletePagesComment(entry);
          refreshPagesReview(true);
        }
      ]
    ])
  );
  card.addEventListener('click', event => {
    if (event.target.closest('textarea, button')) return;
    selectPagesNodes(spans[0], spans.at(-1));
    refreshPagesReview();
  });
  return card;
}

function refreshPagesReview(force = false) {
  if (!pagesCommentsPane || state.app !== 'pages') return;
  const entries = pagesComments();
  const current = currentPagesComment();
  editor.querySelectorAll('[data-pages-comment].is-current').forEach(span => {
    span.classList.remove('is-current');
    if (!span.className) span.removeAttribute('class');
  });
  // A reply that is being written stays where it is.
  if (pagesCommentsPane.hidden || (!force && pagesCommentsPane.contains(document.activeElement) && document.activeElement.value)) return;
  const draft = pagesCommentsPane.querySelector('.is-new');
  pagesCommentsPane.querySelectorAll('.pages-comment-card:not(.is-new), .is-empty').forEach(part => part.remove());
  pagesCommentsPane.append(...entries.map(entry => drawPagesComment(entry, current)));
  if (!entries.length && !draft) {
    pagesCommentsPane.append(
      makePagesElement('p', {
        className: 'is-quiet is-empty',
        text: 'No comments yet. Choose some words, then New comment.'
      })
    );
  }
  if (current) pagesCommentsPane.querySelector(`[data-comment="${CSS.escape(current.comment.id)}"]`)?.scrollIntoView({ block: 'nearest' });
}

function schedulePagesReview() {
  clearTimeout(pagesReviewTimer);
  pagesReviewTimer = setTimeout(refreshPagesReview, 220);
}

function showPagesComments(open) {
  pagesCommentsPane.hidden = !open;
  if (open) refreshPagesReview();
  document.querySelector('#toolbar [data-pages-comments]')?.setAttribute('aria-pressed', String(open));
}

function stepPagesComment(by) {
  const entries = pagesComments();
  if (!entries.length) return setStatus('There are no comments in this document');
  showPagesComments(true);
  const at = entries.findIndex(({ comment }) => comment.id === currentPagesComment()?.comment.id);
  const next = entries[(at + by + entries.length + (at < 0 && by < 0 ? 1 : 0)) % entries.length];
  selectPagesNodes(next.spans[0], next.spans.at(-1));
  refreshPagesReview();
}

function deletePagesCommentHere() {
  putPagesCaretBack();
  const entry = currentPagesComment();
  if (!entry) return setStatus('Put the cursor in a commented word first');
  deletePagesComment(entry);
  refreshPagesReview();
}

function setPagesReviewer(written) {
  const name = String(written).trim();
  if (pagesReview.isName(name)) localStorage.setItem(PAGES_REVIEWER_KEY, name);
}

function askPagesReviewer() {
  const { label, input } = makePagesField('Your name', pagesReviewer());
  input.maxLength = 80;
  openPagesDialog({
    title: 'Name on comments and changes',
    content: [label],
    action: 'Save',
    onAction: () => {
      const name = input.value.trim();
      if (!pagesReview.isName(name)) return 'Enter your name.';
      localStorage.setItem(PAGES_REVIEWER_KEY, name);
      return () => setStatus(`Comments and changes will say ${name}`);
    }
  });
}

/* ---------- ribbon ---------- */
function addPagesReviewGroups(toolbar) {
  const comments = ribbonGroup(toolbar, 'Comments');
  pagesTool(comments, {
    icon: 'comment',
    caption: 'New comment',
    hint: 'Comment on the chosen words (Ctrl+Alt+M)',
    size: 'large',
    action: startPagesComment
  });
  const steps = pagesToolStack(comments, 'pages-tool-stack');
  pagesTool(steps, {
    icon: 'close',
    caption: 'Delete',
    hint: 'Delete the comment at the cursor',
    size: 'small',
    action: deletePagesCommentHere
  });
  pagesTool(steps, {
    icon: 'previous',
    caption: 'Previous',
    hint: 'Go to the comment before',
    size: 'small',
    action: () => stepPagesComment(-1)
  });
  pagesTool(steps, {
    icon: 'next',
    caption: 'Next',
    hint: 'Go to the next comment',
    size: 'small',
    action: () => stepPagesComment(1)
  });
  pagesTool(comments, {
    icon: 'comments',
    caption: 'Show comments',
    size: 'large',
    pressed: !pagesCommentsPane.hidden,
    action: () => showPagesComments(pagesCommentsPane.hidden)
  }).dataset.pagesComments = 'true';

  const tracking = ribbonGroup(toolbar, 'Tracking');
  pagesTool(tracking, {
    icon: 'trackChanges',
    caption: 'Track changes',
    hint: 'Show what is added and deleted (Ctrl+Shift+E)',
    size: 'large',
    pressed: pagesIsTracking(),
    action: () => setPagesTracking(!pagesIsTracking())
  });
  const shown = pagesToolStack(tracking, 'pages-tool-stack');
  const label = makePagesElement('label', { className: 'pages-markup-field' });
  const select = makePagesElement('select', {});
  select.setAttribute('aria-label', 'Show changes as');
  PAGES_MARKUP.forEach(([value, text]) => select.append(makePagesElement('option', { value, text })));
  select.value = pagesMarkup;
  select.addEventListener('change', () => setPagesMarkup(select.value));
  label.append(select);
  shown.append(label);
  pagesTool(shown, {
    icon: 'people',
    caption: 'Your name',
    hint: 'The name on your comments and changes',
    size: 'small',
    action: askPagesReviewer
  });

  const changes = ribbonGroup(toolbar, 'Changes');
  [
    ['accept', 'Accept', true],
    ['reject', 'Reject', false]
  ].forEach(([icon, caption, accept]) =>
    pagesTool(changes, {
      icon,
      caption,
      size: 'large',
      menu: true,
      action: button =>
        openPagesMenu(
          button,
          caption,
          [
            {
              caption: `${caption} and move to next`,
              pick: () => settlePagesChanges(accept)
            },
            {
              caption: `${caption} all changes`,
              pick: () => settlePagesChanges(accept, true)
            }
          ],
          'pages-menu-review'
        )
    })
  );
  const moves = pagesToolStack(changes, 'pages-tool-stack');
  pagesTool(moves, {
    icon: 'previous',
    caption: 'Previous',
    hint: 'Go to the change before',
    size: 'small',
    action: () => stepPagesChange(-1)
  });
  pagesTool(moves, {
    icon: 'next',
    caption: 'Next',
    hint: 'Go to the next change',
    size: 'small',
    action: () => stepPagesChange(1)
  });
}

function usePagesReviewKeys(event) {
  if (state.app !== 'pages' || document.querySelector('dialog[open]') || !(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  const writing = editor.contains(document.activeElement) || document.activeElement === editor || document.activeElement === document.body;
  const undo = key === 'z' && !event.altKey && !event.shiftKey;
  const redo = !event.altKey && ((key === 'y' && !event.shiftKey) || (key === 'z' && event.shiftKey));
  if (writing && (undo || redo) && undoPagesReview(redo)) event.preventDefault();
  else if (event.altKey && event.code === 'KeyM') {
    event.preventDefault();
    rememberPagesEditorSelection();
    startPagesComment();
  } else if (event.shiftKey && !event.altKey && key === 'e') {
    event.preventDefault();
    setPagesTracking(!pagesIsTracking());
  }
}

function arrangePagesReview() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(PAGES_REVIEW_STYLES);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  pagesCommentsPane = makePagesElement('aside', {
    className: 'pages-comments',
    hidden: true
  });
  pagesCommentsPane.setAttribute('aria-label', 'Comments');
  const header = makePagesElement('header', { text: 'Comments' });
  const close = makePagesElement('button', {
    type: 'button',
    text: '×',
    title: 'Close comments'
  });
  close.setAttribute('aria-label', 'Close comments');
  close.addEventListener('click', () => showPagesComments(false));
  header.append(close);
  pagesCommentsPane.append(header);
  $('pages-editor-layout').append(pagesCommentsPane);
  setPagesMarkup('all');
  editor.addEventListener('beforeinput', watchPagesWriting);
  editor.addEventListener('input', watchPagesWritten);
  editor.addEventListener('compositionstart', () => {
    const selection = window.getSelection();
    if (pagesIsTracking() && !selection.isCollapsed) changePagesReview('other', () => markPagesDeleted(selection.getRangeAt(0), false));
  });
  editor.addEventListener('compositionend', trackPagesComposition);
  editor.addEventListener('click', event => {
    if (!event.target.closest('[data-pages-comment]')) return;
    if (pagesCommentsPane.hidden) showPagesComments(true);
    else refreshPagesReview();
  });
  document.addEventListener('keydown', usePagesReviewKeys, true);
}
