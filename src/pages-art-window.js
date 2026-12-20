// WordArt, the icon library, diagrams, effects on letters and the split window, in the Pages window. Nothing here runs on load.
/* global editor, state, launchAppId, setStatus, renderToolbar, openPagesMenu, openPagesDialog, makePagesElement, makePagesField, makePagesChoice, makePagesColour, pagesRow, pagesObjects, pagesSvgSource, putPagesObject, putPagesCaretBack, rememberPagesEditorSelection, finishPagesFormattingChange, pagesTextIn, splitPagesText */
/* exported openPagesWordArt, openPagesIcon, openPagesDiagram, openPagesEffects, togglePagesSplit, pagesIsSplit, drawPagesWordArt */
const pagesArt = window.BrightdeskPagesArt;

/* ---------- WordArt ---------- */
// The letters are measured first, because the line they stand on has to be as long as they are.
function drawPagesWordArt(object) {
  const pen = document.createElement('canvas').getContext('2d');
  const { italic } = pagesArt.STYLES[object.style][1];
  pen.font = `${italic ? 'italic ' : ''}800 ${object.size * (4 / 3)}px Inter, 'Segoe UI', Helvetica, Arial, sans-serif`;
  return pagesArt.drawWords(object, pen.measureText(object.words).width * 1.06);
}
function openPagesWordArt(start, old) {
  if (!old) rememberPagesEditorSelection();
  const chosen = old ? '' : String(window.getSelection()).trim().slice(0, 120);
  const object = pagesObjects.normalize({
    kind: 'wordart',
    words: chosen || 'Your words',
    ...start
  });
  const words = makePagesField('Words', object.words);
  words.input.maxLength = 120;
  const bend = makePagesChoice('Shape of the line', pagesArt.BENDS, object.bend);
  const size = makePagesField('Size', String(object.size));
  Object.assign(size.input, { type: 'number', min: '12', max: '120' });
  const shown = makePagesElement('img', {
    className: 'pages-object-preview',
    alt: 'The WordArt as it will look'
  });
  const styles = makePagesElement('div', { className: 'pages-art-styles' });
  let { style } = object;
  const read = () =>
    pagesObjects.normalize({
      kind: 'wordart',
      words: words.input.value,
      style,
      bend: bend.select.value,
      size: Number(size.input.value)
    });
  const show = () => {
    const made = read();
    if (made) shown.src = pagesSvgSource(drawPagesWordArt(made).svg);
    [...styles.children].forEach((button, at) => button.setAttribute('aria-pressed', String(at === style)));
  };
  pagesArt.STYLES.forEach(([caption], at) => {
    const button = makePagesElement('button', {
      type: 'button',
      title: caption
    });
    button.setAttribute('aria-label', caption);
    button.append(
      makePagesElement('img', {
        alt: '',
        src: pagesSvgSource(drawPagesWordArt({ words: 'Aa', style: at, bend: 'none', size: 30 }).svg)
      })
    );
    button.addEventListener('click', () => {
      style = at;
      show();
    });
    styles.append(button);
  });
  const dialog = openPagesDialog({
    title: old ? 'Change the WordArt' : 'WordArt',
    content: [shown, styles, pagesRow(words.label, bend.label, size.label)],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      const made = read();
      if (!made) return 'Write some words.';
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
  words.input.select();
}

/* ---------- icons ---------- */
// The library is large, so it is read only when it is needed. It is part of Pages and works offline.
let pagesIconLibrary = null;
function readPagesIcons() {
  pagesIconLibrary ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'vendor/tabler-icons/icons.js';
    script.addEventListener('load', () => resolve(window.BrightdeskIconLibrary));
    script.addEventListener('error', () => {
      pagesIconLibrary = null;
      reject(new Error('The icons are missing from this copy of Pages.'));
    });
    document.head.append(script);
  });
  return pagesIconLibrary;
}
const PAGES_MOST_ICONS = 240;
async function openPagesIcon(start, old) {
  if (!old) rememberPagesEditorSelection();
  let groups;
  try {
    groups = await readPagesIcons();
  } catch (error) {
    return setStatus(error.message);
  }
  const all = Object.entries(groups).flatMap(([kind, icons]) =>
    icons.map(([name, tags, way, filled]) => ({
      kind,
      name,
      tags: tags.toLowerCase(),
      way,
      filled
    }))
  );
  let chosen = start || null;
  const search = makePagesField('Search, such as house, heart or car');
  search.input.type = 'search';
  const kind = makePagesChoice('Kind', [['', 'All kinds'], ...Object.keys(groups).map(name => [name, name])], '');
  const ink = makePagesColour('Colour', start?.colour || '#4642b8');
  const size = makePagesField('Size (cm)', ((start?.size || 96) / 37.8).toFixed(1));
  Object.assign(size.input, {
    type: 'number',
    min: '0.5',
    max: '15',
    step: '0.1'
  });
  const solid = makePagesElement('input', {
    type: 'checkbox',
    checked: start?.solid === true
  });
  const filled = makePagesElement('label', { className: 'pages-tick' });
  filled.append(solid, 'Filled icons');
  const list = makePagesElement('div', { className: 'pages-icons' });
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', 'Icons');
  const count = makePagesElement('p', { className: 'pages-dialog-note' });
  count.setAttribute('aria-live', 'polite');
  const show = () => {
    const words = search.input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = icon => words.every(word => icon.name.includes(word) || icon.tags.includes(word));
    const found = all.filter(icon => (!kind.select.value || icon.kind === kind.select.value) && (!solid.checked || icon.filled) && fits(icon));
    if (words.length) found.sort((one, two) => Number(two.name.startsWith(words[0])) - Number(one.name.startsWith(words[0])));
    const number = `${found.length} ${found.length === 1 ? 'icon' : 'icons'}`;
    count.textContent = found.length > PAGES_MOST_ICONS ? `${number}. The first ${PAGES_MOST_ICONS} are shown, so search for more.` : number;
    list.replaceChildren(
      ...found.slice(0, PAGES_MOST_ICONS).map(icon => {
        const caption = icon.name.replaceAll('-', ' ');
        const button = makePagesElement('button', {
          type: 'button',
          title: caption
        });
        const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        picture.setAttribute('viewBox', '-4 -4 108 108');
        picture.setAttribute('aria-hidden', 'true');
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', solid.checked ? icon.filled : icon.way);
        if (solid.checked) line.setAttribute('class', 'is-filled');
        picture.append(line);
        button.append(picture);
        button.setAttribute('aria-label', caption);
        button.setAttribute('aria-pressed', String(chosen?.name === icon.name));
        button.addEventListener('click', () => {
          chosen = {
            name: icon.name,
            way: solid.checked ? icon.filled : icon.way,
            solid: solid.checked
          };
          [...list.children].forEach(one => one.setAttribute('aria-pressed', String(one === button)));
        });
        return button;
      })
    );
  };
  const dialog = openPagesDialog({
    title: old ? 'Change the icon' : 'Icons',
    content: [pagesRow(search.label, kind.label), list, count, filled, pagesRow(ink.label, size.label)],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      if (!chosen) return 'Choose an icon first.';
      const made = {
        ...chosen,
        kind: 'icon',
        colour: ink.read(),
        size: Math.round(Number(size.input.value) * 37.8)
      };
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  [search.input, kind.select, solid].forEach(field => field.addEventListener('input', show));
  show();
  search.input.focus();
}

/* ---------- diagrams ---------- */
// The Tab key puts lines further in, and Shift and Tab bring them back.
function movePagesLines(event) {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  const box = event.target;
  const { value, selectionStart, selectionEnd } = box;
  const from = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const next = value
    .slice(from, selectionEnd)
    .split('\n')
    .map(line => (event.shiftKey ? line.replace(/^\t/, '') : `\t${line}`))
    .join('\n');
  box.setRangeText(next, from, selectionEnd, 'preserve');
  if (selectionStart === selectionEnd) box.selectionStart = box.selectionEnd = Math.max(from, selectionStart + next.length - (selectionEnd - from));
  box.dispatchEvent(new Event('input', { bubbles: true }));
}
function openPagesDiagram(start, old) {
  if (!old) rememberPagesEditorSelection();
  const object = pagesObjects.normalize({
    kind: 'diagram',
    type: 'process',
    words: pagesArt.startOf('process'),
    ...start
  });
  let { type } = object;
  const label = makePagesElement('label', {
    text: 'Words, one line for each box'
  });
  const words = makePagesElement('textarea', { rows: 5, value: object.words });
  words.addEventListener('keydown', movePagesLines);
  label.append(words);
  const ink = makePagesColour('Colour', object.colour);
  const many = makePagesElement('input', {
    type: 'checkbox',
    checked: object.many
  });
  const colours = makePagesElement('label', { className: 'pages-tick' });
  colours.append(many, 'Many colours');
  const side = (caption, value) => {
    const field = makePagesField(caption, (value / 37.8).toFixed(1));
    Object.assign(field.input, {
      type: 'number',
      min: '3',
      max: '26',
      step: '0.1'
    });
    return field;
  };
  const [wide, high] = [side('Width (cm)', object.width), side('Height (cm)', object.height)];
  const shown = makePagesElement('img', {
    className: 'pages-object-preview',
    alt: 'The diagram as it will look'
  });
  const kinds = makePagesElement('div', { className: 'pages-diagram-kinds' });
  const read = () =>
    pagesObjects.normalize({
      kind: 'diagram',
      type,
      words: words.value,
      colour: ink.read(),
      many: many.checked,
      width: Number(wide.input.value) * 37.8,
      height: Number(high.input.value) * 37.8
    });
  const show = () => {
    const made = read();
    if (made) shown.src = pagesSvgSource(pagesArt.drawDiagram(made).svg);
    [...kinds.children].forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === type)));
  };
  pagesArt.DIAGRAMS.forEach(([id, caption]) => {
    const button = makePagesElement('button', { type: 'button' });
    button.dataset.type = id;
    const small = pagesArt.drawDiagram(
      {
        type: id,
        words: pagesArt.startOf(id),
        colour: '#4642b8',
        many: false,
        width: 300,
        height: 170
      },
      { bare: true }
    );
    button.append(makePagesElement('img', { alt: '', src: pagesSvgSource(small.svg) }), caption);
    button.addEventListener('click', () => {
      // Example words change with the layout, and words of your own stay.
      if (words.value.trimEnd() === pagesArt.startOf(type).trimEnd()) words.value = pagesArt.startOf(id);
      type = id;
      show();
    });
    kinds.append(button);
  });
  const dialog = openPagesDialog({
    title: old ? 'Change the diagram' : 'Diagram',
    content: [
      shown,
      kinds,
      label,
      makePagesElement('p', {
        className: 'pages-dialog-note',
        text: 'Press Tab to put a line under the one above, and Shift+Tab to bring it back.'
      }),
      pagesRow(ink.label, wide.label, high.label),
      colours
    ],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      const made = read();
      if (!made) return 'Write between 1 and 60 lines.';
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
}

/* ---------- effects on letters ---------- */
function wrapPagesEffect(node, effect) {
  const mark = makePagesElement('span', {});
  mark.setAttribute('data-pages-effect', effect);
  node.replaceWith(mark);
  mark.append(node);
}
function setPagesEffect(effect) {
  putPagesCaretBack();
  const range = window.getSelection().getRangeAt(0);
  const parts = range.collapsed ? [] : pagesTextIn(range).map(splitPagesText);
  if (!parts.length) return setStatus('Select some text first.');
  for (const node of parts) {
    const old = node.parentElement.closest('[data-pages-effect]');
    // Only the chosen letters change, so a longer stretch with an effect is taken apart first.
    if (old) {
      const walker = document.createTreeWalker(old, NodeFilter.SHOW_TEXT);
      const others = [];
      while (walker.nextNode()) if (!parts.includes(walker.currentNode)) others.push(walker.currentNode);
      old.replaceWith(...old.childNodes);
      others.filter(text => text.data).forEach(text => wrapPagesEffect(text, old.dataset.pagesEffect));
    }
    if (effect) wrapPagesEffect(node, effect);
  }
  window.getSelection().setBaseAndExtent(parts[0], 0, parts.at(-1), parts.at(-1).length);
  rememberPagesEditorSelection();
  finishPagesFormattingChange();
}
function openPagesEffects(button) {
  const now = window.getSelection().anchorNode?.parentElement?.closest('[data-pages-effect]')?.dataset.pagesEffect || '';
  openPagesMenu(
    button,
    'Text effects',
    [
      { caption: 'No effect', current: !now, pick: () => setPagesEffect('') },
      ...Object.entries(pagesArt.EFFECTS).map(([id, { caption }]) => ({
        caption,
        current: id === now,
        pick: () => setPagesEffect(id)
      }))
    ],
    'pages-menu-fields'
  );
}

/* ---------- the window split in two ---------- */
// The lower half is a second look at the same document with its own place. A click in it takes the cursor there.
let pagesSplitPane = null;
let pagesSplitTimer = 0;
let pagesSplitWatch = null;
const pagesIsSplit = () => Boolean(pagesSplitPane);
function drawPagesSplit() {
  if (!pagesSplitPane) return;
  const look = pagesSplitPane.querySelector('.editor');
  const copies = [...editor.childNodes].map(page => {
    const copy = page.cloneNode(true);
    copy.querySelectorAll?.('[id], [contenteditable]').forEach(part => ['id', 'contenteditable'].forEach(name => part.removeAttribute(name)));
    return copy;
  });
  const { scrollTop, scrollLeft } = pagesSplitPane;
  look.replaceChildren(...copies);
  look.style.cssText = editor.style.cssText;
  look.className = editor.className;
  Object.assign(look.dataset, editor.dataset);
  // Print, web, outline or draft: both halves show the same kind of view.
  pagesSplitPane.dataset.view = editor.closest('.pages-editor-column').dataset.view || 'print';
  Object.assign(pagesSplitPane, { scrollTop, scrollLeft });
}
function refreshPagesSplit() {
  if (!pagesSplitPane) return;
  clearTimeout(pagesSplitTimer);
  pagesSplitTimer = setTimeout(drawPagesSplit, 250);
}
// The same place in the real pages: the way down to this piece of text, step by step.
function goToPagesPlace(event) {
  const look = pagesSplitPane.querySelector('.editor');
  const point = document.caretPositionFromPoint(event.clientX, event.clientY);
  if (!point || !look.contains(point.offsetNode) || point.offsetNode === look) return;
  const steps = [];
  for (let at = point.offsetNode; at !== look; at = at.parentNode) steps.unshift([...at.parentNode.childNodes].indexOf(at));
  const node = steps.reduce((parent, step) => parent?.childNodes[step], editor);
  if (!node) return;
  editor.focus({ preventScroll: true });
  window.getSelection().collapse(node, Math.min(point.offset, node.nodeType === Node.TEXT_NODE ? node.length : node.childNodes.length));
  rememberPagesEditorSelection();
  (node.nodeType === Node.TEXT_NODE ? node.parentElement : node).scrollIntoView({ block: 'center' });
}
function togglePagesSplit() {
  if (launchAppId !== 'pages') return;
  const column = editor.closest('.pages-editor-column');
  const scroll = column.scrollTop;
  if (pagesSplitPane) {
    pagesSplitPane.parentElement.replaceWith(column);
    pagesSplitPane = null;
    pagesSplitWatch.disconnect();
    column.scrollTop = scroll;
    renderToolbar();
    return setStatus('The window is whole again');
  }
  const both = makePagesElement('div', { className: 'pages-split' });
  const bar = makePagesElement('div', {
    className: 'pages-split-bar',
    tabIndex: 0,
    title: 'Drag to change the two halves. Double-click to close the lower one'
  });
  bar.setAttribute('role', 'separator');
  bar.setAttribute('aria-orientation', 'horizontal');
  bar.setAttribute('aria-label', 'Size of the two halves');
  pagesSplitPane = makePagesElement('div', {
    className: 'pages-editor-column pages-split-view',
    tabIndex: 0
  });
  pagesSplitPane.setAttribute('role', 'region');
  pagesSplitPane.setAttribute('aria-label', 'The same document, second view');
  pagesSplitPane.append(makePagesElement('div', { className: 'editor' }));
  column.replaceWith(both);
  both.append(column, bar, pagesSplitPane);
  const share = part => {
    const size = Math.min(80, Math.max(20, part));
    both.style.gridTemplateRows = `${size}fr 9px ${100 - size}fr`;
    bar.setAttribute('aria-valuenow', String(Math.round(size)));
  };
  share(50);
  bar.addEventListener('pointerdown', event => bar.setPointerCapture(event.pointerId));
  bar.addEventListener('pointermove', event => {
    if (!bar.hasPointerCapture(event.pointerId)) return;
    const place = both.getBoundingClientRect();
    share(((event.clientY - place.top) / place.height) * 100);
  });
  bar.addEventListener('keydown', event => {
    const now = Number(bar.getAttribute('aria-valuenow'));
    if (event.key === 'ArrowUp') share(now - 5);
    else if (event.key === 'ArrowDown') share(now + 5);
    else if (event.key === 'Escape') togglePagesSplit();
  });
  bar.addEventListener('dblclick', togglePagesSplit);
  pagesSplitPane.addEventListener('click', event => {
    event.preventDefault();
    if (state.app === 'pages') goToPagesPlace(event);
  });
  column.scrollTop = scroll;
  // Every change on the page shows in the lower half a moment later.
  pagesSplitWatch = new MutationObserver(refreshPagesSplit);
  pagesSplitWatch.observe(column, { attributes: true, attributeFilter: ['data-view'] });
  pagesSplitWatch.observe(editor, { attributes: true, characterData: true, childList: true, subtree: true });
  drawPagesSplit();
  pagesSplitPane.scrollTop = scroll;
  renderToolbar();
  setStatus('Scroll each half on its own. Click in the lower half to write at that place');
}
