// Index, table of figures, bookmarks, boxes to fill in and Quick Parts, in the window. Nothing here runs on load.
/* global editor, state, launchAppId, safeHtml, setStatus, ribbonGroup, pagesTool, pagesToolStack, openPagesMenu, openPagesDialog, makePagesElement, makePagesField, makePagesChoice, putPagesCaretBack, rememberPagesEditorSelection, finishPagesFormattingChange, insertPagesHtml, insertPagesInline, numberPagesCaptions, pagesPageOf, freshPagesId, pagesMayFill, pagesSavedEditorRange */
/* exported cleanPagesFields, refreshPagesParts, addPagesIndexTools, addPagesPartTools, addPagesBookmarkTool, arrangePagesParts, pagesBookmarks, insertPagesPartHere, savePagesPart, markPagesIndexEntry, openPagesBookmarks */
const pagesParts = window.BrightdeskPagesParts;

/* ---------- words that are chosen ---------- */
// Puts the chosen words of one paragraph in a mark. Without a choice the word at the cursor is taken.
function chosenPagesWords() {
  putPagesCaretBack();
  const selection = window.getSelection();
  if (selection.isCollapsed) {
    selection.modify('move', 'backward', 'word');
    selection.modify('extend', 'forward', 'word');
  }
  const range = selection.getRangeAt(0);
  const blockOf = node => (node.nodeType === Node.TEXT_NODE ? node.parentElement : node).closest('p, h1, h2, h3, li, td, th, blockquote');
  const words = String(selection).trim();
  if (!words) return { problem: 'Select the words first.' };
  if (blockOf(range.startContainer) !== blockOf(range.endContainer)) return { problem: 'Select words in one paragraph.' };
  // The space that comes with a word is not part of it.
  const text = String(selection);
  for (let left = text.length - text.trimEnd().length; left > 0; left -= 1) selection.modify('extend', 'backward', 'character');
  rememberPagesEditorSelection();
  return { words };
}
function wrapPagesWords(mark) {
  putPagesCaretBack();
  const range = window.getSelection().getRangeAt(0);
  mark.append(range.extractContents());
  range.insertNode(mark);
  window.getSelection().selectAllChildren(mark);
  window.getSelection().collapseToEnd();
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}
const unwrapPagesMark = mark => {
  const parent = mark.parentNode;
  mark.replaceWith(...mark.childNodes);
  parent.normalize();
};

/* ---------- index ---------- */
const PAGES_LIST_PART = 36;
// A long list is made of several short ones, so it can go on over the next page.
function fillPagesList(className, title, lines) {
  const holders = [...editor.querySelectorAll(`.${className}`)];
  if (!holders.length) return;
  if (holders.some(holder => holder.contains(window.getSelection()?.anchorNode))) return;
  const heading = holders[0].querySelector('h2');
  const parts = [];
  for (let at = 0; at < Math.max(1, lines.length); at += PAGES_LIST_PART) {
    const part = makePagesElement('div', { className });
    if (!at) {
      const top = makePagesElement('h2', {
        text: heading?.textContent || title
      });
      if (heading?.id) top.id = heading.id;
      part.append(top);
    }
    part.append(...lines.slice(at, at + PAGES_LIST_PART));
    parts.push(part);
  }
  if (parts.length === holders.length && parts.every((part, at) => part.innerHTML === holders[at].innerHTML)) return;
  holders.slice(1).forEach(holder => holder.remove());
  holders[0].replaceWith(...parts);
}
function pagesIndexLines() {
  const marks = [...editor.querySelectorAll('.pages-index-mark')].map(mark => ({
    entry: mark.getAttribute('data-pages-entry') || mark.textContent,
    page: Number(pagesPageOf(mark))
  }));
  const line = (className, text) => makePagesElement('p', { className, text });
  const words = ({ text, pages }) => (pages ? `${text}, ${pages}` : text);
  const lines = pagesParts
    .indexOf(marks)
    .flatMap(({ letter, entries }) => [
      line('pages-index-letter', letter),
      ...entries.flatMap(entry => [line('pages-index-entry', words(entry)), ...entry.below.map(below => line('pages-index-below', words(below)))])
    ]);
  return lines.length ? lines : [line('pages-index-entry', 'Mark words with Mark entry, and they appear here.')];
}
function pagesFigureLines() {
  return numberPagesCaptions().map(({ block }) => {
    if (!block.id) block.id = `pages-caption-${freshPagesId()}`;
    const line = makePagesElement('p', { className: 'pages-figure-entry' });
    line.setAttribute('data-pages-tabs', '600r.');
    const link = makePagesElement('a', {
      className: 'pages-ref',
      text: pagesPageOf(block)
    });
    link.setAttribute('href', `#${block.id}`);
    link.setAttribute('data-pages-ref', 'page');
    const tab = makePagesElement('span', { className: 'pages-tab' });
    line.append(block.textContent.trim().slice(0, 160), tab, link);
    return line;
  });
}

