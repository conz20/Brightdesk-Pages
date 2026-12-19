// Format painter, change case, sort and paragraph marks for the Home ribbon of the standalone Pages window.
// Loaded before app.js and shares its helpers. Nothing here runs on load.
/* global $, editor, pagesFontStyle, pagesAccessibility, openPagesMenu, selectedPagesBlocks, changePagesText, applyPagesInlineFormat, finishPagesFormattingChange, rememberPagesEditorSelection, restorePagesEditorSelection, pagesSavedEditorRange, setStatus, PAGES_BLOCKS, SAFE_PAGES_FONT_FAMILIES, SAFE_PAGES_FONT_SIZES, PAGES_TEXT_COLOURS, PAGES_HIGHLIGHTS */
/* exported togglePagesPainter, openPagesCaseMenu, sortPagesBlocks, togglePagesMarks, pagesMarksAreShown */

const PAGES_PAINTER_SWITCHES = ['bold', 'italic', 'underline', 'strikeThrough', 'subscript', 'superscript'];
const PAGES_PAINTER_STYLES = ['font-family', 'font-size', 'color', 'background-color'];
let pagesPainter = null;

function setPagesPainter(look) {
  pagesPainter = look;
  editor.classList.toggle('is-painting', Boolean(look));
  document.querySelectorAll('[data-pages-painter]').forEach(button => button.setAttribute('aria-pressed', String(Boolean(look))));
}

// The browser rewrites colours and font lists, so compare them in the browser's own spelling.
function nameOfPagesStyle(property, value) {
  const same = list => list.map(([, colour]) => [colour, colour]);
  const choices = {
    'font-family': Object.entries(SAFE_PAGES_FONT_FAMILIES),
    'font-size': [...SAFE_PAGES_FONT_SIZES].map(size => [size, size]),
    color: same(PAGES_TEXT_COLOURS),
    'background-color': same(PAGES_HIGHLIGHTS)
  }[property];
  const probe = document.createElement('span').style;
  const found = choices.find(([, written]) => {
    probe.setProperty(property, written);
    return probe.getPropertyValue(property) === value;
  });
  if (found) return found[0];
  const name = value.replace(/^["'](.*)["']$/, '$1');
  return property === 'font-family' && pagesFontStyle(name) ? name : '';
}

function readPagesLook() {
  const [block] = selectedPagesBlocks();
  if (!block) return null;
  const start = window.getSelection().getRangeAt(0).startContainer;
  const element = start.nodeType === Node.TEXT_NODE ? start.parentElement : start;
  const styles = PAGES_PAINTER_STYLES.map(name => {
    let place = element;
    while (place && place !== block && !place.style.getPropertyValue(name)) place = place.parentElement;
    return [name, place && place !== block ? nameOfPagesStyle(name, place.style.getPropertyValue(name)) : ''];
  }).filter(([, value]) => value);
  return {
    switches: PAGES_PAINTER_SWITCHES.map(name => [name, document.queryCommandState(name)]),
    styles,
    tag: block.tagName,
    blockStyle: block.getAttribute('style') || '',
    blockClass: /^pages-doc-(?:title|subtitle|no-spacing)$/.test(block.className) ? block.className : ''
  };
}

// Copies how the text looks. The next text you select takes the same look.
function togglePagesPainter() {
  if (pagesPainter) {
    setPagesPainter(null);
    setStatus('Format painter off');
    return;
  }
  const look = readPagesLook();
  if (!look) {
    setStatus('Click in the text you want to copy the look of first.');
    return;
  }
  setPagesPainter(look);
  setStatus('Now select the text to change');
  document.addEventListener('pointerup', usePagesPainter);
  document.addEventListener('keydown', stopPagesPainterOnEscape);
}

function stopPagesPainter() {
  setPagesPainter(null);
  document.removeEventListener('pointerup', usePagesPainter);
  document.removeEventListener('keydown', stopPagesPainterOnEscape);
}

function stopPagesPainterOnEscape(event) {
  if (event.key === 'Escape') stopPagesPainter();
}

function usePagesPainter(event) {
  if (!pagesPainter || !editor.contains(event.target)) return;
  const selection = window.getSelection();
  if (!selection.rangeCount || selection.isCollapsed) return;
  const look = pagesPainter;
  stopPagesPainter();
  rememberPagesEditorSelection(true);
  const blocks = selectedPagesBlocks();
  const wholeBlocks = blocks.map(block => block.textContent.trim()).join('') === selection.toString().replace(/\n/g, '').trim();
  changePagesText('removeFormat');
  look.switches.forEach(([name, on]) => {
    if (document.queryCommandState(name) !== on) changePagesText(name);
  });
  look.styles.forEach(([name, value]) => applyPagesInlineFormat(name, value));
  if (wholeBlocks && /^(?:P|H[1-3])$/.test(look.tag)) {
    selectedPagesBlocks().forEach(block => {
      if (!/^(?:P|H[1-3])$/.test(block.tagName)) return;
      const next = document.createElement(look.tag);
      if (look.blockStyle) next.setAttribute('style', look.blockStyle);
      if (look.blockClass && look.tag === 'P') next.className = look.blockClass;
      next.append(...block.childNodes);
      block.replaceWith(next);
    });
    finishPagesFormattingChange();
  }
  setStatus('Look copied');
}

/* ---------- change case ---------- */
function changePagesCase(kind) {
  editor.focus();
  if (pagesSavedEditorRange) restorePagesEditorSelection();
  const selection = window.getSelection();
  if (!selection.rangeCount || selection.isCollapsed) {
    setStatus('Select some text first.');
    return;
  }
  const range = selection.getRangeAt(0);
  const { startContainer, startOffset, endContainer, endOffset } = range;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let block = null;
  let before = '';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!range.intersectsNode(node)) continue;
    const from = node === startContainer ? startOffset : 0;
    const to = node === endContainer ? endOffset : node.length;
    const home = node.parentElement.closest(PAGES_BLOCKS);
    if (home !== block) before = '';
    block = home;
    const piece = node.data.slice(from, to);
    // The text already passed in this paragraph decides whether a word starts a sentence.
    const changed = pagesAccessibility.changeCase(before + piece, kind).slice(before.length);
    before += piece;
    if (changed.length === piece.length) node.data = node.data.slice(0, from) + changed + node.data.slice(to);
  }
  selection.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}

