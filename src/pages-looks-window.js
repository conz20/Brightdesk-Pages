// Borders and shading, space between letters, line numbers, hyphens, and the look of a picture. Nothing here runs on load.
/* global editor, state, activeDoc, launchAppId, pageLayout, changePagesPageSetup, makePagesElement, makePagesField, makePagesChoice, makePagesColour, pagesRow, openPagesDialog, openPagesMenu, pagesTool, selectedPagesBlocks, finishPagesFormattingChange, paginatePagesDocument, savePagesObject, applyPagesInlineFormat, rememberPagesEditorSelection, pagesDocumentRules, setStatus */
/* exported refreshPagesLooks, openPagesColourMenu, openPagesBorders, openPagesLetterSpace, addPagesLineTools, placePagesLineNumbers, hyphenatePages, openPagesPictureLook, cutOutPagesPicture, bakePagesPicture */
const pagesLooks = window.BrightdeskPagesLooks;

/* ---------- the rules for what this document uses ---------- */
let pagesLookSheet = null;
let pagesLookRules = '';
function refreshPagesLooks() {
  if (!pagesLookSheet) {
    pagesLookSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, pagesLookSheet];
  }
  const used = name => [...new Set([...editor.querySelectorAll(`[${name}]`)].map(element => element.getAttribute(name)))];
  const rules = pagesLooks.styleSheet({
    borders: used('data-pages-border'),
    shades: used('data-pages-shade'),
    pictures: used('data-pages-picture'),
    rooms: used('data-pages-room')
  });
  if (rules === pagesLookRules) return;
  pagesLookRules = rules;
  pagesLookSheet.replaceSync(rules);
}

const PAGES_SOFT_COLOURS = [
  ['Grey', 'f0f0f3'],
  ['Blue', 'e6eefb'],
  ['Teal', 'e3f3f2'],
  ['Green', 'e6f4ea'],
  ['Yellow', 'fff6d6'],
  ['Orange', 'fdebe1'],
  ['Red', 'fbe9e9'],
  ['Purple', 'f1eafa'],
  ['Dark grey', '4b4b55'],
  ['Dark blue', '2b57a7'],
  ['Dark green', '23713c'],
  ['Dark red', 'a52a2a']
];
function openPagesColourMenu(button, label, pick) {
  openPagesMenu(
    button,
    label,
    [
      ...PAGES_SOFT_COLOURS.map(([caption, colour]) => ({
        caption,
        swatch: `#${colour}`,
        pick: () => pick(colour)
      })),
      {
        caption: 'Another colour…',
        pick: () => {
          const colour = makePagesColour('Colour', '#dfe7fb');
          openPagesDialog({
            title: label,
            content: [colour.label],
            action: 'Use it',
            onAction: () => () => pick(colour.read().slice(1).toLowerCase())
          });
        }
      },
      { caption: 'No colour', pick: () => pick('') }
    ],
    'pages-menu-colours'
  );
}

