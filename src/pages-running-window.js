// Shows headers, footers and footnotes on the page. They sit around the text, not in it, so typing and Undo never touch them.
const pagesRunning = window.BrightdeskPagesRunning;

const pagesNoteMarks = parent => [...parent.querySelectorAll('.pages-footnote')];
// The numbers follow the order in the text.
function numberPagesNotes() {
  pagesNoteMarks(editor).forEach((mark, index) => {
    const number = String(index + 1);
    // Words typed right behind the number belong to the text, not to the number.
    const typed = mark.textContent.replace(/^\d*/, '');
    if (typed) mark.after(typed);
    if (mark.textContent !== number) mark.textContent = number;
    mark.title = mark.dataset.note || '';
  });
}

function makePagesNoteList(marks) {
  const list = makePagesElement('div', {});
  list.setAttribute('part', 'notes');
  list.className = 'pages-notes';
  marks.forEach(mark => {
    const note = makePagesElement('div', {
      text: `${mark.textContent}  ${mark.dataset.note || 'Empty note'}`
    });
    note.setAttribute('part', 'note');
    note.title = 'Click to change this note';
    note.addEventListener('mousedown', event => {
      event.preventDefault();
      editPagesFootnote(mark);
    });
    list.append(note);
  });
  return list;
}
// How much room the notes of one paragraph take at the bottom of its page.
function measurePagesNotes(block, measurer) {
  const marks = pagesNoteMarks(block);
  if (!marks.length) return 0;
  const list = makePagesNoteList(marks);
  measurer.replaceChildren(list);
  return list.getBoundingClientRect().height;
}

function showPagesRunning(page, number, count) {
  const inside = page.shadowRoot || page.attachShadow({ mode: 'open' });
  const running = pagesRunning.runningOf(activeDoc());
  const facts = {
    page: number,
    pages: count,
    date: new Date().toLocaleDateString(),
    title: activeDoc().title || 'Document'
  };
  const margin = pageLayout.PAGE_MARGINS[pageLayout.normalizePageLayout(activeDoc().pageSettings || {}).margin];
  const edge = part => {
    const words = pagesRunning.partOf(running, part, facts);
    const line = makePagesElement('div', {});
    line.setAttribute('part', words ? part : `${part} empty`);
    line.contentEditable = 'false';
    line.title = `Double-click to change the ${part}`;
    Object.assign(line.style, {
      left: `${margin}px`,
      right: `${margin}px`,
      height: `${margin}px`
    });
    pagesRunning.PLACES.forEach(place => {
      const piece = makePagesElement('span', { text: words?.[place] || '' });
      piece.setAttribute('part', place);
      line.append(piece);
    });
    line.addEventListener('mousedown', event => event.preventDefault());
    line.addEventListener('dblclick', () => editPagesRunning(part));
    return line;
  };
  const marks = pagesNoteMarks(page);
  const notes = marks.length ? makePagesNoteList(marks) : null;
  if (notes) {
    notes.contentEditable = 'false';
    Object.assign(notes.style, {
      left: `${margin}px`,
      right: `${margin}px`,
      bottom: `${margin}px`
    });
  }
  const wanted = [edge('header'), ...(notes ? [notes] : []), edge('footer')];
  let words = inside.querySelector('slot');
  if (!words) {
    words = document.createElement('slot');
    inside.append(words);
  }
  // The place that holds the text is never taken out, so the caret stays where it is.
  [...inside.children].forEach(child => child !== words && child.remove());
  words.before(wanted[0]);
  words.after(...wanted.slice(1));
  page.dataset.running = running?.footer && pagesRunning.partOf(running, 'footer', facts) ? 'true' : 'false';
}

/* ---------- changing them ---------- */
function savePagesRunning(value) {
  const doc = activeDoc();
  const running = pagesRunning.normalizeRunning(value);
  delete doc.pageNumbers;
  if (running) doc.running = running;
  else delete doc.running;
  applyPageLayout();
  persist();
  renderToolbar();
}

