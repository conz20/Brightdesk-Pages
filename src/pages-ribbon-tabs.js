// The Insert, Layout, References, Mailings and Review ribbons of the standalone Pages window, and Share.
// Loaded before app.js and shares its helpers. Nothing here runs on load.
/* global pagesHeldHtml:writable, $, state, editor, t, launchAppId, pagesTool, pagesToolStack, openPagesMenu, ribbonGroup, pageLayout, pagesSavedEditorRange, addPagesProofingTools, addPagesEnvelopeTools */
/* exported addPagesInsertRibbon, addPagesLayoutRibbon, addPagesReferencesRibbon, addPagesMailingsRibbon, addPagesReviewRibbon, addPagesVoiceGroup, arrangePagesShare, updatePagesSideRuler */

const pagesDocumentRules = window.BrightdeskPagesDocumentRules;
const PAGES_SYMBOLS = [...'©®™€£¥¢°±×÷≈≠≤≥½¼¾µπ∞√←→↑↓•…–—§¶†✓★'];
const PAGES_SPACES = [
  ['0px', 'None'],
  ['6px', 'Small'],
  ['12px', 'Medium'],
  ['24px', 'Large']
];
const PAGES_PICTURE_WIDTH = 1200;

/* ---------- shared pieces ---------- */
function putPagesCaretBack() {
  editor.focus();
  if (pagesSavedEditorRange && restorePagesEditorSelection()) return;
  const range = document.createRange();
  const lastPage = editor.querySelector('.pages-document-page:last-child');
  range.selectNodeContents(lastPage?.lastElementChild || lastPage || editor);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function insertPagesHtml(html) {
  putPagesCaretBack();
  insertPagesInline(safeHtml(html));
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}

function insertPagesText(text) {
  if (pagesIsTracking()) return trackPagesText(text);
  putPagesCaretBack();
  document.execCommand('insertText', false, text);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}

// The whole paragraph, list or table the cursor is in.
function currentPagesTopBlock() {
  putPagesCaretBack();
  let node = window.getSelection().getRangeAt(0).startContainer;
  while (node && node !== editor && !node.parentElement?.classList.contains('pages-document-page')) node = node.parentElement;
  const block = node && node !== editor ? node : editor.querySelector('.pages-document-page')?.lastElementChild || null;
  // A table over several pages counts as one.
  return block?.tagName === 'TABLE' ? joinPagesTable(block) : block;
}

function makePagesElement(tag, { text, ...properties } = {}) {
  const element = Object.assign(document.createElement(tag), properties);
  if (text !== undefined) element.textContent = text;
  return element;
}

function makePagesBreak() {
  const marker = document.createElement('hr');
  marker.setAttribute('data-pages-page-break', 'true');
  return marker;
}

function openPagesDialog({ title, content, action, onAction }) {
  const dialog = makePagesElement('dialog', { className: 'pages-dialog' });
  dialog.setAttribute('aria-label', title);
  const form = document.createElement('form');
  form.method = 'dialog';
  const problem = makePagesElement('p', { className: 'pages-dialog-problem' });
  problem.setAttribute('role', 'alert');
  const buttons = makePagesElement('div', {
    className: 'pages-dialog-buttons'
  });
  const close = makePagesElement('button', {
    type: 'button',
    text: action ? 'Cancel' : 'Close'
  });
  close.addEventListener('click', () => dialog.close());
  buttons.append(close);
  if (action)
    buttons.append(
      makePagesElement('button', {
        type: 'submit',
        className: 'is-main',
        text: action
      })
    );
  form.append(makePagesElement('h2', { text: title }), ...content, problem, buttons);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const result = onAction?.();
    if (typeof result === 'string') {
      problem.textContent = result;
      return;
    }
    // The document cannot be changed while the dialog covers it.
    dialog.close();
    result?.();
  });
  dialog.append(form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function makePagesField(caption, value = '') {
  const label = makePagesElement('label', { text: caption });
  const input = makePagesElement('input', { type: 'text', value });
  label.append(input);
  return { label, input };
}

function choosePagesFile(accept, use) {
  const input = makePagesElement('input', { type: 'file', accept });
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (file) use(file).catch(error => setStatus(error.message || 'That file could not be used.'));
  });
  input.click();
}