/* ---------- borders and shading ---------- */
function openPagesBorders() {
  rememberPagesEditorSelection();
  const blocks = selectedPagesBlocks().filter(block => ['P', 'H1', 'H2', 'H3', 'BLOCKQUOTE'].includes(block.tagName));
  if (!blocks.length) return setStatus('Click in a paragraph first. For a table, use Table styles.');
  const now = pagesLooks.readBorder(blocks[0].getAttribute('data-pages-border')) || { sides: [], width: 1, line: 's', colour: '2b57a7' };
  const shade = blocks[0].getAttribute('data-pages-shade');
  const sample = makePagesElement('div', {
    className: 'pages-border-try editor'
  });
  const words = makePagesElement('p', {
    text: 'The paragraph will look like this.'
  });
  sample.append(words);
  const ticks = makePagesElement('div', { className: 'pages-ticks' });
  const boxes = Object.entries({
    t: 'Above',
    b: 'Below',
    l: 'Left',
    r: 'Right'
  }).map(([side, caption]) => {
    const label = makePagesElement('label', { className: 'pages-tick' });
    const box = makePagesElement('input', {
      type: 'checkbox',
      checked: now.sides.includes(side)
    });
    label.append(box, caption);
    ticks.append(label);
    return { side, box };
  });
  const presets = makePagesElement('div', { className: 'pages-dialog-steps' });
  Object.entries({
    'All round': 'tblr',
    'Above and below': 'tb',
    'Under it': 'b',
    None: ''
  }).forEach(([text, sides]) => {
    const button = makePagesElement('button', { type: 'button', text });
    button.addEventListener('click', () => {
      boxes.forEach(({ side, box }) => (box.checked = sides.includes(side)));
      show();
    });
    presets.append(button);
  });
  const line = makePagesChoice('Line', Object.entries(pagesLooks.LINES), now.line);
  const width = makePagesChoice(
    'Width',
    [1, 2, 3, 4, 5, 6].map(size => [String(size), `${size * 0.75} pt`]),
    String(now.width)
  );
  const colour = makePagesColour('Line colour', `#${now.colour}`);
  const fill = makePagesColour('Background', shade ? `#${shade}` : 'none', {
    none: 'None'
  });
  const read = () => {
    const sides = boxes.filter(({ box }) => box.checked).map(({ side }) => side);
    return {
      border: sides.length
        ? pagesLooks.writeBorder({
            sides,
            width: Number(width.select.value),
            line: line.select.value,
            colour: colour.read().slice(1).toLowerCase()
          })
        : '',
      shade: fill.read() === 'none' ? '' : fill.read().slice(1).toLowerCase()
    };
  };
  const dress = (element, { border, shade: paper }) => {
    if (border) element.setAttribute('data-pages-border', border);
    else element.removeAttribute('data-pages-border');
    if (paper) element.setAttribute('data-pages-shade', paper);
    else element.removeAttribute('data-pages-shade');
  };
  const own = new CSSStyleSheet();
  const show = () => {
    const look = read();
    dress(words, look);
    own.replaceSync(
      pagesLooks.styleSheet({
        borders: look.border ? [look.border] : [],
        shades: look.shade ? [look.shade] : []
      })
    );
  };
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
  const dialog = openPagesDialog({
    title: 'Borders and shading',
    content: [sample, presets, ticks, pagesRow(line.label, width.label, colour.label, fill.label)],
    action: 'Use it',
    onAction: () => () => {
      const look = read();
      blocks.forEach(block => dress(block, look));
      refreshPagesLooks();
      finishPagesFormattingChange();
      setStatus('Borders and shading changed');
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('close', () => (document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== own)));
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
}

/* ---------- space between letters ---------- */
function openPagesLetterSpace(button) {
  const use = points =>
    applyPagesInlineFormat('letter-spacing', `${points}pt`) === true && setStatus(points ? 'Space between letters changed' : 'Normal space between letters');
  openPagesMenu(
    button,
    'Space between letters',
    [
      ...Object.entries({
        'Very tight': -1,
        Tight: -0.5,
        Normal: 0,
        Loose: 1,
        'Very loose': 3
      }).map(([caption, points]) => ({ caption, pick: () => use(points) })),
      {
        caption: 'Exactly…',
        pick: () => {
          const space = makePagesField('Points more or less', '1.5');
          Object.assign(space.input, {
            type: 'number',
            min: '-5',
            max: '30',
            step: '0.1'
          });
          openPagesDialog({
            title: 'Space between letters',
            content: [space.label],
            action: 'Use it',
            onAction: () => {
              const points = Math.round(Number(space.input.value) * 10) / 10;
              if (!(points >= -5 && points <= 30)) return 'Choose between -5 and 30 points.';
              return () => use(points);
            }
          });
        }
      }
    ],
    'pages-menu-setup'
  );
}

/* ---------- line numbers ---------- */
const PAGES_LINE_NUMBERS = {
  '': 'None',
  page: 'New on every page',
  all: 'Through the whole document'
};
// The numbers stand in the margin, beside the text and not in it.
function placePagesLineNumbers() {
  const { lineNumbers } = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  let number = 0;
  editor.querySelectorAll('.pages-document-page').forEach(page => {
    page.shadowRoot?.querySelector('[part="lines"]')?.remove();
    if (!lineNumbers || !page.shadowRoot) return;
    if (lineNumbers === 'page') number = 0;
    const zoom = state.editorZoom / 100;
    const place = page.getBoundingClientRect();
    const holder = makePagesElement('div', {});
    holder.setAttribute('part', 'lines');
    holder.setAttribute('aria-hidden', 'true');
    holder.contentEditable = 'false';
    for (const block of page.querySelectorAll('p, h1, h2, h3, li, blockquote')) {
      if (block.closest('table, .pages-text-box, .pages-toc') || block.querySelector('p, li, h1, h2, h3')) continue;
      const left = block.getBoundingClientRect().left;
      for (const { top, height } of pagesLinesOf(block)) {
        number += 1;
        const mark = makePagesElement('span', { text: String(number) });
        mark.setAttribute('part', 'line');
        Object.assign(mark.style, {
          top: `${(top + height / 2 - place.top) / zoom}px`,
          left: `${(left - place.left) / zoom - 46}px`
        });
        holder.append(mark);
      }
    }
    page.shadowRoot.append(holder);
  });
}
// The lines of a paragraph as they are on the page.
function pagesLinesOf(block) {
  const range = document.createRange();
  range.selectNodeContents(block);
  const lines = [];
  for (const { top, bottom, height } of range.getClientRects()) {
    if (!height) continue;
    const last = lines.at(-1);
    if (last && top < last.bottom - 3) {
      last.bottom = Math.max(last.bottom, bottom);
      last.top = Math.min(last.top, top);
    } else lines.push({ top, bottom });
  }
  if (!lines.length) {
    const { top, bottom } = block.getBoundingClientRect();
    lines.push({ top, bottom });
  }
  return lines.map(({ top, bottom }) => ({ top, height: bottom - top }));
}

/* ---------- hyphens ---------- */
const PAGES_HYPHEN_FILES = {
  'en-US': 'en-us',
  en: 'en-gb',
  de: 'de-1996',
  fr: 'fr',
  es: 'es'
};
const pagesHyphenators = new Map();
function loadPagesScript(address) {
  return new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), {
      src: address,
      onload: resolve,
      onerror: () => reject(new Error('The rules for hyphens could not be read.'))
    });
    document.head.append(script);
  });
}
// The rules for one language come from this computer, the first time they are needed.
function pagesHyphenator() {
  const language = state.proofingLanguage || 'en-AU';
  const file = PAGES_HYPHEN_FILES[language] || PAGES_HYPHEN_FILES[language.slice(0, 2)];
  if (!file) return null;
  const known = pagesHyphenators.get(file);
  if (known) return known.cut || null;
  const entry = {};
  pagesHyphenators.set(file, entry);
  const name = `hyphenationPatterns${file
    .split('-')
    .map(part => part[0].toUpperCase() + part.slice(1))
    .join('')}`;
  (window.createHyphenator ? Promise.resolve() : loadPagesScript('../node_modules/hyphen/hyphen.js'))
    .then(() => loadPagesScript(`../node_modules/hyphen/patterns/${file}.js`))
    .then(() => {
      const make = window.createHyphenator(window[name], {
        hyphenChar: '|',
        minWordLength: 6
      });
      const words = new Map();
      entry.cut = word => {
        if (!words.has(word)) {
          const pieces = make(word).split('|');
          // Two letters alone on the next line read badly.
          if (pieces.length > 1 && pieces.at(-1).length < 3) pieces.push(pieces.splice(-2).join(''));
          words.set(word, pieces);
        }
        return words.get(word);
      };
      paginatePagesDocument();
    })
    .catch(error => {
      pagesHyphenators.delete(file);
      setStatus(error.message);
    });
  return null;
}
const pagesHyphened = new WeakMap();
function clearPagesHyphens(block) {
  const marks = block.querySelectorAll('.pages-hyphen');
  if (!marks.length) return;
  const { anchorNode } = window.getSelection() || {};
  const parents = new Set([...marks].map(mark => mark.parentNode));
  marks.forEach(mark => mark.remove());
  // Joining the pieces of text would lose the cursor.
  if (!block.contains(anchorNode)) parents.forEach(parent => parent.normalize());
}
// Long words at the end of a line are cut where the language allows it. Only the lines that need it get a mark, and it is never saved.
function hyphenatePages() {
  const { hyphens } = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  if (!hyphens) {
    editor.querySelectorAll('.pages-hyphen').forEach(mark => clearPagesHyphens(mark.closest('p, li, blockquote, td, th, div')));
    return;
  }
  const cut = pagesHyphenator();
  if (!cut) return;
  const caret = window.getSelection()?.anchorNode;
  for (const block of editor.querySelectorAll('p, li, blockquote')) {
    if (block.querySelector('p, li') || block.closest('.pages-toc, [data-pages-again]') || block.className.startsWith('pages-doc-title')) continue;
    // The paragraph being written is left alone until the cursor leaves it.
    if (block.contains(caret) && document.activeElement === editor) {
      clearPagesHyphens(block);
      pagesHyphened.delete(block);
      continue;
    }
    const sign = `${block.clientWidth}|${getComputedStyle(block).font}|${block.innerHTML.length}|${block.textContent}`;
    if (pagesHyphened.get(block) === sign) continue;
    clearPagesHyphens(block);
    hyphenatePagesBlock(block, cut);
    pagesHyphened.set(block, `${block.clientWidth}|${getComputedStyle(block).font}|${block.innerHTML.length}|${block.textContent}`);
  }
}
function hyphenatePagesBlock(block, cut) {
  const range = document.createRange();
  const boxOf = (node, from, to) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    return range.getClientRects()[0];
  };
  const style = getComputedStyle(block);
  const right = block.getBoundingClientRect().right - (parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth)) * (state.editorZoom / 100);
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let before = null;
  let inARow = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const words = /[^\s\u2013\u2014-]+/g;
    for (let found = words.exec(node.data); found; found = words.exec(node.data)) {
      const [word] = found;
      const start = found.index;
      const box = boxOf(node, start, start + word.length);
      if (!box) continue;
      const isNewLine = before && box.top > before.top + before.height / 2;
      const whole = /^\p{P}*(\p{L}{6,})\p{P}*$/u.exec(word);
      if (!isNewLine || !whole || inARow > 2 || range.getClientRects().length > 1) {
        if (isNewLine) inARow = 0;
        before = range.getClientRects()[range.getClientRects().length - 1];
        continue;
      }
      const lead = word.indexOf(whole[1]);
      const pieces = cut(whole[1]);
      const space = Math.max(2, box.height * 0.18);
      const room = right - before.right - space * 2.2;
      let place = 0;
      let length = lead;
      for (const piece of pieces.slice(0, -1)) {
        length += piece.length;
        if (boxOf(node, start, start + length).width <= room) place = length;
      }
      if (!place) {
        inARow = 0;
        before = boxOf(node, start, start + word.length);
        continue;
      }
      const rest = node.splitText(start + place);
      const mark = makePagesElement('span', { className: 'pages-hyphen' });
      rest.before(mark);
      const piece = boxOf(node, start, start + place);
      if (Math.abs(piece.top - before.top) > piece.height / 2) {
        // It did not fit after all, for example beside a picture.
        mark.remove();
        node.data += rest.data;
        rest.remove();
        words.lastIndex = start + word.length;
        inARow = 0;
        before = boxOf(node, start, start + word.length);
        continue;
      }
      inARow += 1;
      before = boxOf(rest, 0, word.length - place);
      walker.currentNode = rest;
      node = rest;
      words.lastIndex = word.length - place;
    }
  }
}

