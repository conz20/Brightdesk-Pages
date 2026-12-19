// Columns, section breaks, text boxes, and the bar that moves, sizes and crops a picture. Nothing here runs on load.
/* global rememberPagesEditorSelection, editor, state, activeDoc, launchAppId, pageLayout, makePagesElement, makePagesField, openPagesDialog, openPagesMenu, currentPagesTopBlock, finishPagesFormattingChange, insertPagesPageBreak, setStatus, pagesDocumentRules, paginatePagesDocument, pagesRibbonIcons */
/* exported pagesFlowItems, pagesNeedFlow, fillPagesFlow, dressPagesPage, openPagesColumnsMenu, insertPagesColumnBreak, openPagesBreaksMenu, insertPagesTextBox, arrangePagesObjects, pagesPagesAreMixed, placePagesObjectBar */
const pagesSections = window.BrightdeskPagesSections;
const PAGES_COLUMN_GAP = 36;

/* ---------- filling pages with columns and wrapped pictures ---------- */
const isPagesMark = node => node.tagName === 'HR' && (node.hasAttribute('data-pages-section') || node.hasAttribute('data-pages-column-break'));
const readPagesMark = node =>
  pagesSections.readSection({
    kind: node.dataset.pagesSection,
    columns: node.dataset.pagesColumns,
    turn: node.dataset.pagesTurn
  });

function pagesNeedFlow() {
  return Boolean(editor.querySelector('hr[data-pages-section], hr[data-pages-column-break], [data-pages-wrap="left"], [data-pages-wrap="right"]'));
}

// Every block with the marks in front of it and the section it belongs to.
function pagesFlowItems(nodes) {
  const items = [];
  let section = { kind: 'start', columns: 1, turn: '' };
  let marks = [];
  let newPage = false;
  for (const node of nodes) {
    const pageBreak = node.matches('hr[data-pages-page-break="true"]');
    if (pageBreak || isPagesMark(node)) {
      marks.push(node);
      if (pageBreak) newPage = true;
      else if (node.hasAttribute('data-pages-section')) {
        section = readPagesMark(node);
        if (section.kind === 'next') newPage = true;
      } else if (section.columns === 1) newPage = true;
      continue;
    }
    items.push({
      node,
      section,
      pageBreakBefore: newPage,
      leadingBreaks: marks,
      trailingBreaks: []
    });
    marks = [];
    newPage = false;
  }
  if (marks.length && items.length) items.at(-1).trailingBreaks.push(...marks);
  return { items, orphans: items.length ? [] : marks };
}

const pagesSettingsFor = turn => {
  const settings = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  return turn ? { ...settings, orientation: turn } : settings;
};

// Lays the real lines out of sight, so columns, pictures and fonts are measured exactly as they will look.
function fillPagesFlow(items, makeMeasurer, measureNotes) {
  const box = makeMeasurer();
  const notes = new Map();
  let shown = null;
  try {
    return pagesSections.fillPages(items, (from, to, range) => {
      const settings = pagesSettingsFor(range.turn);
      const size = pageLayout.getPageDimensions(settings);
      const margin = pageLayout.PAGE_MARGINS[settings.margin];
      // A page never holds more than a few hundred blocks, so long documents stay quick.
      const last = Math.min(range.to, from + 400);
      if (to > last) return false;
      if (shown?.from !== from) {
        const clones = items.slice(from, last).map(item => [...item.leadingBreaks, item.node].map(node => node.cloneNode(true)));
        shown = { from, clones };
        box.replaceChildren(...clones.flat());
      }
      const columns = Math.max(1, ...items.slice(from, to).map(item => item.section.columns));
      let room = size.height - margin * 2;
      for (let at = from; at < to; at += 1) {
        if (!notes.has(at)) notes.set(at, items[at].node.querySelector?.('.pages-footnote') ? measureNotes(items[at].node) : 0);
        room -= notes.get(at);
      }
      Object.assign(box.style, {
        width: `${size.width - margin * 2}px`,
        minWidth: '0',
        maxWidth: 'none',
        height: `${Math.max(80, room)}px`,
        display: 'flow-root',
        overflow: 'hidden'
      });
      setPagesColumns(box, columns);
      shown.clones.forEach((nodes, at) =>
        nodes.forEach((node, place) => {
          node.hidden = at >= to - from;
          node.style.display = node.hidden ? 'none' : '';
          if (place === nodes.length - 1) {
            node.toggleAttribute('data-pages-across', columns > 1 && items[from + at].section.columns === 1);
            // The space under the last line of a page does not need room.
            node.style.marginBottom = at === to - from - 1 ? '0' : items[from + at].node.style.marginBottom;
          }
        })
      );
      return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1;
    });
  } finally {
    box.remove();
  }
}