function openPagesCaseMenu(button) {
  openPagesMenu(
    button,
    'Change case',
    [
      ['Sentence case.', 'sentence'],
      ['lowercase', 'lower'],
      ['UPPERCASE', 'upper'],
      ['Capitalise Each Word', 'title']
    ].map(([caption, kind]) => ({
      caption,
      pick: () => changePagesCase(kind)
    })),
    'pages-menu-case'
  );
}

/* ---------- sort and paragraph marks ---------- */
function sortPagesBlocks() {
  const blocks = selectedPagesBlocks();
  if (blocks.length < 2 || blocks.some(block => !['P', 'LI'].includes(block.tagName) || block.tagName !== blocks[0].tagName)) {
    setStatus('Select two or more paragraphs or list items to sort.');
    return;
  }
  const compare = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: 'base'
  }).compare;
  const places = blocks.map(block => {
    const place = document.createComment('');
    block.replaceWith(place);
    return place;
  });
  const sorted = [...blocks].sort((a, b) => compare(a.textContent.trim(), b.textContent.trim()));
  places.forEach((place, index) => place.replaceWith(sorted[index]));
  finishPagesFormattingChange();
  setStatus('Sorted A to Z');
}

const pagesMarksAreShown = () => editor.classList.contains('shows-marks');

function togglePagesMarks(button) {
  editor.classList.toggle('shows-marks');
  button.setAttribute('aria-pressed', String(pagesMarksAreShown()));
}