function refreshPagesParts() {
  if (launchAppId !== 'pages') return;
  fillPagesList('pages-index', 'Index', editor.querySelector('.pages-index') ? pagesIndexLines() : []);
  const figures = editor.querySelector('.pages-figures');
  // The widths of the tabs are worked out later, so only the words are compared.
  if (figures) {
    const lines = pagesFigureLines();
    const words = [...editor.querySelectorAll('.pages-figure-entry')].map(line => line.textContent.replaceAll('\u200b', ''));
    if (lines.length !== words.length || lines.some((line, at) => line.textContent.replaceAll('\u200b', '') !== words[at]))
      fillPagesList('pages-figures', 'Table of figures', lines);
  }
  editor.querySelectorAll('.pages-field').forEach(field => {
    field.contentEditable = 'false';
    field.title = field.getAttribute('data-pages-hint') || pagesParts.FIELDS[field.dataset.pagesField] || '';
  });
}

// What the window adds to a box is not part of the document.
const cleanPagesFields = parent =>
  parent.querySelectorAll('.pages-field').forEach(field => ['contenteditable', 'title'].forEach(name => field.removeAttribute(name)));

function markPagesIndexEntry() {
  const { words, problem } = chosenPagesWords();
  if (problem) return setStatus(problem);
  const entry = makePagesField('Word in the index', words.slice(0, 90));
  const below = makePagesField('Word below it (not needed)', '');
  const all = makePagesElement('input', { type: 'checkbox' });
  const every = makePagesElement('label', { className: 'pages-tick' });
  every.append(all, `Mark “${words.slice(0, 40)}” everywhere in the document`);
  openPagesDialog({
    title: 'Mark for the index',
    content: [entry.label, below.label, every],
    action: 'Mark',
    onAction: () => {
      const written = [entry, below]
        .map(field => field.input.value.replaceAll(':', ' ').trim())
        .filter(Boolean)
        .join(':');
      if (!entry.input.value.trim()) return 'Write the word for the index.';
      const isEvery = all.checked;
      return () => {
        const make = () => {
          const mark = makePagesElement('span', {
            className: 'pages-index-mark'
          });
          mark.setAttribute('data-pages-entry', written.slice(0, 200));
          return mark;
        };
        const count = isEvery ? markPagesEverywhere(words, make) : (wrapPagesWords(make()), 1);
        if (isEvery) finishPagesFormattingChange();
        setStatus(count === 1 ? 'Marked for the index' : `${count} places marked for the index`);
      };
    }
  });
  entry.input.focus();
}
function markPagesEverywhere(words, make) {
  const places = [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const isLetter = sign => /[\p{L}\p{N}]/u.test(sign || '');
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest('.pages-index, .pages-figures, .pages-toc, .pages-index-mark, .pages-field, .pages-cite, .pages-ref')) continue;
    for (let at = node.data.indexOf(words); at >= 0; at = node.data.indexOf(words, at + words.length))
      if (!isLetter(node.data[at - 1]) && !isLetter(node.data[at + words.length])) places.push([node, at]);
  }
  // From the end to the beginning, so the places in front stay where they are.
  places.reverse().forEach(([node, at]) => {
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + words.length);
    range.surroundContents(make());
  });
  return places.length;
}