function setPagesColumns(page, columns) {
  page.style.columnCount = columns > 1 ? String(columns) : '';
  page.style.columnGap = columns > 1 ? `${PAGES_COLUMN_GAP}px` : '';
  page.style.columnFill = columns > 1 ? 'auto' : '';
}

// Columns, and the paper of a page that lies on its side.
function dressPagesPage(page, { columns = 1, turn = '' } = {}, items = []) {
  setPagesColumns(page, columns);
  items.forEach(item => item.node.toggleAttribute?.('data-pages-across', columns > 1 && item.section?.columns === 1));
  page.dataset.columns = String(columns);
  const settings = pagesSettingsFor(turn);
  page.style.setProperty('page', `bd-${settings.size}-${settings.orientation}`.toLowerCase());
}

const pagesPagesAreMixed = () => new Set([...editor.querySelectorAll('.pages-document-page')].map(page => page.style.width)).size > 1;

/* ---------- columns and breaks ---------- */
function makePagesSection({ kind, columns, turn }) {
  const mark = document.createElement('hr');
  mark.setAttribute('data-pages-section', kind);
  mark.setAttribute('data-pages-columns', String(columns));
  if (turn) mark.setAttribute('data-pages-turn', turn);
  return mark;
}

const pagesMarks = () => [...editor.querySelectorAll('hr[data-pages-section]')];
// The mark that starts the section the cursor is in, or null for the first one.
function currentPagesSection() {
  const block = currentPagesTopBlock();
  return pagesMarks().findLast(mark => !block || mark.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING) || null;
}

function setPagesSectionColumns(columns) {
  const mark = currentPagesSection();
  if (mark) mark.setAttribute('data-pages-columns', String(columns));
  else editor.querySelector('.pages-document-page').prepend(makePagesSection({ kind: 'start', columns, turn: '' }));
  finishPagesFormattingChange();
  setStatus(columns === 1 ? 'One column' : `${columns} columns`);
}

function openPagesColumnsMenu(button) {
  const mark = currentPagesSection();
  const now = mark ? readPagesMark(mark).columns : 1;
  openPagesMenu(
    button,
    'Columns',
    ['One', 'Two', 'Three'].map((caption, at) => ({
      caption,
      current: now === at + 1,
      pick: () => setPagesSectionColumns(at + 1)
    })),
    'pages-menu-setup'
  );
}

// Puts a mark after the paragraph the cursor is in, and gives the next part a line to write on.
function insertPagesMark(mark, said) {
  const block = currentPagesTopBlock();
  const empty = makePagesElement('p');
  empty.append(document.createElement('br'));
  let after = block;
  // With the cursor at the very start of a paragraph, that paragraph goes along to the next part.
  const range = window.getSelection().rangeCount ? window.getSelection().getRangeAt(0) : null;
  const before = range && block ? Object.assign(document.createRange(), {}) : null;
  if (before) {
    before.selectNodeContents(block);
    before.setEnd(range.startContainer, range.startOffset);
  }
  const atStart = before && block.previousElementSibling && !before.toString().trim() && block.textContent.trim();
  if (atStart) block.before(mark);
  else {
    if (after) after.after(mark);
    else editor.querySelector('.pages-document-page').append(mark);
    after = mark.nextElementSibling;
    if (!after || isPagesMark(after) || !after.textContent.trim()) mark.after(empty);
  }
  const caret = document.createRange();
  caret.setStart(mark.nextElementSibling, 0);
  caret.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(caret);
  finishPagesFormattingChange();
  setStatus(said);
}

function insertPagesSection(kind, turned) {
  const mark = currentPagesSection();
  const now = mark ? readPagesMark(mark) : { columns: 1, turn: '' };
  const lying = (now.turn || pageLayout.normalizePageLayout(activeDoc().pageSettings || {}).orientation) === 'landscape';
  const turn = turned ? (lying ? 'portrait' : 'landscape') : now.turn;
  insertPagesMark(makePagesSection({ kind, columns: turned ? 1 : now.columns, turn }), 'New section started');
}