/* ---------- Insert ---------- */
function insertPagesCoverPage() {
  const first = editor.querySelector('.pages-document-page');
  const subtitle = makePagesElement('p', {
    className: 'pages-doc-subtitle',
    text: 'Subtitle'
  });
  const day = makePagesElement('p', {
    text: new Date().toLocaleDateString(state.displayLanguage, {
      dateStyle: 'long'
    })
  });
  first.prepend(
    makePagesElement('p', {
      className: 'pages-doc-title',
      text: activeDoc().title || 'Title'
    }),
    subtitle,
    day,
    makePagesBreak()
  );
  finishPagesFormattingChange();
  setStatus('Cover page added');
}

function insertPagesBlankPage() {
  const block = currentPagesTopBlock();
  const empty = document.createElement('p');
  empty.append(document.createElement('br'));
  if (block) block.after(makePagesBreak(), empty, makePagesBreak());
  else editor.querySelector('.pages-document-page').append(makePagesBreak(), empty, makePagesBreak());
  finishPagesFormattingChange();
  setStatus('Blank page added');
}

function openPagesTablePicker(button) {
  const menu = openPagesMenu(button, 'Table size', [], 'pages-menu-table');
  const size = makePagesElement('p', { text: 'Choose a table size' });
  const grid = makePagesElement('div', { className: 'pages-table-grid' });
  const mark = (rows, columns) => {
    size.textContent = `${columns} × ${rows} table`;
    [...grid.children].forEach((cell, index) => cell.classList.toggle('is-on', index % 8 < columns && Math.floor(index / 8) < rows));
  };
  for (let index = 0; index < 48; index++) {
    const rows = Math.floor(index / 8) + 1;
    const columns = (index % 8) + 1;
    const cell = makePagesElement('button', { type: 'button' });
    cell.setAttribute('aria-label', `${columns} columns, ${rows} rows`);
    cell.addEventListener('mouseenter', () => mark(rows, columns));
    cell.addEventListener('focus', () => mark(rows, columns));
    cell.addEventListener('mousedown', event => event.preventDefault());
    cell.addEventListener('click', () => {
      menu.hidePopover();
      insertPagesHtml(`<table><tbody>${`<tr>${'<td><br></td>'.repeat(columns)}</tr>`.repeat(rows)}</tbody></table><p><br></p>`);
    });
    grid.append(cell);
  }
  grid.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[event.key];
    const next = step && grid.children[[...grid.children].indexOf(document.activeElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  menu.append(size, grid);
  grid.firstElementChild.focus();
}

async function readPagesPicture(file) {
  const reader = new FileReader();
  await new Promise((resolve, reject) => {
    reader.onload = resolve;
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return fitPagesPicture(reader.result);
}

// The picture in a size that a document can hold.
async function fitPagesPicture(original) {
  const picture = new Image();
  picture.src = original;
  try {
    await picture.decode();
  } catch {
    throw new Error('That picture could not be opened.');
  }
  const scale = Math.min(1, PAGES_PICTURE_WIDTH / picture.naturalWidth);
  const width = Math.max(1, Math.round(picture.naturalWidth * scale));
  const height = Math.max(1, Math.round(picture.naturalHeight * scale));
  if (scale === 1 && pagesDocumentRules.isSafePictureSource(original)) return { source: original, width, height };
  const canvas = Object.assign(document.createElement('canvas'), {
    width,
    height
  });
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(picture, 0, 0, width, height);
  const source = [0.88, 0.7, 0.5].map(quality => canvas.toDataURL('image/jpeg', quality)).find(pagesDocumentRules.isSafePictureSource);
  if (!source) throw new Error('That picture is too large for a document.');
  return { source, width, height };
}

async function insertPagesPicture(file) {
  const { source, width, height } = await readPagesPicture(file);
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 200);
  const picture = makePagesElement('img', {
    className: 'pages-picture',
    src: source,
    alt: name,
    width,
    height
  });
  insertPagesHtml(picture.outerHTML);
  setStatus('Picture added');
}

function insertPagesLink() {
  const words = pagesSavedEditorRange && !pagesSavedEditorRange.collapsed ? pagesSavedEditorRange.toString() : '';
  const text = makePagesField('Words to show', words);
  const address = makePagesField('Web or email address');
  openPagesDialog({
    title: 'Insert link',
    content: [text.label, address.label],
    action: 'Insert',
    onAction: () => {
      const href = pagesDocumentRules.normalizeLinkAddress(address.input.value);
      if (!href) return 'Type a web address such as example.com, or an email address.';
      const link = makePagesElement('a', {
        text: text.input.value.trim() || address.input.value.trim()
      });
      link.setAttribute('href', href);
      return () => insertPagesHtml(link.outerHTML);
    }
  });
  (words ? address : text).input.focus();
}

function togglePagesParagraphClass(name) {
  const block = selectedPagesBlocks()[0];
  if (block?.tagName !== 'P' || (block.className && block.className !== name)) {
    setStatus('Click in a normal paragraph first.');
    return;
  }
  block.className = block.className === name ? '' : name;
  if (!block.className) block.removeAttribute('class');
  finishPagesFormattingChange();
}

function addPagesInsertRibbon(toolbar) {
  const word = key => t(`common.${key}`);
  const pages = pagesToolStack(ribbonGroup(toolbar, 'Pages'), 'pages-tool-stack');
  pagesTool(pages, {
    icon: 'cover',
    caption: 'Cover page',
    size: 'small',
    action: insertPagesCoverPage
  });
  pagesTool(pages, {
    icon: 'blank',
    caption: 'Blank page',
    size: 'small',
    action: insertPagesBlankPage
  });
  pagesTool(pages, {
    icon: 'pageBreak',
    caption: 'Page break',
    size: 'small',
    action: insertPagesPageBreak
  });

  pagesTool(ribbonGroup(toolbar, 'Tables'), {
    icon: 'table',
    caption: 'Table',
    size: 'large',
    menu: true,
    action: openPagesTablePicker
  });

  pagesTool(ribbonGroup(toolbar, 'Illustrations'), {
    icon: 'picture',
    caption: 'Pictures',
    hint: 'Add a picture from this computer',
    size: 'large',
    action: () => choosePagesFile('image/png,image/jpeg,image/gif,image/webp', insertPagesPicture)
  });
  const drawings = toolbar.lastElementChild.firstElementChild;
  [
    ['shapes', 'Shapes', 'Boxes, arrows, stars, speech bubbles and more', openPagesShapes],
    ['icons', 'Icons', 'More than 5,000 free icons that work offline', () => void openPagesIcon()],
    ['diagram', 'Diagram', 'Steps, circles, trees and more, made from a list of words', () => openPagesDiagram()],
    ['chart', 'Chart', 'Draw numbers as columns, lines or a pie', () => openPagesChart()],
    ['pen', 'Draw', 'Draw by hand with a mouse, pen or finger', () => openPagesDrawing()]
  ].forEach(([icon, caption, hint, action]) => pagesTool(drawings, { icon, caption, hint, size: 'large', action }));
  pagesTool(drawings, {
    icon: 'textBox',
    caption: 'Text box',
    hint: 'A box with its own words, with the text around it',
    size: 'large',
    action: insertPagesTextBox
  });

  const links = pagesToolStack(ribbonGroup(toolbar, 'Links'), 'pages-tool-stack');
  pagesTool(links, {
    icon: 'link',
    caption: 'Link',
    size: 'small',
    action: insertPagesLink
  });
  addPagesBookmarkTool(links);

  const edges = ribbonGroup(toolbar, 'Header & Footer');
  ['header', 'footer'].forEach(part =>
    pagesTool(edges, {
      icon: 'margins',
      caption: part === 'header' ? 'Header' : 'Footer',
      hint: `Words at the ${part === 'header' ? 'top' : 'bottom'} of every page`,
      size: 'large',
      action: () => editPagesRunning(part)
    })
  );
  pagesTool(edges, {
    icon: 'pageNumber',
    caption: 'Page number',
    hint: 'Print a number at the bottom of every page',
    size: 'large',
    pressed: Object.values(pagesRunning.runningOf(activeDoc())?.footer || {}).some(text => text.includes('{page}')),
    action: togglePagesPageNumbers
  });

  addPagesPartTools(toolbar);

  const textGroup = ribbonGroup(toolbar, 'Text');
  pagesTool(textGroup, {
    icon: 'signature',
    caption: 'Signature line',
    hint: 'A line with a name under it, to sign by typing or drawing',
    size: 'large',
    action: () => openPagesSignature()
  });
  pagesTool(textGroup, { icon: 'wordArt', caption: 'WordArt', hint: 'Large words with colours, edges and bends', size: 'large', action: () => openPagesWordArt() });
  const text = pagesToolStack(textGroup, 'pages-tool-stack');
  pagesTool(text, {
    icon: 'calendar',
    caption: word('date'),
    size: 'small',
    action: () => insertPagesText(new Date().toLocaleDateString())
  });
  pagesTool(text, {
    icon: 'dropCap',
    caption: 'Drop cap',
    size: 'small',
    action: () => togglePagesParagraphClass('pages-doc-dropcap')
  });
  pagesTool(text, {
    icon: 'line',
    caption: word('horizontalLine'),
    size: 'small',
    action: () => insertPagesHtml('<hr><p><br></p>')
  });

  const symbols = ribbonGroup(toolbar, 'Symbols');
  pagesTool(symbols, {
    icon: 'equation',
    caption: 'Equation',
    hint: 'Write fractions, roots, sums and other maths',
    size: 'large',
    action: () => openPagesEquation()
  });
  pagesTool(symbols, {
    icon: 'symbol',
    caption: 'Symbol',
    size: 'large',
    menu: true,
    action: button =>
      openPagesMenu(
        button,
        'Symbols',
        PAGES_SYMBOLS.map(symbol => ({
          caption: symbol,
          pick: () => insertPagesText(symbol)
        })),
        'pages-menu-symbols'
      )
  });
}

/* ---------- Layout ---------- */
function changePagesPageSetup(key, value) {
  activeDoc().pageSettings = pageLayout.normalizePageLayout({
    ...activeDoc().pageSettings,
    [key]: value
  });
  applyPageLayout();
  activeDoc().html = serializePagesDocument();
  persist();
  renderToolbar();
}

function addPagesSpacingField(container, caption, choices, property) {
  const label = makePagesElement('label', {
    className: 'pages-spacing-field',
    text: caption
  });
  const select = makePagesElement('select', {
    className: 'page-setting-select'
  });
  select.append(...choices.map(([value, text]) => makePagesElement('option', { value, text })));
  const block = window.getSelection()?.anchorNode?.parentElement?.closest(PAGES_BLOCKS);
  const now = block && editor.contains(block) ? block.style[property] : '';
  select.value = choices.some(([value]) => value === now) ? now : choices[0][0];
  select.addEventListener('pointerdown', () => rememberPagesEditorSelection(true));
  select.addEventListener('change', () =>
    styleSelectedPagesBlocks(chosen => {
      chosen.style[property] = property === 'marginLeft' && select.value === '0px' ? '' : select.value;
    })
  );
  label.append(select);
  container.append(label);
}

function addPagesLayoutRibbon(toolbar) {
  const now = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  const setup = ribbonGroup(toolbar, 'Page setup');
  [
    [
      'Margins',
      'margins',
      'margin',
      {
        normal: 'Normal',
        narrow: 'Narrow',
        moderate: 'Moderate',
        wide: 'Wide',
        none: 'No margins'
      }
    ],
    ['Orientation', 'orientation', 'orientation', { portrait: 'Portrait', landscape: 'Landscape' }],
    ['Size', 'paper', 'size', Object.fromEntries(Object.entries(pageLayout.PAGE_SIZES).map(([id, size]) => [id, size.label]))]
  ].forEach(([caption, icon, key, choices]) => {
    pagesTool(setup, {
      icon,
      caption,
      hint: `${caption}: ${choices[now[key]]}`,
      size: 'large',
      menu: true,
      action: button =>
        openPagesMenu(
          button,
          caption,
          Object.entries(choices).map(([value, name]) => ({
            caption: name,
            current: value === now[key],
            pick: () => changePagesPageSetup(key, value)
          })),
          'pages-menu-setup'
        )
    });
  });
  pagesTool(setup, {
    icon: 'columns',
    caption: 'Columns',
    hint: 'Set this section in one, two or three columns',
    size: 'large',
    menu: true,
    action: openPagesColumnsMenu
  });
  pagesTool(setup, {
    icon: 'pageBreak',
    caption: 'Breaks',
    hint: 'Start a new page, column or section',
    size: 'large',
    menu: true,
    action: openPagesBreaksMenu
  });
  addPagesLineTools(pagesToolStack(setup, 'pages-tool-stack'));

  const paragraph = ribbonGroup(toolbar, t('common.paragraph'));
  const indents = pagesToolStack(paragraph, 'pages-tool-stack');
  const steps = [0, 1, 2, 3, 4].map(step => [`${step * PAGES_INDENT_STEP}px`, step ? `${(step * PAGES_INDENT_STEP * 0.0264583).toFixed(1)} cm` : 'None']);
  addPagesSpacingField(indents, 'Indent', steps, 'marginLeft');
  const spaces = pagesToolStack(paragraph, 'pages-tool-stack');
  addPagesSpacingField(spaces, 'Space before', PAGES_SPACES, 'marginTop');
  addPagesSpacingField(spaces, 'Space after', PAGES_SPACES, 'marginBottom');
  pagesTool(paragraph, {
    icon: 'tabs',
    caption: 'Tabs',
    hint: 'Where the Tab key takes the words, with dots in between if you like',
    size: 'large',
    action: openPagesTabs
  });
  pagesTool(paragraph, {
    icon: 'borders',
    caption: 'Borders',
    hint: 'Lines around a paragraph and a colour behind it',
    size: 'large',
    action: openPagesBorders
  });
}

/* ---------- References ---------- */
function insertPagesCaption() {
  const block = currentPagesTopBlock();
  if (!block) return;
  const kind = block.tagName === 'TABLE' || block.querySelector('table') ? 'Table' : 'Figure';
  const used = [...editor.querySelectorAll('.pages-doc-caption')].filter(caption => caption.textContent.startsWith(kind)).length;
  const caption = makePagesElement('p', {
    className: 'pages-doc-caption',
    text: `${kind} ${used + 1}: Describe it here`
  });
  block.after(caption);
  const range = document.createRange();
  range.setStart(caption.firstChild, `${kind} ${used + 1}: `.length);
  range.setEnd(caption.firstChild, caption.firstChild.length);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}

/* ---------- endnotes ---------- */
// A small number in the text and the same number in a list at the end. Numbers follow the order in the text.
function insertPagesEndnote() {
  putPagesCaretBack();
  const selection = window.getSelection();
  if (!selection.rangeCount || !editor.contains(selection.anchorNode) || selection.anchorNode.parentElement?.closest('.pages-doc-notes')) {
    setStatus('Click in the text where the note belongs first.');
    return;
  }
  const oldList = editor.querySelector('.pages-doc-notes');
  const oldNotes = [...(oldList?.children || [])];
  const mark = makePagesElement('sup', { className: 'pages-doc-note', text: 'new' });
  const range = selection.getRangeAt(0);
  range.collapse(false);
  range.insertNode(mark);
  const marks = [...editor.querySelectorAll('.pages-doc-note')];
  const list = oldList || makePagesElement('ol', { className: 'pages-doc-notes' });
  const fresh = makePagesElement('li', { text: 'Write the note here' });
  list.replaceChildren(
    ...marks.map(item => (item === mark ? fresh : oldNotes[Number(item.textContent) - 1] || makePagesElement('li', { text: 'Write the note here' })))
  );
  marks.forEach((item, index) => (item.textContent = String(index + 1)));
  if (!oldList) {
    const pages = editor.querySelectorAll('.pages-document-page');
    const end = pages[pages.length - 1] || editor;
    end.append(makePagesElement('h2', { text: 'Notes' }), list);
  }
  const words = document.createRange();
  words.selectNodeContents(fresh);
  selection.removeAllRanges();
  selection.addRange(words);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
  fresh.scrollIntoView({ block: 'center' });
}

function addPagesReferencesRibbon(toolbar) {
  pagesTool(ribbonGroup(toolbar, 'Table of contents'), {
    icon: 'contents',
    caption: 'Table of contents',
    hint: 'Insert or update a linked table of contents from document headings',
    size: 'large',
    action: insertOrUpdatePagesTableOfContents
  });
  const notes = ribbonGroup(toolbar, 'Notes');
  pagesTool(notes, {
    icon: 'numbering',
    caption: 'Footnote',
    hint: 'Add a small number here and a note at the bottom of this page',
    size: 'large',
    action: () => editPagesFootnote()
  });
  pagesTool(notes, {
    icon: 'numbering',
    caption: 'Endnote',
    hint: 'Add a small number here and a note at the end of the document',
    size: 'large',
    action: insertPagesEndnote
  });
  pagesTool(ribbonGroup(toolbar, 'Captions'), {
    icon: 'caption',
    caption: 'Insert caption',
    hint: 'Add a numbered caption under the picture or table the cursor is in',
    size: 'large',
    action: insertPagesCaption
  });
  addPagesReferenceTools(toolbar);
  addPagesIndexTools(toolbar);
}

/* ---------- Mailings and email ---------- */
// The list stays in memory only. It is never saved with the document.
let pagesRecipients = null;

async function choosePagesRecipients(file) {
  if (file.size > 2_000_000) throw new Error('That list is too large.');
  pagesRecipients = pagesDocumentRules.readRecipients(await file.text());
  renderToolbar();
  setStatus(`${pagesRecipients.people.length} people ready for Mailings`);
}

function fillPagesLetter(html, person) {
  const letter = document.createElement('div');
  letter.innerHTML = safeHtml(html);
  const walker = document.createTreeWalker(letter, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) walker.currentNode.nodeValue = pagesDocumentRules.fillMergeFields(walker.currentNode.nodeValue, person);
  return letter.innerHTML;
}

function previewPagesLetters() {
  const html = serializePagesDocument();
  const { people } = pagesRecipients;
  let index = 0;
  const count = makePagesElement('p', { className: 'pages-letter-count' });
  count.setAttribute('aria-live', 'polite');
  const letter = makePagesElement('div', { className: 'pages-letter editor' });
  const show = step => {
    index = (index + step + people.length) % people.length;
    count.textContent = `Letter ${index + 1} of ${people.length}`;
    letter.innerHTML = fillPagesLetter(html, people[index]);
  };
  const steps = makePagesElement('div', { className: 'pages-dialog-steps' });
  [
    ['Previous', -1],
    ['Next', 1]
  ].forEach(([text, step]) => {
    const button = makePagesElement('button', { type: 'button', text });
    button.addEventListener('click', () => show(step));
    steps.append(button);
  });
  steps.append(count);
  show(0);
  openPagesDialog({ title: 'Preview letters', content: [steps, letter] });
}

// Shows every letter in the window just long enough to write the PDF, then puts the document back.
async function finishPagesLetters() {
  if (pagesHeldHtml !== null) return;
  const html = serializePagesDocument();
  const merged = pagesRecipients.people.map(person => fillPagesLetter(html, person)).join(makePagesBreak().outerHTML);
  clearTimeout(pagesPaginationTimer);
  editor.contentEditable = 'false';
  pagesHeldHtml = html;
  try {
    editor.innerHTML = merged;
    paginatePagesDocument();
    const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
    const result = await window.brightdesk.exportPdf({
      title: `${activeDoc().title} letters`,
      pageSize: settings.size,
      landscape: settings.orientation === 'landscape'
    });
    setStatus(result?.canceled ? 'No letters were made' : `${pagesRecipients.people.length} letters saved as one PDF`);
  } catch (error) {
    setStatus('The letters could not be made.');
    console.warn(error);
  } finally {
    editor.innerHTML = html;
    pagesHeldHtml = null;
    editor.contentEditable = 'true';
    paginatePagesDocument();
    refreshPagesOutline();
    updatePagesStatusBar();
  }
}

async function emailPagesDocument(asPdf) {
  const subject = activeDoc().title || 'Document';
  try {
    if (asPdf && !(await exportPdf())) return;
    const body = asPdf ? '' : readPagesFinalText(() => [...editor.querySelectorAll('.pages-document-page')].map(page => page.innerText.trim()).join('\n\n'));
    const { shortened } = await window.brightdesk.composeEmail({
      subject,
      body,
      showPdf: asPdf
    });
    setStatus(asPdf ? 'Drag the PDF into your new email' : shortened ? 'Email opened. The text was too long, so only the start is in it' : 'Email opened');
  } catch (error) {
    setStatus('No email program could be opened on this computer.');
    console.warn(error);
  }
}

function addPagesMailingsRibbon(toolbar) {
  const needsList = pagesRecipients ? undefined : 'Select recipients first';
  addPagesEnvelopeTools(toolbar);
  pagesTool(ribbonGroup(toolbar, 'Start mail merge'), {
    icon: 'people',
    caption: 'Select recipients',
    hint: 'Choose a CSV list. The first row names the columns',
    size: 'large',
    action: () => choosePagesFile('.csv,text/csv', choosePagesRecipients)
  });
  pagesTool(ribbonGroup(toolbar, 'Write & insert fields'), {
    icon: 'mergeField',
    caption: 'Insert merge field',
    size: 'large',
    menu: true,
    unavailable: needsList,
    action: button =>
      openPagesMenu(
        button,
        'Merge fields',
        pagesRecipients.fields.map(name => ({
          caption: name,
          own: true,
          pick: () => insertPagesText(`«${name}»`)
        })),
        'pages-menu-fields'
      )
  });
  pagesTool(ribbonGroup(toolbar, 'Preview results'), {
    icon: 'preview',
    caption: 'Preview letters',
    size: 'large',
    unavailable: needsList,
    action: previewPagesLetters
  });
  pagesTool(ribbonGroup(toolbar, 'Finish'), {
    icon: 'export',
    caption: 'Finish & merge',
    hint: 'Save one letter for each person in a PDF',
    size: 'large',
    unavailable: needsList,
    action: finishPagesLetters
  });
  const email = ribbonGroup(toolbar, 'Email');
  pagesTool(email, {
    icon: 'email',
    caption: 'Email text',
    hint: 'Open your email program with this document as the message',
    size: 'large',
    action: () => emailPagesDocument(false)
  });
  pagesTool(email, {
    icon: 'emailFile',
    caption: 'Email as PDF',
    hint: 'Save a PDF, then open your email program so you can attach it',
    size: 'large',
    action: () => emailPagesDocument(true)
  });
}

function arrangePagesShare() {
  const share = makePagesElement('button', {
    type: 'button',
    id: 'pages-share',
    className: 'primary',
    text: 'Share'
  });
  share.setAttribute('aria-haspopup', 'true');
  share.prepend(pagesRibbonIcons.createIcon('share', 15));
  share.addEventListener('click', () =>
    openPagesMenu(
      share,
      'Share',
      [
        { caption: 'Email text', pick: () => emailPagesDocument(false) },
        { caption: 'Email as PDF', pick: () => emailPagesDocument(true) },
        { caption: 'Save as PDF', pick: () => void exportPdf() },
        { caption: 'Save as Word file', pick: () => void exportCurrent() }
      ],
      'pages-menu-share'
    )
  );
  $('top-actions').append(share);
}

/* ---------- Review and Voice ---------- */
function showPagesWordCount() {
  const text = readPagesFinalText(() => [...editor.querySelectorAll('.pages-document-page')].map(page => page.innerText).join('\n'));
  const list = makePagesElement('dl', { className: 'pages-count-list' });
  [
    ['Pages', editor.querySelectorAll('.pages-document-page').length],
    ['Words', pagesRibbonIcons.countWords(text)],
    ['Characters without spaces', text.replace(/\s/g, '').length],
    ['Characters with spaces', text.replace(/\n/g, '').length],
    ['Paragraphs', [...editor.querySelectorAll(PAGES_BLOCKS)].filter(block => block.textContent.trim() && !block.querySelector(PAGES_BLOCKS)).length]
  ].forEach(([name, count]) => list.append(makePagesElement('dt', { text: name }), makePagesElement('dd', { text: count.toLocaleString() })));
  openPagesDialog({ title: t('common.wordCount'), content: [list] });
}

function addPagesReviewRibbon(toolbar) {
  const proofing = ribbonGroup(toolbar, t('common.proofing'));
  pagesTool(proofing, {
    icon: 'proofing',
    caption: t('common.spellCheck'),
    hint: 'Turn the spelling underline on or off',
    size: 'large',
    action: togglePagesSpelling
  });
  const addCompare = addPagesProofingTools(proofing, toolbar);
  pagesTool(proofing, {
    icon: 'count',
    caption: t('common.wordCount'),
    size: 'large',
    action: showPagesWordCount
  });
  const speech = pagesToolStack(ribbonGroup(toolbar, 'Speech & language'), 'pages-tool-stack');
  pagesTool(speech, {
    icon: 'speak',
    caption: 'Read aloud',
    hint: 'Start, pause or resume using a voice on this computer',
    size: 'small',
    action: togglePagesReadAloud
  });
  pagesTool(speech, {
    icon: 'stop',
    caption: 'Stop',
    hint: 'Stop reading the document',
    size: 'small',
    action: () => stopPagesReadAloud()
  });
  pagesTool(speech, {
    icon: 'language',
    caption: 'Language',
    size: 'small',
    action: () => $('manage-languages').click()
  });
  addPagesReviewGroups(toolbar);
  addPagesSafetyTools(toolbar);
  addCompare();
}

function addPagesVoiceGroup(toolbar) {
  const voice = ribbonGroup(toolbar, 'Voice');
  pagesTool(voice, {
    icon: 'microphone',
    caption: 'Dictate',
    size: 'large',
    hint: 'Speak and Pages types it, on this computer and without the internet',
    pressed: pagesDictationIsOn(),
    action: togglePagesDictation
  }).dataset.pagesDictate = 'true';
  pagesTool(voice, {
    icon: 'speak',
    caption: 'Read aloud',
    hint: 'Start, pause or resume using a voice on this computer',
    size: 'large',
    action: togglePagesReadAloud
  });
}

/* ---------- ruler down the side ---------- */
function updatePagesSideRuler() {
  if (launchAppId !== 'pages') return;
  const column = editor.closest('.pages-editor-column');
  const ruler = $('pages-side-ruler');
  ruler.hidden = state.app !== 'pages' || !state.showRuler || currentPagesView() !== 'print';
  if (ruler.hidden) return;
  const margin = pageLayout.PAGE_MARGINS[pageLayout.normalizePageLayout(activeDoc().pageSettings || {}).margin];
  const zoom = state.editorZoom / 100;
  const centimetre = (96 / 2.54) * zoom;
  const top = column.getBoundingClientRect().top - column.scrollTop;
  ruler.replaceChildren(
    ...[...editor.querySelectorAll('.pages-document-page')].map(page => {
      const place = page.getBoundingClientRect();
      const strip = makePagesElement('div', { className: 'pages-side-strip' });
      strip.style.cssText = `top:${place.top - top}px;height:${place.height}px;--margin:${margin * zoom}px`;
      for (let mark = 1; mark * centimetre < place.height; mark++) {
        const number = makePagesElement('span', { text: String(mark) });
        number.style.top = `${mark * centimetre}px`;
        strip.append(number);
      }
      return strip;
    })
  );
}