// Puts a list that keeps itself up to date at the end of the document, or at the cursor.
function insertPagesList(className) {
  let holder = editor.querySelector(`.${className}`);
  if (!holder) {
    holder = makePagesElement('div', { className });
    if (className === 'pages-index') [...editor.querySelectorAll('.pages-document-page')].at(-1).append(holder);
    else {
      putPagesCaretBack();
      let block = window.getSelection().anchorNode;
      while (block && !block.parentElement?.classList.contains('pages-document-page')) block = block.parentElement;
      if (block) block.after(holder);
      else editor.querySelector('.pages-document-page').append(holder);
    }
  }
  window.getSelection().removeAllRanges();
  refreshPagesParts();
  finishPagesFormattingChange();
  editor.querySelector(`.${className}`)?.scrollIntoView({ block: 'center' });
}
function insertPagesIndex() {
  if (!editor.querySelector('.pages-index-mark')) return setStatus('Select a word and choose Mark entry first.');
  insertPagesList('pages-index');
  setStatus('The index keeps itself up to date');
}
function insertPagesFigures() {
  if (!editor.querySelector('.pages-doc-caption')) return setStatus('Add a caption under a picture or table first.');
  insertPagesList('pages-figures');
  setStatus('The table of figures keeps itself up to date');
}
function addPagesIndexTools(toolbar) {
  const group = ribbonGroup(toolbar, 'Index');
  pagesTool(group, {
    icon: 'indexMark',
    caption: 'Mark entry',
    hint: 'Put the chosen words in the index (Alt+Shift+X)',
    size: 'large',
    action: markPagesIndexEntry
  });
  pagesTool(group, {
    icon: 'indexList',
    caption: 'Insert index',
    hint: 'A list of every marked word with its pages, at the end',
    size: 'large',
    action: insertPagesIndex
  });
  pagesTool(group, {
    icon: 'figureList',
    caption: 'Table of figures',
    hint: 'A list of every caption with its page',
    size: 'large',
    action: insertPagesFigures
  });
}

/* ---------- bookmarks ---------- */
const pagesBookmarks = () =>
  [...editor.querySelectorAll('.pages-bookmark')].map(mark => ({
    mark,
    id: mark.id,
    name: mark.id.slice(pagesParts.PLACE.length)
  }));

function openPagesBookmarks() {
  rememberPagesEditorSelection();
  const name = makePagesField('Name for the chosen words', '');
  name.input.maxLength = 40;
  const list = makePagesElement('div', { className: 'pages-source-list' });
  const dialog = openPagesDialog({
    title: 'Bookmarks',
    content: [
      name.label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'A name starts with a letter and has letters, numbers and _ in it.'
      }),
      list
    ],
    action: 'Add',
    onAction: () => {
      const wanted = pagesParts.bookmarkName(name.input.value);
      if (!wanted) return 'Start the name with a letter. Use only letters, numbers and _.';
      if (pagesBookmarks().some(one => one.name.toLowerCase() === wanted.toLowerCase())) return 'There is already a bookmark with this name.';
      return () => {
        const { problem } = chosenPagesWords();
        if (problem) return setStatus(problem);
        const mark = makePagesElement('span', { className: 'pages-bookmark' });
        mark.id = pagesParts.PLACE + wanted;
        wrapPagesWords(mark);
        setStatus(`Bookmark “${wanted}” added. Point at it with Cross-reference`);
      };
    }
  });
  pagesBookmarks().forEach(({ mark, name: own }) => {
    const row = makePagesElement('div', { className: 'pages-source' });
    const go = makePagesElement('button', { type: 'button', text: 'Go to' });
    go.addEventListener('click', () => {
      dialog.close();
      editor.focus();
      window.getSelection().selectAllChildren(mark);
      mark.scrollIntoView({ block: 'center' });
    });
    const remove = makePagesElement('button', {
      type: 'button',
      text: 'Delete'
    });
    remove.addEventListener('click', () => {
      unwrapPagesMark(mark);
      row.remove();
      finishPagesFormattingChange();
    });
    row.append(
      makePagesElement('p', {
        text: `${own}: ${mark.textContent.slice(0, 60)}`
      }),
      go,
      remove
    );
    list.append(row);
  });
  name.input.focus();
}
function addPagesBookmarkTool(group) {
  pagesTool(group, {
    icon: 'bookmark',
    caption: 'Bookmark',
    hint: 'Give a place a name, so you can go to it or point at it',
    size: 'small',
    action: openPagesBookmarks
  });
}