function deletePagesSection() {
  const mark = currentPagesSection();
  if (!mark) {
    setStatus('The cursor is in the first section, which has no break before it.');
    return;
  }
  mark.remove();
  finishPagesFormattingChange();
  setStatus('Section break deleted');
}

function insertPagesColumnBreak() {
  // With the keys there is no ribbon button that remembers the place of the cursor.
  rememberPagesEditorSelection();
  const mark = document.createElement('hr');
  mark.setAttribute('data-pages-column-break', 'true');
  insertPagesMark(mark, 'Column break added');
}

function openPagesBreaksMenu(button) {
  openPagesMenu(
    button,
    'Breaks',
    [
      { caption: 'Page', pick: insertPagesPageBreak },
      {
        caption: 'Column',
        pick: insertPagesColumnBreak
      },
      {
        caption: 'Section, on the next page',
        pick: () => insertPagesSection('next')
      },
      {
        caption: 'Section, on the same page',
        pick: () => insertPagesSection('continuous')
      },
      {
        caption: 'Section, with the page turned',
        pick: () => insertPagesSection('next', true)
      },
      { caption: 'Delete this section break', pick: deletePagesSection }
    ],
    'pages-menu-setup'
  );
}

/* ---------- text boxes ---------- */
function insertPagesTextBox() {
  const block = currentPagesTopBlock();
  const box = makePagesElement('div', { className: 'pages-text-box' });
  box.setAttribute('data-pages-wrap', 'right');
  box.setAttribute('data-pages-fill', 'none');
  box.style.width = '40%';
  const words = makePagesElement('p', { text: 'Write here' });
  box.append(words);
  if (block) block.before(box);
  else editor.querySelector('.pages-document-page').prepend(box);
  const range = document.createRange();
  range.selectNodeContents(words);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  finishPagesFormattingChange();
  choosePagesObject(box);
  setStatus('Text box added');
}

/* ---------- the bar for a picture or text box ---------- */
let pagesChosenObject = null;
let pagesObjectBar = null;
let pagesObjectHandle = null;

const isPagesBox = object => object.classList.contains('pages-text-box');

function wrapPagesObject(object, wrap) {
  if (wrap) object.setAttribute('data-pages-wrap', wrap);
  else object.removeAttribute('data-pages-wrap');
  savePagesObject(object);
}

function savePagesObject(object) {
  finishPagesFormattingChange();
  paginatePagesDocument();
  choosePagesObject(object);
}

function resizePagesObject(object, width) {
  const whole = object.closest('.pages-document-page');
  const margin = pageLayout.PAGE_MARGINS[pageLayout.normalizePageLayout(activeDoc().pageSettings || {}).margin];
  const room = whole.offsetWidth - margin * 2;
  if (isPagesBox(object)) object.style.width = `${Math.max(15, Math.min(100, Math.round((width / room) * 100)))}%`;
  else {
    const shape = Number(object.getAttribute('height')) / Number(object.getAttribute('width')) || object.offsetHeight / object.offsetWidth;
    const wide = Math.max(16, Math.min(room, Math.round(width)));
    object.setAttribute('width', String(wide));
    object.setAttribute('height', String(Math.max(8, Math.round(wide * shape))));
  }
}

function makePagesObjectBar(object) {
  const bar = makePagesElement('div', {
    id: 'pages-object-bar',
    className: 'pages-object-bar'
  });
  bar.contentEditable = 'false';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', isPagesBox(object) ? 'Text box' : 'Picture');
  const now = object.getAttribute('data-pages-wrap') || '';
  const add = (icon, caption, action, pressed) => {
    const button = makePagesElement('button', {
      type: 'button',
      title: caption
    });
    button.setAttribute('aria-label', caption);
    if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
    button.append(pagesRibbonIcons.createIcon(icon, 17));
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => action(button));
    bar.append(button);
  };
  if (!isPagesBox(object)) add('wrapInline', 'In line with the text', () => wrapPagesObject(object, ''), now === '');
  add('wrapLeft', 'On the left, text beside it', () => wrapPagesObject(object, 'left'), now === 'left');
  add('wrapCentre', 'In the middle, text above and below', () => wrapPagesObject(object, 'center'), now === 'center');
  add('wrapRight', 'On the right, text beside it', () => wrapPagesObject(object, 'right'), now === 'right');
  const step = factor => () => {
    resizePagesObject(object, object.offsetWidth * factor);
    savePagesObject(object);
  };
  add('zoomOut', 'Smaller', step(0.9));
  add('zoomIn', 'Larger', step(1.1));
  if (isPagesBox(object))
    add('fill', 'Background', button =>
      openPagesMenu(
        button,
        'Background',
        Object.entries({
          none: 'White',
          grey: 'Grey',
          blue: 'Blue',
          green: 'Green',
          yellow: 'Yellow'
        }).map(([fill, caption]) => ({
          caption,
          current: object.dataset.pagesFill === fill,
          pick: () => {
            object.setAttribute('data-pages-fill', fill);
            savePagesObject(object);
          }
        })),
        'pages-menu-setup'
      )
    );
  else {
    if (object.hasAttribute('data-pages-object')) add('pen', 'Change', () => changePagesObject(object));
    else add('crop', 'Crop', () => cropPagesPicture(object));
    add('caption', 'Describe the picture', () => describePagesPicture(object));
  }
  add('close', isPagesBox(object) ? 'Delete the text box' : 'Delete the picture', () => {
    leavePagesObject();
    object.remove();
    finishPagesFormattingChange();
  });
  return bar;
}