function editPagesRunning(part) {
  const now = pagesRunning.runningOf(activeDoc()) || pagesRunning.normalizeRunning({ header: { left: 'x' } });
  if (!pagesRunning.runningOf(activeDoc())) now.header.left = '';
  const fields = {};
  let last = null;
  const rows = ['header', 'footer'].map(name => {
    const row = makePagesElement('fieldset', {
      className: 'pages-running-row'
    });
    row.append(
      makePagesElement('legend', {
        text: name === 'header' ? 'Top of the page' : 'Bottom of the page'
      })
    );
    Object.entries({
      left: 'Left',
      center: 'Middle',
      right: 'Right'
    }).forEach(([place, caption]) => {
      const field = makePagesField(caption, now[name][place]);
      field.input.maxLength = 200;
      field.input.addEventListener('focus', () => (last = field.input));
      fields[`${name}-${place}`] = field.input;
      row.append(field.label);
    });
    return row;
  });
  const add = makePagesElement('div', { className: 'pages-running-fields' });
  Object.entries({
    page: 'Page number',
    pages: 'Number of pages',
    date: "Today's date",
    title: 'Document name'
  }).forEach(([name, caption]) => {
    const button = makePagesElement('button', {
      type: 'button',
      text: caption
    });
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => {
      last.setRangeText(`{${name}}`, last.selectionStart, last.selectionEnd, 'end');
      last.focus();
    });
    add.append(button);
  });
  const first = makePagesElement('label', { className: 'pages-running-first' });
  const box = makePagesElement('input', { type: 'checkbox' });
  box.checked = now.firstDifferent;
  first.append(box, 'Leave the first page empty');
  openPagesDialog({
    title: 'Header and footer',
    content: [
      makePagesElement('p', {
        text: 'Type words, or add a field. Fields fill themselves in on every page.'
      }),
      add,
      ...rows,
      first
    ],
    action: 'Save',
    onAction: () => () => {
      const row = name => ({
        left: fields[`${name}-left`].value,
        center: fields[`${name}-center`].value,
        right: fields[`${name}-right`].value
      });
      savePagesRunning({
        header: row('header'),
        footer: row('footer'),
        firstDifferent: box.checked
      });
      setStatus(pagesRunning.runningOf(activeDoc()) ? 'Header and footer saved' : 'Header and footer are empty');
    }
  });
  last = fields[`${part}-left`];
  last.focus();
}

function togglePagesPageNumbers() {
  const now = pagesRunning.runningOf(activeDoc());
  const has = Object.values(now?.footer || {}).some(text => text.includes('{page}'));
  const footer = { ...now?.footer };
  if (has)
    pagesRunning.PLACES.forEach(place => {
      if (footer[place]?.includes('{page}')) footer[place] = '';
    });
  else if (!footer.center) footer.center = '{page}';
  else footer.right = footer.right ? `${footer.right}  {page}` : '{page}';
  savePagesRunning({ ...now, footer });
  setStatus(has ? 'Page numbers are off' : 'Page numbers are on');
}

// Without a mark this adds a new footnote where the caret is.
function editPagesFootnote(mark) {
  const selection = window.getSelection();
  const inEditor = selection.rangeCount && editor.contains(selection.anchorNode);
  if (!mark && !inEditor && !pagesSavedEditorRange) {
    setStatus('Click in the text where the note belongs first.');
    return;
  }
  if (!mark && inEditor) rememberPagesEditorSelection();
  const label = makePagesElement('label', { text: 'Note' });
  const words = document.createElement('textarea');
  words.rows = 4;
  words.maxLength = pagesRunning.LONGEST_NOTE;
  words.value = mark?.dataset.note || '';
  label.append(words);
  const dialog = openPagesDialog({
    title: mark ? `Footnote ${mark.textContent}` : 'New footnote',
    content: [label],
    action: mark ? 'Save' : 'Add',
    onAction: () => {
      const text = words.value.trim();
      if (!text) return 'Write the note first.';
      return () => {
        if (mark) {
          mark.dataset.note = text;
          finishPagesFormattingChange();
          return;
        }
        putPagesCaretBack();
        window.getSelection().collapseToEnd();
        const fresh = makePagesElement('sup', {
          className: 'pages-footnote',
          text: '1'
        });
        fresh.dataset.note = text;
        const loose = () => [...editor.querySelectorAll('.pages-document-page > br')];
        const before = loose();
        document.execCommand('insertHTML', false, `${fresh.outerHTML}\u200b`);
        // The browser adds an empty line when the note goes at the end of a paragraph.
        loose().forEach(line => !before.includes(line) && line.remove());
        rememberPagesEditorSelection();
        finishPagesFormattingChange();
        setStatus('Footnote added');
      };
    }
  });
  if (mark) {
    const remove = makePagesElement('button', {
      type: 'button',
      text: 'Delete note'
    });
    remove.addEventListener('click', () => {
      dialog.close();
      mark.remove();
      finishPagesFormattingChange();
      setStatus('Footnote deleted');
    });
    dialog.querySelector('.pages-dialog-buttons').prepend(remove);
  }
  words.focus();
}

document.getElementById('editor').addEventListener('click', event => {
  const mark = event.target.closest?.('.pages-footnote');
  if (mark) editPagesFootnote(mark);
});