/* ---------- boxes to fill in ---------- */
function openPagesNewField(kind) {
  rememberPagesEditorSelection();
  const add = (hint, choices = '') => {
    const field = makePagesElement('span', {
      className: 'pages-field',
      text: kind === 'tick' ? pagesParts.TICKS.off : hint
    });
    field.setAttribute('data-pages-field', kind);
    if (hint) field.setAttribute('data-pages-hint', hint);
    if (choices) field.setAttribute('data-pages-choices', choices);
    if (kind !== 'tick') field.setAttribute('data-pages-empty', 'true');
    putPagesCaretBack();
    window.getSelection().collapseToEnd();
    insertPagesInline(`${safeHtml(field.outerHTML)}\u200b`, { spaced: true });
    rememberPagesEditorSelection();
    refreshPagesParts();
    finishPagesFormattingChange();
    setStatus('Box added. Click it to fill it in');
  };
  if (kind === 'tick') return add('');
  const hint = makePagesField('What to write in it', { text: 'Your name', list: 'Choose one', date: 'Choose a date' }[kind]);
  hint.input.maxLength = 100;
  const label = makePagesElement('label', {
    text: 'Choices, one on every line'
  });
  const choices = makePagesElement('textarea', {
    rows: 5,
    value: kind === 'list' ? 'Yes\nNo\nNot sure' : ''
  });
  label.append(choices);
  openPagesDialog({
    title: {
      text: 'Box for text',
      list: 'List to choose from',
      date: 'Box for a date'
    }[kind],
    content: kind === 'list' ? [hint.label, label] : [hint.label],
    action: 'Add',
    onAction: () => {
      const written = pagesParts.writeChoices(choices.value.split('\n'));
      if (!hint.input.value.trim()) return 'Write what belongs in the box.';
      if (kind === 'list' && !written) return 'Write at least one choice.';
      return () => add(hint.input.value.trim(), kind === 'list' ? written : '');
    }
  });
  hint.input.select();
}
function setPagesField(field, words) {
  const text = words.trim().slice(0, 1000);
  field.textContent = text || field.getAttribute('data-pages-hint') || 'Fill in';
  if (text) field.removeAttribute('data-pages-empty');
  else field.setAttribute('data-pages-empty', 'true');
  finishPagesFormattingChange();
}
const closePagesFieldEditor = () => document.querySelector('.pages-field-editor')?.remove();
// A small box right under the field. Enter keeps it, Escape does not, and Tab goes on to the next field.
function fillPagesField(field) {
  closePagesFieldEditor();
  if (!pagesMayFill()) return setStatus('This document is protected, so nothing can be filled in.');
  const kind = field.dataset.pagesField;
  if (kind === 'tick') {
    field.textContent = field.textContent === pagesParts.TICKS.on ? pagesParts.TICKS.off : pagesParts.TICKS.on;
    return finishPagesFormattingChange();
  }
  if (kind === 'list') {
    const isEmpty = field.hasAttribute('data-pages-empty');
    return openPagesMenu(
      field,
      field.title || 'Choose one',
      [
        ...pagesParts.readChoices(field.getAttribute('data-pages-choices')).map(choice => ({
          caption: choice,
          current: !isEmpty && choice === field.textContent,
          pick: () => setPagesField(field, choice)
        })),
        ...(isEmpty ? [] : [{ caption: 'Empty it', pick: () => setPagesField(field, '') }])
      ],
      'pages-menu-fields'
    );
  }
  const box = makePagesElement('div', { className: 'pages-field-editor' });
  const input = makePagesElement('input', {
    type: kind === 'date' ? 'date' : 'text'
  });
  input.setAttribute('aria-label', field.title);
  if (!field.hasAttribute('data-pages-empty') && kind === 'text') input.value = field.textContent;
  else input.placeholder = field.title;
  let isDone = false;
  const keep = () => {
    if (isDone) return;
    isDone = true;
    const words = kind === 'date' && input.value ? new Date(`${input.value}T12:00`).toLocaleDateString() : input.value;
    box.remove();
    // A date that was not touched stays as it is.
    if (kind === 'text' || input.value) setPagesField(field, words);
  };
  input.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      isDone = true;
      box.remove();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      const all = [...editor.querySelectorAll('.pages-field')];
      const next = event.key === 'Tab' && all[all.indexOf(field) + (event.shiftKey ? -1 : 1)];
      keep();
      if (next && next.dataset.pagesField !== 'tick') fillPagesField(next);
    }
  });
  input.addEventListener('blur', keep);
  box.append(input);
  document.body.append(box);
  const place = field.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(window.innerWidth - box.offsetWidth - 8, place.left))}px`;
  box.style.top = `${place.bottom + box.offsetHeight + 6 > window.innerHeight ? place.top - box.offsetHeight - 4 : place.bottom + 4}px`;
  input.focus();
  if (kind === 'date') input.showPicker?.();
}

/* ---------- Quick Parts ---------- */
const PAGES_PARTS_STORE = 'brightdesk-pages-parts';
function readPagesParts() {
  try {
    const kept = JSON.parse(localStorage.getItem(PAGES_PARTS_STORE) || '[]');
    return Array.isArray(kept) ? kept.filter(part => typeof part?.name === 'string' && typeof part.html === 'string') : [];
  } catch {
    return [];
  }
}
function keepPagesParts(parts) {
  try {
    localStorage.setItem(PAGES_PARTS_STORE, JSON.stringify(parts));
    return true;
  } catch {
    setStatus('There is no more room for Quick Parts. Delete one you do not need.');
    return false;
  }
}
function savePagesPart() {
  rememberPagesEditorSelection();
  const selection = window.getSelection();
  if (!pagesSavedEditorRange || pagesSavedEditorRange.collapsed) return setStatus('Select the text you want to use again first.');
  const holder = makePagesElement('div', {});
  holder.append(pagesSavedEditorRange.cloneContents());
  const name = makePagesField('Name', String(selection).trim().split(/\s+/).slice(0, 3).join(' ').slice(0, 40));
  name.input.maxLength = 40;
  openPagesDialog({
    title: 'Save as a Quick Part',
    content: [
      name.label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'Type the name in a document and press F3 to put the text there. Quick Parts stay on this computer.'
      })
    ],
    action: 'Save',
    onAction: () => {
      const wanted = name.input.value.trim();
      if (!wanted) return 'Write a name.';
      const others = readPagesParts().filter(part => part.name.toLowerCase() !== wanted.toLowerCase());
      if (others.length >= 200) return 'There are already 200 Quick Parts. Delete one first.';
      if (keepPagesParts([...others, { name: wanted, html: safeHtml(holder.innerHTML) }])) setStatus(`Quick Part “${wanted}” saved`);
    }
  });
  name.input.select();
}
// F3: the words in front of the cursor are the name of a Quick Part.
function insertPagesPartHere() {
  const selection = window.getSelection();
  const { anchorNode: node, anchorOffset: at } = selection;
  if (node?.nodeType !== Node.TEXT_NODE || !editor.contains(node)) return setStatus('Type the name of a Quick Part first, then press F3.');
  const before = node.data.slice(0, at).replaceAll('\u00a0', ' ').toLowerCase();
  const part = readPagesParts()
    .sort((one, two) => two.name.length - one.name.length)
    .find(({ name }) => before.endsWith(name.toLowerCase()) && !/[\p{L}\p{N}]/u.test(before.at(-name.length - 1) || ' '));
  if (!part) return setStatus('There is no Quick Part with this name.');
  selection.setBaseAndExtent(node, at - part.name.length, node, at);
  rememberPagesEditorSelection();
  insertPagesHtml(part.html);
}
function openPagesParts() {
  const list = makePagesElement('div', { className: 'pages-source-list' });
  openPagesDialog({ title: 'Quick Parts', content: [list] });
  readPagesParts().forEach(part => {
    const row = makePagesElement('div', { className: 'pages-source' });
    const remove = makePagesElement('button', {
      type: 'button',
      text: 'Delete'
    });
    remove.addEventListener('click', () => {
      if (keepPagesParts(readPagesParts().filter(one => one.name !== part.name))) row.remove();
    });
    const look = makePagesElement('div', {});
    look.innerHTML = safeHtml(part.html);
    row.append(
      makePagesElement('p', {
        text: `${part.name}: ${look.textContent.trim().slice(0, 80)}`
      }),
      remove
    );
    list.append(row);
  });
}
function addPagesPartTools(toolbar) {
  const group = pagesToolStack(ribbonGroup(toolbar, 'Parts'), 'pages-tool-stack');
  pagesTool(group, {
    icon: 'quickPart',
    caption: 'Quick Parts',
    hint: 'Text you use often. Save it once, and put it in again with F3',
    size: 'small',
    menu: true,
    action: button => {
      const parts = readPagesParts();
      openPagesMenu(
        button,
        'Quick Parts',
        [
          ...parts.map(part => ({
            caption: part.name,
            own: true,
            pick: () => insertPagesHtml(part.html)
          })),
          { caption: 'Save the chosen text…', pick: savePagesPart },
          ...(parts.length ? [{ caption: 'Delete Quick Parts…', pick: openPagesParts }] : [])
        ],
        'pages-menu-fields'
      );
    }
  });
  pagesTool(group, {
    icon: 'fillIn',
    caption: 'Box to fill in',
    hint: 'A place for text, a tick, a choice or a date, for forms',
    size: 'small',
    menu: true,
    action: button =>
      openPagesMenu(
        button,
        'Box to fill in',
        Object.entries(pagesParts.FIELDS).map(([kind, caption]) => ({
          caption,
          pick: () => openPagesNewField(kind)
        })),
        'pages-menu-fields'
      )
  });
}

function arrangePagesParts() {
  if (launchAppId !== 'pages') return;
  editor.addEventListener('click', event => {
    const field = event.target.closest?.('.pages-field');
    if (!field || state.app !== 'pages') return;
    event.preventDefault();
    fillPagesField(field);
  });
  document.addEventListener('scroll', closePagesFieldEditor, true);
}
