// How tables, paragraphs and pictures can look, and what a sum in a table works out. Only rules: the windows are elsewhere.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesLooks = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const HEX = /^[0-9a-f]{6}$/;

  /* ---------- borders and shading of a paragraph ---------- */
  const LINES = { s: 'Solid', d: 'Dashes', o: 'Dots', w: 'Double' };
  const CSS_LINES = { s: 'solid', d: 'dashed', o: 'dotted', w: 'double' };
  const SIDES = { t: 'top', b: 'bottom', l: 'left', r: 'right' };
  const BORDER = /^(t?b?l?r?) ([1-6]) ([sdow]) ([0-9a-f]{6})$/;
  // "tb 2 s 2563c9" is a solid blue line, 2 wide, above and below.
  function readBorder(written) {
    const [, sides, width, line, colour] = BORDER.exec(written || '') || [];
    return sides ? { sides: [...sides], width: Number(width), line, colour } : null;
  }
  function writeBorder({ sides, width, line, colour }) {
    const written = `${[...'tblr'].filter(side => sides.includes(side)).join('')} ${width} ${line} ${colour}`;
    return readBorder(written) ? written : '';
  }

  /* ---------- pictures ---------- */
  const RECOLOURS = {
    none: ['No recolour', ''],
    grey: ['Greyscale', 'grayscale(1)'],
    sepia: ['Sepia', 'sepia(.9)'],
    washout: ['Washout', 'brightness(1.35) contrast(.45) saturate(.8)'],
    ink: ['Black and white', 'grayscale(1) contrast(12)'],
    blue: ['Blue', 'grayscale(1) sepia(1) hue-rotate(178deg) saturate(2.2)'],
    green: ['Green', 'grayscale(1) sepia(1) hue-rotate(80deg) saturate(1.6)'],
    red: ['Red', 'grayscale(1) sepia(1) hue-rotate(312deg) saturate(2.4)'],
    purple: ['Purple', 'grayscale(1) sepia(1) hue-rotate(225deg) saturate(1.8)'],
    negative: ['Negative', 'invert(1)']
  };
  const PICTURE = /^b(\d{1,3}) c(\d{1,3}) s(\d{1,3}) ([a-z]+)$/;
  const PLAIN_PICTURE = Object.freeze({
    bright: 100,
    contrast: 100,
    colour: 100,
    recolour: 'none'
  });
  function readPicture(written) {
    const [, b, c, s, recolour] = PICTURE.exec(written || '') || [];
    if (!recolour || !Object.hasOwn(RECOLOURS, recolour)) return null;
    const look = {
      bright: Number(b),
      contrast: Number(c),
      colour: Number(s),
      recolour
    };
    return [look.bright, look.contrast, look.colour].every(value => value <= 300) ? look : null;
  }
  function writePicture({ bright, contrast, colour, recolour }) {
    const written = `b${bright} c${contrast} s${colour} ${recolour}`;
    return written === 'b100 c100 s100 none' || !readPicture(written) ? '' : written;
  }
  function pictureFilter(look) {
    if (!look) return 'none';
    const parts = [
      RECOLOURS[look.recolour][1],
      look.bright !== 100 && `brightness(${look.bright / 100})`,
      look.contrast !== 100 && `contrast(${look.contrast / 100})`,
      look.colour !== 100 && `saturate(${look.colour / 100})`
    ];
    return parts.filter(Boolean).join(' ') || 'none';
  }

  /* ---------- tables ---------- */
  const TABLE_STYLES = {
    grid: 'Grid',
    plain: 'No lines',
    rows: 'Lines between rows',
    light: 'Light',
    bands: 'Striped',
    strong: 'Strong heading',
    boxed: 'Coloured grid'
  };
  const PARTS = {
    head: 'Heading row',
    total: 'Total row',
    bands: 'Striped rows',
    first: 'First column'
  };
  const HUES = {
    grey: ['Grey', '4b4b55', 'f1f1f4', 'a9a9b4'],
    blue: ['Blue', '2b57a7', 'e8effb', '9db6e2'],
    teal: ['Teal', '14706e', 'e3f3f2', '8cc4c1'],
    green: ['Green', '23713c', 'e6f4ea', '93c7a3'],
    gold: ['Gold', '8a5a00', 'fff3d6', 'dfbd78'],
    orange: ['Orange', 'b3450f', 'fdebe1', 'ecac8a'],
    red: ['Red', 'a52a2a', 'fbe9e9', 'e0a0a0'],
    purple: ['Purple', '6a3fa0', 'f1eafa', 'bfa5dd']
  };
  const FILLED = ['bands', 'strong', 'boxed'];
  // What one box of a table looks like. The page, Word files and the choices in the window all use this.
  function cellLook({ style = 'grid', parts = [], hue = 'blue' } = {}, { row, column, rows, columns, across = 1, down = 1, heads = 1 }) {
    const [, strong, soft, middle] = HUES[hue] || HUES.blue;
    const has = part => parts.includes(part);
    const isHead = has('head') && row < Math.max(1, heads);
    const isTotal = has('total') && !isHead && row + down >= rows;
    const isFirst = has('first') && column === 0;
    const line = (width, colour) => ({ width, colour });
    const none = null;
    const edges = {
      top: row === 0,
      bottom: row + down >= rows,
      left: column === 0,
      right: column + across >= columns
    };
    let borders = {
      grid: () => ({
        t: line(1, '9a9aa5'),
        b: line(1, '9a9aa5'),
        l: line(1, '9a9aa5'),
        r: line(1, '9a9aa5')
      }),
      plain: () => ({ t: none, b: none, l: none, r: none }),
      rows: () => ({
        t: edges.top ? line(1, middle) : none,
        b: line(1, middle),
        l: none,
        r: none
      }),
      light: () => ({
        t: edges.top ? line(2, strong) : none,
        b: edges.bottom ? line(2, strong) : isHead ? line(1, strong) : none,
        l: none,
        r: none
      }),
      bands: () => ({
        t: none,
        b: edges.bottom ? line(1, strong) : none,
        l: none,
        r: none
      }),
      strong: () => ({
        t: edges.top ? line(1, strong) : none,
        b: line(1, middle),
        l: edges.left ? line(1, middle) : none,
        r: edges.right ? line(1, middle) : none
      }),
      boxed: () => ({
        t: line(1, middle),
        b: line(1, middle),
        l: line(1, middle),
        r: line(1, middle)
      })
    }[Object.hasOwn(TABLE_STYLES, style) ? style : 'grid']();
    if (isTotal && style !== 'plain')
      borders = {
        ...borders,
        t: line(2, style === 'grid' ? '4b4b55' : strong)
      };
    const look = { borders, bold: isHead || isTotal || isFirst };
    if (isHead && FILLED.includes(style)) Object.assign(look, { fill: strong, ink: 'ffffff' });
    else if (isHead && style === 'light') look.ink = strong;
    else if (has('bands') && !isHead && !isTotal && (row - (has('head') ? Math.max(1, heads) : 0)) % 2 === 0) look.fill = soft;
    return look;
  }
  const readParts = written => {
    const parts = String(written || '')
      .split(' ')
      .filter(Boolean);
    return parts.every(part => Object.hasOwn(PARTS, part)) && new Set(parts).size === parts.length ? parts : null;
  };

  // Where every box of a table is. `rows` holds { across, down } for each box, as the page has them.
  function gridOf(rows) {
    const places = rows.map(() => []);
    const boxes = [];
    rows.forEach((row, at) => {
      let column = 0;
      row.forEach(({ across = 1, down = 1 }, index) => {
        while (places[at][column]) column += 1;
        const box = {
          row: at,
          column,
          across,
          down: Math.min(down, rows.length - at),
          index
        };
        for (let y = at; y < at + box.down; y += 1) for (let x = column; x < column + across; x += 1) places[y][x] = box;
        boxes.push(box);
        column += across;
      });
    });
    return {
      places,
      boxes,
      rows: rows.length,
      columns: Math.max(0, ...places.map(line => line.length))
    };
  }
  // A part of a table made larger until it cuts no joined box in two.
  function wholeBoxes(grid, part) {
    let { top, left, bottom, right } = part;
    for (let changed = true; changed;) {
      changed = false;
      for (const box of grid.boxes) {
        const inside = box.row <= bottom && box.row + box.down > top && box.column <= right && box.column + box.across > left;
        if (!inside) continue;
        const wide = [
          Math.min(top, box.row),
          Math.min(left, box.column),
          Math.max(bottom, box.row + box.down - 1),
          Math.max(right, box.column + box.across - 1)
        ];
        if (wide.some((value, at) => value !== [top, left, bottom, right][at])) {
          [top, left, bottom, right] = wide;
          changed = true;
        }
      }
    }
    return { top, left, bottom, right };
  }
  // Rows that a joined box holds together can only go to the next page together.
  function rowGroups(grid) {
    const groups = [];
    let end = -1;
    for (let row = 0; row < grid.rows; row += 1) {
      if (row > end) groups.push([row, row]);
      end = Math.max(end, row, ...(grid.places[row] || []).filter(Boolean).map(box => box.row + box.down - 1));
      groups.at(-1)[1] = row;
    }
    return groups;
  }

  /* ---------- sums ---------- */
  // "$1,234.50" and "(20)" are numbers too.
  function readNumber(words) {
    const text = String(words ?? '')
      .replace(/[\s\u200b\u00a0]/g, '')
      .replace(/^[^\d(.,+−-]+|[^\d).,%]+$/gu, '');
    const isMinus = /^\(.*\)$/.test(text) || /^[-−]/.test(text);
    const isShare = text.endsWith('%');
    const plain = text.replace(/[()%+−,-]/g, '');
    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(plain)) return null;
    const value = Number(plain) / (isShare ? 100 : 1);
    return isMinus ? -value : value;
  }
  const letters = column => {
    let out = '';
    for (let left = column + 1; left > 0; left = Math.floor((left - 1) / 26)) out = String.fromCharCode(65 + ((left - 1) % 26)) + out;
    return out;
  };
  const columnOf = name => [...name].reduce((sum, sign) => sum * 26 + sign.charCodeAt(0) - 64, 0) - 1;
  const FORMULA = /^=[A-Za-z0-9:+\-*/^().,% ]{1,120}$/;
  const FUNCTIONS = {
    SUM: list => list.reduce((sum, value) => sum + value, 0),
    AVERAGE: list => (list.length ? FUNCTIONS.SUM(list) / list.length : NaN),
    COUNT: list => list.length,
    MIN: list => (list.length ? Math.min(...list) : 0),
    MAX: list => (list.length ? Math.max(...list) : 0),
    PRODUCT: list => list.reduce((product, value) => product * value, 1),
    ROUND: ([value, places = 0]) => Math.round(value * 10 ** places) / 10 ** places,
    ABS: ([value]) => Math.abs(value),
    INT: ([value]) => Math.floor(value)
  };
  const WAYS = ['ABOVE', 'BELOW', 'LEFT', 'RIGHT'];
  // `valueAt(row, column)` gives the number in a box, or null. `at` is the box with the sum.
  function work(formula, { at, rows, columns, valueAt }) {
    if (!FORMULA.test(formula)) throw new Error('Write something like =SUM(ABOVE) or =B2*C2.');
    const signs =
      formula
        .slice(1)
        .toUpperCase()
        .match(/\d+\.?\d*|\.\d+|[A-Z]+\d+|[A-Z]+|[:+\-*/^(),%]/g) || [];
    let place = 0;
    const next = () => signs[place];
    const take = wanted => {
      if (wanted && signs[place] !== wanted) throw new Error(wanted === ')' ? 'A bracket is not closed.' : 'This sum is not complete.');
      place += 1;
      return signs[place - 1];
    };
    const spot = name => {
      const [, column, row] = /^([A-Z]+)(\d+)$/.exec(name);
      const found = { row: Number(row) - 1, column: columnOf(column) };
      if (found.row < 0 || found.row >= rows || found.column >= columns) throw new Error(`There is no box ${name} in this table.`);
      if (found.row === at.row && found.column === at.column) throw new Error('A sum cannot use its own box.');
      return found;
    };
    // The numbers next to the box, up to the first empty box or words.
    const beside = way => {
      const list = [];
      const [down, across] = {
        ABOVE: [-1, 0],
        BELOW: [1, 0],
        LEFT: [0, -1],
        RIGHT: [0, 1]
      }[way];
      for (let row = at.row + down, column = at.column + across; row >= 0 && row < rows && column >= 0 && column < columns; row += down, column += across) {
        const value = valueAt(row, column);
        if (value === null && list.length) break;
        if (value !== null) list.push(value);
      }
      return list;
    };
    const list = () => {
      const sign = next();
      if (WAYS.includes(sign)) {
        take();
        return beside(sign);
      }
      if (/^[A-Z]+\d+$/.test(sign || '') && signs[place + 1] === ':') {
        const from = spot(take());
        take(':');
        if (!/^[A-Z]+\d+$/.test(next() || '')) throw new Error('This sum is not complete.');
        const to = spot(take());
        const found = [];
        for (let row = Math.min(from.row, to.row); row <= Math.max(from.row, to.row); row += 1)
          for (let column = Math.min(from.column, to.column); column <= Math.max(from.column, to.column); column += 1) {
            const value = row === at.row && column === at.column ? null : valueAt(row, column);
            if (value !== null) found.push(value);
          }
        return found;
      }
      return [sum()];
    };
    const single = () => {
      const sign = take();
      if (sign === undefined) throw new Error('This sum is not complete.');
      if (/^[\d.]/.test(sign)) return Number(sign);
      if (sign === '-') return -power();
      if (sign === '+') return power();
      if (sign === '(') {
        const value = sum();
        take(')');
        return value;
      }
      if (Object.hasOwn(FUNCTIONS, sign)) {
        take('(');
        const given = [];
        do given.push(...list());
        while (next() === ',' && take());
        take(')');
        return FUNCTIONS[sign](given);
      }
      if (/^[A-Z]+\d+$/.test(sign)) {
        const { row, column } = spot(sign);
        return valueAt(row, column) ?? 0;
      }
      throw new Error(`“${sign}” is not known here.`);
    };
    const power = () => {
      let value = single();
      while (next() === '%') {
        take();
        value /= 100;
      }
      if (next() !== '^') return value;
      take();
      return value ** power();
    };
    const times = () => {
      let value = power();
      while (next() === '*' || next() === '/') value = take() === '*' ? value * power() : value / power();
      return value;
    };
    const sum = () => {
      let value = times();
      while (next() === '+' || next() === '-') value = take() === '+' ? value + times() : value - times();
      return value;
    };
    const answer = sum();
    if (place < signs.length) throw new Error('This sum is not complete.');
    if (!Number.isFinite(answer)) throw new Error('This sum has no answer.');
    return Number(answer.toFixed(10));
  }
  const NUMBERS = {
    plain: ['1234.5', { maximumFractionDigits: 6, useGrouping: false }],
    whole: ['1,235', { maximumFractionDigits: 0 }],
    two: ['1,234.50', { minimumFractionDigits: 2, maximumFractionDigits: 2 }],
    share: ['12.5%', { style: 'percent', maximumFractionDigits: 1 }]
  };
  const writeNumber = (value, kind = 'plain') => value.toLocaleString('en', (NUMBERS[kind] || NUMBERS.plain)[1]);

  // The order of rows after sorting. `lines` holds the words of the box that is sorted on, for every row.
  function sortOrder(lines, { kind = 'words', down = false } = {}) {
    const value = words => {
      if (kind === 'numbers') return readNumber(words);
      if (kind === 'dates') {
        const day = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(words.trim());
        const time = day ? Date.UTC(Number(day[3]), Number(day[2]) - 1, Number(day[1])) : Date.parse(words.trim());
        return Number.isNaN(time) ? null : time;
      }
      return words.trim() || null;
    };
    const list = lines.map((words, at) => ({ at, value: value(words) }));
    list.sort((one, two) => {
      // Boxes without anything to sort on stay at the end, both ways.
      if (one.value === null || two.value === null) return (one.value === null) - (two.value === null) || one.at - two.at;
      const order =
        kind === 'words'
          ? one.value.localeCompare(two.value, undefined, {
              numeric: true,
              sensitivity: 'base'
            })
          : one.value - two.value;
      return (down ? -order : order) || one.at - two.at;
    });
    return list.map(({ at }) => at);
  }

  /* ---------- widths of columns ---------- */
  function readColumns(written) {
    const widths = String(written || '')
      .split(' ')
      .map(Number);
    const sum = widths.reduce((all, width) => all + width, 0);
    return widths.length <= 60 && widths.every(width => width >= 1 && width <= 100) && Math.abs(sum - 100) < 2 ? widths : null;
  }
  const writeColumns = widths => {
    const sum = widths.reduce((all, width) => all + width, 0);
    return widths.map(width => Math.max(1, Math.round((width / sum) * 1000) / 10)).join(' ');
  };

  // The room around the words in the boxes of a table from a Word file: top, right, bottom and left, in pixels.
  function readRoom(written) {
    const sides = /^\d{1,3}(?:\.\d)?(?: \d{1,3}(?:\.\d)?){3}$/.test(written || '') ? written.split(' ').map(Number) : [];
    return sides.length === 4 && sides.every(side => side <= 200) ? sides : null;
  }

  /* ---------- what may stay in the text ---------- */
  const LINED = ['P', 'H1', 'H2', 'H3', 'BLOCKQUOTE'];
  const CHECKS = {
    class: (tag, value) => tag === 'SPAN' && value === 'pages-sum',
    'data-pages-border': (tag, value) => LINED.includes(tag) && readBorder(value) !== null,
    'data-pages-shade': (tag, value) => [...LINED, 'TD', 'TH'].includes(tag) && HEX.test(value),
    'data-pages-picture': (tag, value) => tag === 'IMG' && readPicture(value) !== null,
    'data-pages-table': (tag, value) => tag === 'TABLE' && Object.hasOwn(TABLE_STYLES, value),
    'data-pages-hue': (tag, value) => tag === 'TABLE' && Object.hasOwn(HUES, value),
    'data-pages-parts': (tag, value) => tag === 'TABLE' && Boolean(value) && readParts(value) !== null,
    'data-pages-columns': (tag, value) => tag === 'TABLE' && readColumns(value) !== null,
    'data-pages-room': (tag, value) => tag === 'TABLE' && readRoom(value) !== null,
    'data-pages-formula': (tag, value) => tag === 'SPAN' && FORMULA.test(value),
    'data-pages-number': (tag, value) => tag === 'SPAN' && Object.hasOwn(NUMBERS, value),
    'data-pages-effect': (tag, value) => tag === 'SPAN' && ['shadow', 'glow', 'outline'].includes(value)
  };
  const isLookAttribute = (tag, name, value) => Object.hasOwn(CHECKS, name) && CHECKS[name](tag, value);

  // The rules for every border, colour and picture look that the document uses.
  function styleSheet({ borders = [], shades = [], pictures = [], rooms = [] }) {
    const rules = [];
    for (const written of borders) {
      const border = readBorder(written);
      if (!border) continue;
      const lines = border.sides.map(
        side => `border-${SIDES[side]}:${border.line === 'w' ? Math.max(3, border.width * 3) : border.width}px ${CSS_LINES[border.line]} #${border.colour}`
      );
      const room = border.sides.map(side => `padding-${SIDES[side]}:${side === 't' || side === 'b' ? 3 : 7}px`);
      rules.push(`.editor [data-pages-border="${written}"]{${[...lines, ...room].join(';')}}`);
    }
    for (const colour of shades)
      if (HEX.test(colour))
        rules.push(
          `.editor [data-pages-shade="${colour}"]{background-color:#${colour}!important;${isDark(colour) ? 'color:#fff;' : ''}print-color-adjust:exact}.editor :is(p,h1,h2,h3,blockquote)[data-pages-shade="${colour}"]{box-shadow:-4px 0 0 #${colour},4px 0 0 #${colour}}`
        );
    for (const written of pictures) {
      const look = readPicture(written);
      if (look) rules.push(`.editor [data-pages-picture="${written}"]{filter:${pictureFilter(look)}}`);
    }
    for (const written of rooms) {
      const room = readRoom(written);
      // Pages measures a copy of the table whose rows are not in a group.
      const boxes = ['', ' > *'].map(group => `.editor table[data-pages-room="${written}"]${group} > tr > :is(td,th)`);
      if (room) rules.push(`${boxes.join(',')}{padding:${room.map(side => `${side}px`).join(' ')}}`);
    }
    return rules.join('\n');
  }
  const isDark = colour => [0, 2, 4].reduce((sum, at, n) => sum + parseInt(colour.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][n], 0) < 128;

  return Object.freeze({
    LINES,
    SIDES,
    RECOLOURS,
    PLAIN_PICTURE,
    TABLE_STYLES,
    PARTS,
    HUES,
    NUMBERS,
    FUNCTIONS: Object.freeze(Object.keys(FUNCTIONS)),
    readBorder,
    writeBorder,
    readPicture,
    writePicture,
    pictureFilter,
    cellLook,
    readParts,
    gridOf,
    wholeBoxes,
    rowGroups,
    readNumber,
    letters,
    work,
    writeNumber,
    sortOrder,
    readColumns,
    writeColumns,
    readRoom,
    isLookAttribute,
    isDark,
    styleSheet
  });
});