function addPagesLineTools(stack) {
  const now = pageLayout.normalizePageLayout(activeDoc().pageSettings || {});
  pagesTool(stack, {
    icon: 'lineNumbers',
    caption: 'Line numbers',
    hint: 'Count the lines in the margin',
    size: 'small',
    menu: true,
    pressed: Boolean(now.lineNumbers),
    action: button =>
      openPagesMenu(
        button,
        'Line numbers',
        Object.entries(PAGES_LINE_NUMBERS).map(([value, caption]) => ({
          caption,
          current: (now.lineNumbers || '') === value,
          pick: () => changePagesPageSetup('lineNumbers', value)
        })),
        'pages-menu-setup'
      )
  });
  pagesTool(stack, {
    icon: 'hyphen',
    caption: 'Hyphens',
    hint: 'Cut long words at the end of a line, so lines are filled better',
    size: 'small',
    pressed: Boolean(now.hyphens),
    action: () => {
      changePagesPageSetup('hyphens', !now.hyphens);
      setStatus(now.hyphens ? 'Words stay whole' : 'Long words are cut at the end of a line');
    }
  });
}

/* ---------- the look of a picture ---------- */
function openPagesPictureLook(picture) {
  let look = pagesLooks.readPicture(picture.getAttribute('data-pages-picture')) || { ...pagesLooks.PLAIN_PICTURE };
  const shown = makePagesElement('img', {
    className: 'pages-object-preview',
    src: picture.src,
    alt: 'The picture as it will look'
  });
  const colours = makePagesElement('div', { className: 'pages-recolours' });
  const sliders = Object.entries({
    bright: 'Brightness',
    contrast: 'Contrast',
    colour: 'Colour'
  }).map(([name, caption]) => {
    const label = makePagesElement('label', { text: caption });
    const input = makePagesElement('input', {
      type: 'range',
      min: '0',
      max: '200',
      step: '5',
      value: String(look[name])
    });
    const value = makePagesElement('output', { text: `${look[name]}%` });
    input.addEventListener('input', () => {
      look = { ...look, [name]: Number(input.value) };
      show();
    });
    label.append(value, input);
    return { name, label, input, value };
  });
  const buttons = Object.entries(pagesLooks.RECOLOURS).map(([recolour, [caption, filter]]) => {
    const button = makePagesElement('button', { type: 'button' });
    const small = makePagesElement('img', { src: picture.src, alt: '' });
    small.style.filter = filter || 'none';
    button.append(small, makePagesElement('span', { text: caption }));
    button.addEventListener('click', () => {
      look = { ...look, recolour };
      show();
    });
    colours.append(button);
    return { recolour, button };
  });
  const show = () => {
    shown.style.filter = pagesLooks.pictureFilter(look);
    sliders.forEach(({ name, input, value }) => {
      input.value = String(look[name]);
      value.textContent = `${look[name]}%`;
    });
    buttons.forEach(({ recolour, button }) => button.setAttribute('aria-pressed', String(recolour === look.recolour)));
  };
  const reset = makePagesElement('button', {
    type: 'button',
    text: 'Back to the original'
  });
  reset.addEventListener('click', () => {
    look = { ...pagesLooks.PLAIN_PICTURE };
    show();
  });
  const steps = makePagesElement('div', { className: 'pages-dialog-steps' });
  steps.append(reset);
  const dialog = openPagesDialog({
    title: 'Look of the picture',
    content: [shown, pagesRow(...sliders.map(({ label }) => label)), colours, steps],
    action: 'Use it',
    onAction: () => () => {
      const written = pagesLooks.writePicture(look);
      if (written) picture.setAttribute('data-pages-picture', written);
      else picture.removeAttribute('data-pages-picture');
      refreshPagesLooks();
      savePagesObject(picture);
      setStatus(written ? 'The picture has a new look. The original is kept' : 'The picture looks as it did at first');
    }
  });
  dialog.classList.add('is-wide');
  show();
}
// Other programs get the picture with its look painted in.
function bakePagesPicture(picture) {
  const look = pagesLooks.readPicture(picture.getAttribute('data-pages-picture'));
  if (!look || !picture.naturalWidth) return picture.src;
  const canvas = Object.assign(document.createElement('canvas'), {
    width: picture.naturalWidth,
    height: picture.naturalHeight
  });
  const pen = canvas.getContext('2d');
  pen.filter = pagesLooks.pictureFilter(look);
  pen.drawImage(picture, 0, 0);
  return canvas.toDataURL(/^data:image\/jpeg/.test(picture.src) ? 'image/jpeg' : 'image/png', 0.92);
}