function makePagesHandle(object) {
  const handle = makePagesElement('div', {
    id: 'pages-object-handle',
    className: 'pages-object-handle',
    title: 'Drag to change the size'
  });
  handle.addEventListener('pointerdown', event => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const from = event.clientX;
    const width = object.offsetWidth;
    const zoom = state.editorZoom / 100;
    // A picture on the right grows to the left, so its handle is on that side.
    const side = object.getAttribute('data-pages-wrap') === 'right' ? -1 : 1;
    const move = moved => {
      resizePagesObject(object, width + ((moved.clientX - from) * side) / zoom);
      placePagesObjectBar();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => savePagesObject(object), {
      once: true
    });
  });
  return handle;
}

function leavePagesObject() {
  pagesChosenObject = null;
  pagesObjectBar?.remove();
  pagesObjectHandle?.remove();
  pagesObjectBar = pagesObjectHandle = null;
}

function placePagesObjectBar() {
  const bar = pagesObjectBar;
  if (!bar) return;
  if (!pagesChosenObject?.isConnected || state.view !== 'workspace') return leavePagesObject();
  const place = pagesChosenObject.getBoundingClientRect();
  const column = editor.closest('.pages-editor-column').getBoundingClientRect();
  bar.hidden = place.bottom < column.top || place.top > column.bottom;
  pagesObjectHandle.hidden = bar.hidden || place.bottom > column.bottom;
  bar.style.left = `${Math.max(column.left + 6, Math.min(place.left, column.right - bar.offsetWidth - 20))}px`;
  bar.style.top = `${Math.max(column.top + 6, place.top - bar.offsetHeight - 8)}px`;
  const right = pagesChosenObject.getAttribute('data-pages-wrap') === 'right';
  pagesObjectHandle.style.cssText = `left:${(right ? place.left : place.right) - 6}px;top:${place.bottom - 6}px;cursor:${right ? 'nesw' : 'nwse'}-resize`;
}

function choosePagesObject(object) {
  leavePagesObject();
  if (!object?.isConnected) return;
  pagesChosenObject = object;
  pagesObjectBar = makePagesObjectBar(object);
  pagesObjectHandle = makePagesHandle(object);
  document.body.append(pagesObjectBar, pagesObjectHandle);
  placePagesObjectBar();
}

function describePagesPicture(picture) {
  const words = makePagesField('What the picture shows, for people who cannot see it', picture.alt);
  words.input.maxLength = 200;
  openPagesDialog({
    title: 'Describe the picture',
    content: [words.label],
    action: 'Save',
    onAction: () => () => {
      picture.alt = words.input.value.trim();
      savePagesObject(picture);
    }
  });
}

