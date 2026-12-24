// The windows that make and change shapes, charts, equations and drawings. Nothing here runs on load.
/* global makePagesElement, makePagesField, openPagesDialog, insertPagesHtml, savePagesObject, setStatus, pagesDocumentRules, pagesRibbonIcons */
/* exported changePagesObject, openPagesShapes, openPagesChart, openPagesEquation, openPagesDrawing */
const pagesObjects = window.BrightdeskPagesObjects;
const pagesShapes = window.BrightdeskShapeLibrary;
// Pictures are kept three times as fine as the screen, so they print sharply.
const PAGES_OBJECT_DETAIL = 3;
const PAGES_WIDEST = 600;

const pagesSvgSource = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const pagesHtmlText = words => words.replace(/[&<>]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[sign]);

/* ---------- from an object to a picture ---------- */
function drawPagesShape(object) {
  const { width, height, words } = object;
  const inside = pagesShapes.inside(object.shape, object);
  const dark = /^#/.test(object.fill) && [1, 3, 5].reduce((sum, at, n) => sum + parseInt(object.fill.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][n], 0) < 130;
  const text = words
    ? `<foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;height:100%;padding:10%;font:16px/1.3 Inter,'Segoe UI',Helvetica,Arial,sans-serif;color:${dark ? '#ffffff' : '#1f1f24'};text-align:center;white-space:pre-wrap;overflow-wrap:anywhere">${pagesHtmlText(words)}</div></foreignObject>`
    : '';
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}${text}</svg>`,
    width,
    height
  };
}

const readPagesNumber = cell => {
  const plain = cell.replace(/[\s,$€£%]/g, '');
  return plain !== '' && Number.isFinite(Number(plain)) ? Number(plain) : cell;
};
function drawPagesChart(object, width = 560, height = 320) {
  const charts = window.BrightdeskSheetCharts;
  const wide = Math.max(1, ...object.rows.map(row => row.length));
  const range = {
    top: 0,
    left: 0,
    bottom: Math.max(0, object.rows.length - 1),
    right: wide - 1
  };
  const data = charts.readData(range, (row, column) => readPagesNumber(object.rows[row]?.[column] ?? ''));
  return { svg: charts.draw(object, data, { width, height }), width, height };
}

function drawPagesEquation(object) {
  const math = pagesObjects.toMathml(object.words);
  const holder = makePagesElement('div', { className: 'pages-math-measurer' });
  holder.innerHTML = math;
  document.body.append(holder);
  const size = holder.getBoundingClientRect();
  holder.remove();
  const [width, height] = [Math.ceil(size.width) + 8, Math.ceil(size.height) + 8];
  const inside = `<foreignObject width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="padding:4px;width:max-content;font-size:20px;color:#111114">${math}</div></foreignObject>`;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
    width,
    height
  };
}

const PAGES_DRAW = {
  shape: drawPagesShape,
  chart: object => drawPagesChart(object),
  equation: drawPagesEquation,
  signature: object => pagesObjects.drawSignature(object),
  wordart: object => drawPagesWordArt(object),
  icon: object => pagesArt.drawIcon(object),
  diagram: object => pagesArt.drawDiagram(object),
  drawing: object => ({
    svg: pagesObjects.drawStrokes(object),
    width: object.width,
    height: object.height
  })
};

async function makePagesObjectPicture(object) {
  const { svg, width, height } = PAGES_DRAW[object.kind](object);
  const drawn = new Image();
  drawn.src = pagesSvgSource(svg);
  await drawn.decode();
  for (const detail of [PAGES_OBJECT_DETAIL, 2, 1]) {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.round(width * detail),
      height: Math.round(height * detail)
    });
    canvas.getContext('2d').drawImage(drawn, 0, 0, canvas.width, canvas.height);
    const source = canvas.toDataURL('image/png');
    if (pagesDocumentRules.isSafePictureSource(source)) return { source, width: Math.round(width), height: Math.round(height) };
  }
  throw new Error('This is too large for a document. Make it smaller.');
}

// Adds a new object at the cursor, or puts the changed one in the place of the old picture.
async function putPagesObject(made, old) {
  const object = pagesObjects.normalize(made);
  try {
    const written = JSON.stringify(object);
    if (!pagesObjects.read(written)) throw new Error('This is too large for a document. Make it simpler.');
    const { source, width, height } = await makePagesObjectPicture(object);
    const picture = makePagesElement('img', {
      className: 'pages-picture',
      src: source,
      alt: pagesObjects.describe(object)
    });
    // A picture that was made wider or smaller on the page keeps that size.
    const scale =
      old && object.kind !== 'shape' ? old.offsetWidth / (Number(old.dataset.pagesWide) || old.naturalWidth / PAGES_OBJECT_DETAIL || old.offsetWidth) : 1;
    const wide = Math.max(8, Math.min(PAGES_WIDEST, Math.round(width * (scale || 1))));
    picture.setAttribute('width', String(wide));
    picture.setAttribute('height', String(Math.max(4, Math.round((wide * height) / width))));
    picture.setAttribute('data-pages-object', written);
    const wrap = old?.getAttribute('data-pages-wrap');
    if (wrap) picture.setAttribute('data-pages-wrap', wrap);
    if (old?.isConnected) {
      old.replaceWith(picture);
      savePagesObject(picture);
    } else insertPagesHtml(picture.outerHTML);
    setStatus(
      {
        shape: 'Shape added',
        chart: 'Chart added',
        equation: 'Equation added',
        wordart: 'WordArt added',
        icon: 'Icon added. Click it twice to change it',
        diagram: 'Diagram added. Click it twice to change it',
        signature: 'Signature line added. Click it twice to sign',
        drawing: 'Drawing added'
      }[object.kind]
    );
  } catch (error) {
    setStatus(error.message);
    console.warn(error);
  }
}

function changePagesObject(picture) {
  const object = pagesObjects.read(picture.getAttribute('data-pages-object'));
  if (object)
    ({
      shape: openPagesShape,
      chart: openPagesChart,
      equation: openPagesEquation,
      signature: openPagesSignature,
      wordart: openPagesWordArt,
      icon: openPagesIcon,
      diagram: openPagesDiagram,
      drawing: openPagesDrawing
    })[object.kind](object, picture);
}

/* ---------- pieces the windows share ---------- */
function makePagesColour(caption, value, { none } = {}) {
  const label = makePagesElement('label', {
    className: 'pages-colour-field',
    text: caption
  });
  const input = makePagesElement('input', {
    type: 'color',
    value: value === 'none' ? '#ffffff' : value
  });
  label.append(input);
  if (!none) return { label, read: () => input.value, input };
  const box = makePagesElement('input', {
    type: 'checkbox',
    checked: value === 'none'
  });
  const off = makePagesElement('span', { className: 'pages-colour-none' });
  off.append(box, none);
  label.append(off);
  input.addEventListener('input', () => (box.checked = false));
  return { label, read: () => (box.checked ? 'none' : input.value), input };
}
function makePagesChoice(caption, choices, value) {
  const label = makePagesElement('label', { text: caption });
  const select = makePagesElement('select', {});
  select.append(...choices.map(([id, text]) => makePagesElement('option', { value: id, text })));
  select.value = value;
  label.append(select);
  return { label, select };
}
const pagesRow = (...parts) => {
  const row = makePagesElement('div', { className: 'pages-field-row' });
  row.append(...parts);
  return row;
};

/* ---------- shapes ---------- */
// All shapes in their groups, with a box to look for one by name.
function openPagesShapes() {
  const find = makePagesField('Find a shape');
  const groups = makePagesElement('div', { className: 'pages-shape-groups' });
  const none = makePagesElement('p', {
    text: 'No shape has that name.',
    hidden: true
  });
  let dialog = null;
  for (const group of pagesShapes.GROUPS) {
    const part = makePagesElement('section', {});
    const grid = makePagesElement('div', { className: 'pages-shape-grid' });
    for (const name of pagesShapes.names(group)) {
      const button = makePagesElement('button', {
        type: 'button',
        title: name
      });
      button.setAttribute('aria-label', name);
      button.dataset.shape = name;
      button.append(
        makePagesElement('img', {
          alt: '',
          src: pagesSvgSource(
            pagesShapes.draw(name, {
              width: 30,
              height: 24,
              fill: '#dfe7fb',
              line: '#4a64b8',
              weight: 1.4
            })
          )
        })
      );
      button.addEventListener('click', () => {
        dialog.close();
        openPagesShape({ kind: 'shape', shape: name });
      });
      grid.append(button);
    }
    part.append(makePagesElement('h3', { text: group }), grid);
    groups.append(part);
  }
  find.input.addEventListener('input', () => {
    const wanted = find.input.value.trim().toLocaleLowerCase();
    // The title is the name in the chosen language. The English name is found too.
    groups.querySelectorAll('button').forEach(button => (button.hidden = ![button.title, button.dataset.shape].some(name => name.toLocaleLowerCase().includes(wanted))));
    groups.querySelectorAll('section').forEach(part => (part.hidden = !part.querySelector('button:not([hidden])')));
    none.hidden = Boolean(groups.querySelector('section:not([hidden])'));
  });
  dialog = openPagesDialog({
    title: 'Shapes',
    content: [find.label, none, groups]
  });
  dialog.classList.add('is-wide');
  find.input.focus();
}

function openPagesShape(start, old) {
  const object = pagesObjects.normalize(start);
  const isLine = pagesShapes.get(object.shape).open;
  const fill = makePagesColour('Inside', isLine ? 'none' : object.fill, {
    none: 'None'
  });
  const line = makePagesColour('Line', object.line === 'none' ? '#2f5fd0' : object.line);
  const weight = makePagesChoice(
    'Line width',
    [0, 1, 2, 3, 4, 6, 8].map(size => [String(size), size ? `${size}` : 'No line']),
    String(object.weight)
  );
  const size = side => {
    const field = makePagesField(side === 'width' ? 'Width (cm)' : 'Height (cm)', (object[side] / 37.8).toFixed(1));
    Object.assign(field.input, {
      type: 'number',
      min: '0.5',
      max: '28',
      step: '0.1'
    });
    return field;
  };
  const [wide, high] = [size('width'), size('height')];
  const words = makePagesField('Words inside', object.words);
  words.input.maxLength = 400;
  const shown = makePagesElement('img', {
    className: 'pages-object-preview',
    alt: object.shape
  });
  const read = () =>
    pagesObjects.normalize({
      kind: 'shape',
      shape: object.shape,
      fill: fill.read(),
      line: line.read(),
      weight: Number(weight.select.value),
      words: isLine ? '' : words.input.value.trim(),
      width: Math.round(Number(wide.input.value) * 37.8),
      height: Math.round(Number(high.input.value) * 37.8)
    });
  const show = () => (shown.src = pagesSvgSource(drawPagesShape(read()).svg));
  const fields = pagesRow(...(isLine ? [] : [fill.label]), line.label, weight.label, wide.label, high.label);
  const dialog = openPagesDialog({
    title: object.shape,
    content: [shown, fields, ...(isLine ? [] : [words.label])],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      if (![wide, high].every(field => Number(field.input.value) >= 0.5 && Number(field.input.value) <= 28))
        return 'The size has to be between 0.5 and 28 centimetres.';
      const made = read();
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
}

/* ---------- charts ---------- */
const PAGES_CHART_START = [
  ['', 'This year', 'Last year'],
  ['Spring', '12', '9'],
  ['Summer', '18', '14'],
  ['Autumn', '15', '16'],
  ['Winter', '7', '8']
];

function openPagesChart(start, old) {
  const object = pagesObjects.normalize(start?.kind === 'chart' ? start : { kind: 'chart', type: 'column', title: '', rows: PAGES_CHART_START });
  const type = makePagesChoice('Kind of chart', window.BrightdeskSheetCharts.TYPES, object.type);
  const title = makePagesField('Title', object.title);
  title.input.maxLength = 120;
  const shown = makePagesElement('img', {
    className: 'pages-object-preview',
    alt: 'The chart as it will look'
  });
  const table = makePagesElement('table', { className: 'pages-chart-numbers' });
  const cells = () => [...table.rows].map(row => [...row.cells].map(cell => cell.firstElementChild.value.trim()));
  // Lines and columns at the end that were left empty do not count.
  const filled = () => {
    const rows = cells();
    while (rows.length > 1 && rows.at(-1).every(cell => !cell)) rows.pop();
    while (rows[0].length > 1 && rows.every(row => !row.at(-1))) rows.forEach(row => row.pop());
    return rows;
  };
  const read = () =>
    pagesObjects.normalize({
      kind: 'chart',
      type: type.select.value,
      title: title.input.value.trim(),
      rows: filled()
    });
  const show = () => (shown.src = pagesSvgSource(drawPagesChart(read(), 520, 260).svg));
  const addCell = (row, value) => {
    const input = makePagesElement('input', {
      type: 'text',
      value: value ?? ''
    });
    input.setAttribute('aria-label', `Line ${row.rowIndex + 1}, column ${row.cells.length + 1}`);
    row.insertCell().append(input);
  };
  const widen = (rows, columns) => {
    while (table.rows.length < Math.min(60, rows)) {
      const row = table.insertRow();
      for (let at = 0; at < (table.rows[0]?.cells.length || 1); at += 1) if (row.cells.length <= at) addCell(row, '');
    }
    [...table.rows].forEach(row => {
      while (row.cells.length < Math.min(9, columns)) addCell(row, '');
    });
  };
  object.rows.forEach(values => {
    const row = table.insertRow();
    values.forEach(value => addCell(row, value));
  });
  widen(object.rows.length, Math.max(...object.rows.map(row => row.length)));
  // Cells copied from Sheets or another program fill the table from the box where they are pasted.
  table.addEventListener('paste', event => {
    const copied = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, '');
    if (!/[\t\n]/.test(copied)) return;
    event.preventDefault();
    const cell = event.target.closest('td');
    const [top, left] = [cell.parentElement.rowIndex, cell.cellIndex];
    const rows = copied.split('\n').map(line => line.split('\t'));
    widen(top + rows.length, left + Math.max(...rows.map(row => row.length)));
    rows.forEach((row, y) =>
      row.forEach((value, x) => {
        const input = table.rows[top + y]?.cells[left + x]?.firstElementChild;
        if (input) input.value = value.slice(0, 80);
      })
    );
    show();
  });
  const more = [
    ['Add a line', () => widen(table.rows.length + 1, table.rows[0].cells.length)],
    ['Add a column', () => widen(table.rows.length, table.rows[0].cells.length + 1)]
  ].map(([text, action]) => {
    const button = makePagesElement('button', { type: 'button', text });
    button.addEventListener('click', action);
    return button;
  });
  const holder = makePagesElement('div', { className: 'pages-chart-table' });
  holder.append(table);
  const steps = makePagesElement('div', { className: 'pages-dialog-steps' });
  steps.append(...more, makePagesElement('span', { text: 'You can paste cells from Sheets.' }));
  const dialog = openPagesDialog({
    title: old ? 'Change the chart' : 'Chart',
    content: [shown, pagesRow(type.label, title.label), holder, steps],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      const made = read();
      if (!made.rows.flat().some(cell => typeof readPagesNumber(cell) === 'number')) return 'Write at least one number in the table.';
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  dialog.addEventListener('input', show);
  dialog.addEventListener('change', show);
  show();
}

/* ---------- equations ---------- */
const PAGES_EQUATION_PARTS = [
  ['a/b', 'Fraction', '(a)/(b)'],
  ['xⁿ', 'Power', 'x^n'],
  ['xₙ', 'Low letter', 'x_n'],
  ['√', 'Square root', 'sqrt(x)'],
  ['∛', 'Other root', 'root(3, x)'],
  ['∑', 'Sum', 'sum_(i=1)^n x_i'],
  ['∏', 'Product', 'prod_(i=1)^n x_i'],
  ['∫', 'Integral', 'int_0^1 f(x) dx'],
  ['lim', 'Limit', 'lim_(x -> 0) f(x)'],
  ...['±', '×', '÷', '≠', '≤', '≥', '≈', '∞', '→', '∈', '∂', 'α', 'β', 'γ', 'δ', 'θ', 'λ', 'μ', 'π', 'σ', 'φ', 'ω', 'Δ', 'Σ', 'Ω'].map(sign => [
    sign,
    sign,
    sign
  ])
];
const PAGES_KNOWN_EQUATIONS = [
  ['Quadratic formula', 'x = (-b ± sqrt(b^2 - 4ac))/(2a)'],
  ['Pythagoras', 'a^2 + b^2 = c^2'],
  ['Area of a circle', 'A = πr^2'],
  ['Compound interest', 'A = P(1 + r/n)^(nt)'],
  ['Average', 'm = (1/n) sum_(i=1)^n x_i'],
  ['Sine and cosine', 'sin^2(θ) + cos^2(θ) = 1']
];

function openPagesEquation(start, old) {
  const label = makePagesElement('label', { text: 'Write the equation' });
  const words = makePagesElement('textarea', {
    rows: 2,
    maxLength: 1000,
    spellcheck: false,
    value: start?.words || ''
  });
  label.append(words);
  const shown = makePagesElement('div', {
    className: 'pages-equation-preview'
  });
  shown.setAttribute('aria-live', 'polite');
  const show = () => {
    try {
      shown.innerHTML = pagesObjects.toMathml(words.value);
      shown.classList.remove('is-problem');
    } catch (error) {
      shown.textContent = words.value.trim() ? error.message : 'The equation appears here.';
      shown.classList.add('is-problem');
    }
  };
  const put = text => {
    words.setRangeText(text, words.selectionStart, words.selectionEnd, 'end');
    words.focus();
    show();
  };
  const parts = makePagesElement('div', { className: 'pages-equation-parts' });
  PAGES_EQUATION_PARTS.forEach(([sign, caption, text]) => {
    const button = makePagesElement('button', {
      type: 'button',
      text: sign,
      title: caption
    });
    button.setAttribute('aria-label', caption);
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => put(text));
    parts.append(button);
  });
  const known = makePagesChoice('Or start with one of these', [['', 'Choose…'], ...PAGES_KNOWN_EQUATIONS.map(([name, text]) => [text, name])], '');
  known.select.addEventListener('change', () => {
    if (known.select.value) words.value = known.select.value;
    show();
  });
  words.addEventListener('input', show);
  const dialog = openPagesDialog({
    title: old ? 'Change the equation' : 'Equation',
    content: [shown, label, parts, known.label],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      try {
        pagesObjects.readEquation(words.value);
      } catch (error) {
        return error.message;
      }
      const made = { kind: 'equation', words: words.value };
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  show();
  words.focus();
}

/* ---------- drawing by hand ---------- */
const PAGES_PENS = [
  ['pen', 'Pen', { size: 3 }],
  ['marker', 'Marker', { size: 14, soft: true }],
  ['eraser', 'Eraser', null]
];
const PAGES_INKS = ['#111114', '#c62828', '#2563c9', '#1e7b45', '#f2a600', '#7433a8'];

function openPagesDrawing(start, old) {
  const object = pagesObjects.normalize(start?.kind === 'drawing' ? start : { kind: 'drawing', width: 600, height: 300, strokes: [] });
  const strokes = [...object.strokes];
  const board = makePagesElement('div', { className: 'pages-drawing-board' });
  board.style.aspectRatio = `${object.width} / ${object.height}`;
  const shown = makePagesElement('img', {
    alt: 'Your drawing',
    draggable: false
  });
  board.append(shown);
  let pen = 'pen';
  let ink = PAGES_INKS[0];
  let thick = 1;
  let undone = [];
  const show = () => (shown.src = pagesSvgSource(pagesObjects.drawStrokes({ ...object, strokes })));
  const tools = makePagesElement('div', { className: 'pages-drawing-tools' });
  const press = (group, chosen) => group.forEach(button => button.setAttribute('aria-pressed', String(button === chosen)));
  const makeTool = (caption, content, action) => {
    const button = makePagesElement('button', {
      type: 'button',
      title: caption
    });
    button.setAttribute('aria-label', caption);
    button.append(content);
    button.addEventListener('click', () => action(button));
    tools.append(button);
    return button;
  };
  const pens = PAGES_PENS.map(([id, caption]) =>
    makeTool(caption, pagesRibbonIcons.createIcon(id, 18), button => {
      pen = id;
      press(pens, button);
    })
  );
  const inks = PAGES_INKS.map((colour, at) => {
    const chip = makePagesElement('span', { className: 'pages-ink' });
    chip.style.background = colour;
    return makeTool(['Black', 'Red', 'Blue', 'Green', 'Yellow', 'Purple'][at], chip, button => {
      ink = colour;
      press(inks, button);
    });
  });
  const sizes = [
    ['Thin', 0.6],
    ['Medium', 1],
    ['Thick', 2.2]
  ].map(([caption, size]) =>
    makeTool(
      caption,
      makePagesElement('span', {
        className: `pages-ink-size is-${caption.toLowerCase()}`
      }),
      button => {
        thick = size;
        press(sizes, button);
      }
    )
  );
  press(pens, pens[0]);
  press(inks, inks[0]);
  press(sizes, sizes[1]);
  makeTool('Undo', pagesRibbonIcons.createIcon('undo', 17), () => {
    if (strokes.length) undone.push(strokes.pop());
    show();
  });
  makeTool('Redo', pagesRibbonIcons.createIcon('redo', 17), () => {
    if (undone.length) strokes.push(undone.pop());
    show();
  });
  makeTool('Clear everything', 'Clear', () => {
    strokes.length = 0;
    undone = [];
    show();
  });
  const placeOf = event => {
    const box = board.getBoundingClientRect();
    return [Math.round(((event.clientX - box.left) / box.width) * object.width), Math.round(((event.clientY - box.top) / box.height) * object.height)];
  };
  const rubOut = ([x, y]) => {
    const near = strokes.findLastIndex(({ points, size }) => {
      for (let at = 0; at + 1 < points.length; at += 2) if (Math.hypot(points[at] - x, points[at + 1] - y) < 8 + size / 2) return true;
      return false;
    });
    if (near >= 0) undone.push(...strokes.splice(near, 1));
    show();
  };
  let now = null;
  board.addEventListener('pointerdown', event => {
    event.preventDefault();
    board.setPointerCapture(event.pointerId);
    const place = placeOf(event);
    if (pen === 'eraser') {
      now = 'eraser';
      return rubOut(place);
    }
    const look = PAGES_PENS.find(([id]) => id === pen)[2];
    now = {
      colour: ink,
      size: Math.max(1, Math.round(look.size * thick)),
      soft: look.soft === true,
      points: place
    };
    strokes.push(now);
    undone = [];
    show();
  });
  board.addEventListener('pointermove', event => {
    if (!now) return;
    const place = placeOf(event);
    if (now === 'eraser') return rubOut(place);
    if (Math.hypot(now.points.at(-2) - place[0], now.points.at(-1) - place[1]) < 2) return;
    now.points.push(...place);
    show();
  });
  ['pointerup', 'pointercancel'].forEach(name => board.addEventListener(name, () => (now = null)));
  const dialog = openPagesDialog({
    title: old ? 'Change the drawing' : 'Draw',
    content: [tools, board],
    action: old ? 'Save' : 'Add',
    onAction: () => {
      if (!strokes.length) return 'Draw something first.';
      const made = { ...object, strokes };
      if (!pagesObjects.read(JSON.stringify(pagesObjects.normalize(made)))) return 'This drawing is too large for a document. Take something away.';
      return () => void putPagesObject(made, old);
    }
  });
  dialog.classList.add('is-wide');
  show();
}