/* ---------- a picture without its background ---------- */
const PAGES_CUTOUT_MOST = 360;
async function cutOutPagesPicture(picture) {
  const cutout = window.BrightdeskPictureCutout;
  const paper = (width, height) => {
    const canvas = Object.assign(document.createElement('canvas'), {
      width,
      height
    });
    return {
      canvas,
      pen: canvas.getContext('2d', { willReadFrequently: true })
    };
  };
  await picture.decode().catch(() => {});
  const scale = Math.min(1, PAGES_CUTOUT_MOST / Math.max(picture.naturalWidth, picture.naturalHeight));
  const [width, height] = [Math.max(8, Math.round(picture.naturalWidth * scale)), Math.max(8, Math.round(picture.naturalHeight * scale))];
  const small = paper(width, height);
  small.pen.drawImage(picture, 0, 0, width, height);
  const pixels = small.pen.getImageData(0, 0, width, height);
  const marks = new Uint8Array(width * height);
  let mask = null;
  let brush = cutout.KEEP;
  const shown = paper(width, height);
  shown.canvas.setAttribute('role', 'img');
  shown.canvas.setAttribute('aria-label', 'The picture without its background. Rub over it to keep or remove parts');
  const show = () => {
    const data = new ImageData(new Uint8ClampedArray(pixels.data), width, height);
    cutout.applyMask(data.data, width, height, mask, width, height);
    for (let place = 0; place < marks.length; place += 1) {
      if (!marks[place]) continue;
      const at = place * 4;
      const colour = marks[place] === cutout.KEEP ? [16, 124, 65] : [209, 52, 56];
      for (let part = 0; part < 3; part += 1) data.data[at + part] = data.data[at + part] * 0.5 + colour[part] * 0.5;
      data.data[at + 3] = Math.max(data.data[at + 3], 150);
    }
    shown.pen.putImageData(data, 0, 0);
  };
  const reach = makePagesElement('input', {
    type: 'range',
    min: '1',
    max: '100',
    value: '28'
  });
  const reachLabel = makePagesElement('label', { text: 'How much to remove' });
  reachLabel.append(reach);
  const find = () => {
    mask = cutout.findMask(pixels.data, width, height, {
      reach: Number(reach.value),
      marks
    });
    show();
  };
  reach.addEventListener('input', find);
  const rub = event => {
    const box = shown.canvas.getBoundingClientRect();
    const [cx, cy] = [((event.clientX - box.left) / box.width) * width, ((event.clientY - box.top) / box.height) * height];
    const size = Math.max(3, Math.min(width, height) * 0.025);
    for (let y = Math.max(0, Math.floor(cy - size)); y < Math.min(height, cy + size); y += 1)
      for (let x = Math.max(0, Math.floor(cx - size)); x < Math.min(width, cx + size); x += 1)
        if (Math.hypot(x - cx, y - cy) <= size) marks[y * width + x] = brush;
    show();
  };
  shown.canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    shown.canvas.setPointerCapture(event.pointerId);
    rub(event);
    const more = going => (going.getCoalescedEvents?.() || [going]).forEach(rub);
    shown.canvas.addEventListener('pointermove', more);
    shown.canvas.addEventListener(
      'pointerup',
      () => {
        shown.canvas.removeEventListener('pointermove', more);
        find();
      },
      { once: true }
    );
  });
  const steps = makePagesElement('div', { className: 'pages-dialog-steps' });
  const brushes = [
    [cutout.KEEP, 'Keep what I rub'],
    [cutout.DROP, 'Remove what I rub']
  ].map(([value, text]) => {
    const button = makePagesElement('button', { type: 'button', text });
    button.addEventListener('click', () => {
      brush = value;
      press();
    });
    steps.append(button);
    return { value, button };
  });
  const press = () => brushes.forEach(({ value, button }) => button.setAttribute('aria-pressed', String(value === brush)));
  press();
  const clean = makePagesElement('button', {
    type: 'button',
    text: 'Start again'
  });
  clean.addEventListener('click', () => {
    marks.fill(0);
    reach.value = '28';
    find();
  });
  steps.append(clean);
  find();
  const place = makePagesElement('div', { className: 'pages-cutout' });
  place.append(shown.canvas);
  openPagesDialog({
    title: 'Remove the background',
    content: [
      place,
      reachLabel,
      steps,
      makePagesElement('p', {
        text: 'It works best when the background has other colours than the rest. Rub over a part to keep it or remove it.'
      })
    ],
    action: 'Remove it',
    onAction: () => {
      // A see-through picture takes more room than a photo, so a very large one is made smaller.
      for (const share of [1, 0.75, 0.5, 0.35]) {
        const whole = paper(Math.round(picture.naturalWidth * share), Math.round(picture.naturalHeight * share));
        whole.pen.drawImage(picture, 0, 0, whole.canvas.width, whole.canvas.height);
        const data = whole.pen.getImageData(0, 0, whole.canvas.width, whole.canvas.height);
        cutout.applyMask(data.data, whole.canvas.width, whole.canvas.height, mask, width, height);
        whole.pen.putImageData(data, 0, 0);
        const source = whole.canvas.toDataURL('image/png');
        if (!pagesDocumentRules.isSafePictureSource(source)) continue;
        return () => {
          const fresh = picture.cloneNode();
          fresh.src = source;
          picture.replaceWith(fresh);
          savePagesObject(fresh);
          setStatus('The background is gone');
        };
      }
      return 'This picture is too large for a document without its background. Make it smaller or crop it first.';
    }
  }).classList.add('is-wide');
}