/* ---------- cropping ---------- */
function cropPagesPicture(picture) {
  const whole = makePagesElement('div', { className: 'pages-crop' });
  const shown = makePagesElement('img', { src: picture.src, alt: '' });
  const frame = makePagesElement('div', { className: 'pages-crop-frame' });
  whole.append(shown, frame);
  const cut = { left: 0, top: 0, right: 0, bottom: 0 };
  const fields = {};
  const draw = () => {
    Object.assign(frame.style, {
      left: `${cut.left}%`,
      top: `${cut.top}%`,
      right: `${cut.right}%`,
      bottom: `${cut.bottom}%`
    });
    Object.entries(fields).forEach(([side, input]) => document.activeElement !== input && (input.value = String(Math.round(cut[side]))));
  };
  const across = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };
  const setCut = (side, value) => {
    cut[side] = Math.max(0, Math.min(95 - cut[across[side]], Number(value) || 0));
    draw();
  };
  const row = makePagesElement('div', { className: 'pages-crop-sides' });
  Object.entries({
    left: 'Left',
    top: 'Top',
    right: 'Right',
    bottom: 'Bottom'
  }).forEach(([side, caption]) => {
    const field = makePagesField(`${caption} %`, '0');
    Object.assign(field.input, { type: 'number', min: '0', max: '95' });
    field.input.addEventListener('input', () => setCut(side, field.input.value));
    fields[side] = field.input;
    row.append(field.label);
    const edge = makePagesElement('span', {
      className: `pages-crop-edge is-${side}`
    });
    edge.addEventListener('pointerdown', event => {
      event.preventDefault();
      edge.setPointerCapture(event.pointerId);
      edge.onpointermove = moved => {
        const place = whole.getBoundingClientRect();
        const x = ((moved.clientX - place.left) / place.width) * 100;
        const y = ((moved.clientY - place.top) / place.height) * 100;
        setCut(side, { left: x, top: y, right: 100 - x, bottom: 100 - y }[side]);
      };
      edge.onpointerup = () => (edge.onpointermove = null);
    });
    frame.append(edge);
  });
  openPagesDialog({
    title: 'Crop the picture',
    content: [
      makePagesElement('p', {
        text: 'Drag the edges to the part you want to keep.'
      }),
      whole,
      row
    ],
    action: 'Crop',
    onAction: () => {
      if (!Object.values(cut).some(Boolean)) return 'Drag an edge first.';
      const kind = /^data:image\/(png|webp|gif)/.test(picture.src) ? 'image/png' : 'image/jpeg';
      const width = Math.max(1, Math.round((shown.naturalWidth * (100 - cut.left - cut.right)) / 100));
      const height = Math.max(1, Math.round((shown.naturalHeight * (100 - cut.top - cut.bottom)) / 100));
      const canvas = Object.assign(document.createElement('canvas'), {
        width,
        height
      });
      canvas
        .getContext('2d')
        .drawImage(shown, (shown.naturalWidth * cut.left) / 100, (shown.naturalHeight * cut.top) / 100, width, height, 0, 0, width, height);
      const source = canvas.toDataURL(kind, 0.9);
      if (!pagesDocumentRules.isSafePictureSource(source)) return 'That part of the picture is too large for a document.';
      return () => {
        const scale = picture.offsetWidth / shown.naturalWidth;
        const fresh = picture.cloneNode();
        fresh.src = source;
        fresh.setAttribute('width', String(Math.max(16, Math.round(width * scale))));
        fresh.setAttribute('height', String(Math.max(8, Math.round(height * scale))));
        picture.replaceWith(fresh);
        savePagesObject(fresh);
        setStatus('Picture cropped');
      };
    }
  });
  draw();
}

function arrangePagesObjects() {
  if (launchAppId !== 'pages') return;
  editor.addEventListener('click', event => {
    const object = event.target.closest?.('img.pages-picture, .pages-text-box');
    if (object) choosePagesObject(object);
    else leavePagesObject();
  });
  editor.addEventListener('dblclick', event => {
    const picture = event.target.closest?.('img[data-pages-object]');
    if (picture) changePagesObject(picture);
  });
  editor.addEventListener('keydown', event => {
    if (!pagesChosenObject) return;
    if (event.key === 'Escape') leavePagesObject();
    else if ((event.key === 'Delete' || event.key === 'Backspace') && !isPagesBox(pagesChosenObject) && window.getSelection().isCollapsed) {
      event.preventDefault();
      const picture = pagesChosenObject;
      leavePagesObject();
      picture.remove();
      finishPagesFormattingChange();
    } else if (!isPagesBox(pagesChosenObject)) leavePagesObject();
  });
  editor.closest('.pages-editor-column').addEventListener('scroll', placePagesObjectBar, { passive: true });
  window.addEventListener('resize', placePagesObjectBar);
  document.addEventListener('pointerdown', event => {
    if (pagesChosenObject && !event.target.closest?.('#editor, #pages-object-bar, #pages-object-handle, .pages-menu, dialog')) leavePagesObject();
  });
}
