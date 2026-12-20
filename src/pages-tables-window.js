// Tables in the window: the Table tab, joining and sorting, sums, and long tables that go on over the pages.
/* global editor, state, launchAppId, ribbonTabs, ribbonGroup, renderToolbar, renderRibbonTabs, pagesTool, pagesToolStack, openPagesMenu, openPagesDialog, makePagesElement, makePagesField, makePagesChoice, pagesRow, putPagesCaretBack, rememberPagesEditorSelection, finishPagesFormattingChange, setStatus, pagesLooks, refreshPagesLooks, openPagesColourMenu */
/* exported firstPagesTables, sharePagesTables, joinPagesTables, pagesTableRows, cutPagesTables, placePagesTables, dressPagesTables, addPagesTableRibbon, arrangePagesTables, refreshPagesSums */

/* ---------- one table over several pages ---------- */
// The rest of a table on the next page is a table of its own, marked as a continuation. Saving joins them again.
const isPagesMore = node => node?.nodeType === Node.ELEMENT_NODE && node.tagName === 'TABLE' && node.hasAttribute('data-pages-more');

function cleanPagesTable(table) {
  table.querySelectorAll('[data-pages-again]').forEach(part => part.remove());
  return table;
}
// Joins continuations inside an element that holds the text of the document.
function joinPagesTables(parent) {
  let last = null;
  for (const node of [...parent.childNodes]) {
    if (isPagesMore(node) && last) {
      cleanPagesTable(node);
      pagesBodyOf(last).append(...[...node.rows]);
      node.remove();
      continue;
    }
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'TABLE') {
      node.removeAttribute('data-pages-more');
      last = cleanPagesTable(node);
    } else if (node.nodeType !== Node.TEXT_NODE || node.data.trim()) last = null;
  }
  parent.querySelectorAll('colgroup').forEach(group => group.remove());
  parent.querySelectorAll('[data-pages-fixed]').forEach(table => table.removeAttribute('data-pages-fixed'));
  parent.querySelectorAll('[data-pages-dressed]').forEach(undressPagesCell);
  parent.querySelectorAll('[data-pages-chosen]').forEach(cell => cell.removeAttribute('data-pages-chosen'));
  parent.querySelectorAll('.pages-hyphen').forEach(mark => {
    const words = mark.parentNode;
    mark.remove();
    words.normalize();
  });
  return parent;
}
const pagesBodyOf = table => table.tBodies[0] || table.appendChild(document.createElement('tbody'));
const pagesOwnRows = table => [...table.rows].filter(row => !row.parentElement.hasAttribute('data-pages-again'));

// The table on the page where it starts, and all its continuations.
function pagesTableChain(table) {
  const all = [...editor.querySelectorAll('.pages-document-page > table, :scope > table')];
  let first = all.indexOf(table);
  if (first < 0) return [table];
  while (first > 0 && isPagesMore(all[first])) first -= 1;
  let last = first + 1;
  while (isPagesMore(all[last])) last += 1;
  return all.slice(first, last);
}
const pagesTableRows = table => pagesTableChain(table).flatMap(pagesOwnRows);
function joinPagesTable(table) {
  const [first, ...more] = pagesTableChain(table);
  more.forEach(part => {
    cleanPagesTable(part);
    pagesBodyOf(first).append(...[...part.rows]);
    part.remove();
  });
  return first;
}
const pagesGridOf = rows =>
  pagesLooks.gridOf(
    rows.map(row =>
      [...row.cells].map(cell => ({
        across: cell.colSpan,
        down: cell.rowSpan
      }))
    )
  );

// One measured table becomes a piece for every row that may start a page. `items` are the measured blocks of the document.
function cutPagesTables(items, measurer) {
  return items.flatMap(item => {
    const { node } = item;
    if (node.tagName !== 'TABLE' || node.hasAttribute('data-pages-labels')) return [item];
    const rows = pagesTableRows(node);
    const copy = node.cloneNode(false);
    copy.append(...rows.map(row => row.cloneNode(true)));
    const group = makePagesColumns(node);
    if (group) copy.prepend(group);
    measurer.replaceChildren(copy);
    const box = copy.getBoundingClientRect();
    const edges = [...copy.rows].map(row => row.getBoundingClientRect());
    const heads = rows.filter(row => row.parentElement.tagName === 'THEAD').length;
    const style = getComputedStyle(copy);
    const all = {
      ...item,
      height: box.height,
      gapBefore: parseFloat(style.marginTop) || 0,
      gapAfter: parseFloat(style.marginBottom) || 0
    };
    const groups = pagesLooks.rowGroups(pagesGridOf(rows));
    // The heading rows stay with the first row under them.
    const pieces = [];
    for (const [from, to] of groups) {
      if (pieces.length && pieces.at(-1)[1] < heads) pieces.at(-1)[1] = to;
      else pieces.push([from, to]);
    }
    if (pieces.length < 2) return [{ ...all, table: node, rows: [0, rows.length], heads }];
    const head = heads ? edges[heads - 1].bottom - edges[0].top : 0;
    const widths = [...copy.rows].length ? measurePagesColumns(copy) : null;
    return pieces.map(([from, to], at) => ({
      ...all,
      table: node,
      rows: [from, to + 1],
      heads,
      widths,
      height: edges[to].bottom - edges[from].top + (at ? 0 : 1),
      againHeight: at ? head : 0,
      gapBefore: at ? 0 : all.gapBefore,
      gapAfter: at === pieces.length - 1 ? all.gapAfter : 0,
      notesHeight: at ? 0 : item.notesHeight,
      pageBreakBefore: at ? false : item.pageBreakBefore,
      leadingBreaks: at ? [] : item.leadingBreaks,
      trailingBreaks: at === pieces.length - 1 ? item.trailingBreaks : []
    }));
  });
}
// Every table once. When the document has columns or text beside pictures, a table stays in one piece.
function firstPagesTables(nodes, isFlowing) {
  const kept = [];
  for (const node of nodes) {
    if (isPagesMore(node)) {
      if (kept.at(-1)?.tagName === 'TABLE') continue;
      node.removeAttribute('data-pages-more');
      cleanPagesTable(node);
    }
    kept.push(node);
  }
  if (isFlowing) kept.filter(node => node.tagName === 'TABLE').forEach(table => setPagesColumnWidths(joinPagesTable(table)));
  return kept;
}
// Which rows every page gets, and the table element that holds them there.
function sharePagesTables(pageGroups, blocks) {
  const tables = new Map();
  pageGroups.forEach((indices, page) =>
    indices.forEach(index => {
      const block = blocks[index];
      if (!block?.table) return;
      if (!tables.has(block.table)) tables.set(block.table, []);
      const parts = tables.get(block.table);
      if (parts.at(-1)?.page === page) [, parts.at(-1).to] = block.rows;
      else parts.push({ page, from: block.rows[0], to: block.rows[1], widths: block.widths, heads: block.heads });
    })
  );
  return new Map(
    [...tables].map(([table, parts]) => {
      const elements = placePagesTables(table, parts);
      return [table, new Map(parts.map((part, at) => [part.page, elements[at]]))];
    })
  );
}
function measurePagesColumns(table) {
  const { places, columns } = pagesGridOf([...table.rows]);
  const boxes = [...table.rows].map(row => [...row.cells].map(cell => cell.getBoundingClientRect()));
  const left = table.getBoundingClientRect().left;
  const edges = Array(columns + 1).fill(null);
  places.forEach(line =>
    line.forEach(box => {
      if (!box) return;
      const place = boxes[box.row][box.index];
      edges[box.column] ??= place.left - left;
      edges[box.column + box.across] ??= place.right - left;
    })
  );
  for (let at = 1; at <= columns; at += 1) edges[at] ??= edges[at - 1];
  return Array.from({ length: columns }, (_, at) => Math.max(1, edges[at + 1] - edges[at]));
}
function makePagesColumns(table, measured) {
  const widths = pagesLooks.readColumns(table.getAttribute('data-pages-columns')) || (measured && pagesLooks.readColumns(pagesLooks.writeColumns(measured)));
  if (!widths) return null;
  const group = document.createElement('colgroup');
  group.setAttribute('data-pages-again', '');
  widths.forEach(width => group.append(Object.assign(document.createElement('col'), { width: `${width}%` })));
  return group;
}
// Puts the rows where the pages want them. `parts` says for every page which rows it gets. Nothing moves when all is well already.
function placePagesTables(table, parts) {
  const [first, widths, heads] = [table, parts[0].widths, parts[0].heads];
  const chain = pagesTableChain(first);
  const rows = chain.flatMap(pagesOwnRows);
  const elements = parts.map((_, at) => chain[at] || first.cloneNode(false));
  parts.forEach(({ from, to }, at) => {
    const part = elements[at];
    const wanted = rows.slice(from, to);
    const there = pagesOwnRows(part);
    if (at) part.setAttribute('data-pages-more', '');
    if (wanted.length !== there.length || wanted.some((row, place) => row !== there[place]))
      pagesBodyOf(part).append(...wanted.filter(row => row.parentElement.tagName !== 'THEAD' || at));
    part.querySelectorAll(':scope > thead[data-pages-again]').forEach(head => head.remove());
    if (at && heads) {
      const again = document.createElement('thead');
      again.setAttribute('data-pages-again', '');
      again.contentEditable = 'false';
      again.append(...rows.slice(0, heads).map(row => row.cloneNode(true)));
      part.prepend(again);
    }
    setPagesColumnWidths(part, parts.length > 1 ? widths : null);
  });
  chain.slice(parts.length).forEach(part => part.remove());
  return elements;
}
function setPagesColumnWidths(table, measured) {
  const group = makePagesColumns(table, measured);
  const old = table.querySelector(':scope > colgroup');
  if (old?.outerHTML !== group?.outerHTML) {
    old?.remove();
    if (group) table.prepend(group);
  }
  table.toggleAttribute('data-pages-fixed', Boolean(group));
}

/* ---------- how a table looks ---------- */
const pagesTableLook = table => ({
  style: table.getAttribute('data-pages-table') || 'grid',
  parts: pagesLooks.readParts(table.getAttribute('data-pages-parts')) || [],
  hue: table.getAttribute('data-pages-hue') || 'blue'
});
// The look of every box. It sits in variables on the box, which are never saved.
function dressPagesTables() {
  const done = new Set();
  editor.querySelectorAll('table:not([data-pages-labels])').forEach(table => {
    const chain = pagesTableChain(table);
    if (done.has(chain[0])) return;
    done.add(chain[0]);
    const isPlain = !chain[0].hasAttribute('data-pages-table') && !chain[0].hasAttribute('data-pages-parts');
    const rows = pagesTableRows(table);
    const grid = pagesGridOf(rows);
    const look = pagesTableLook(chain[0]);
    const heads = rows.filter(row => row.parentElement.tagName === 'THEAD').length;
    const dress = (row, at) =>
      [...row.cells].forEach((cell, index) => {
        const box = grid.boxes.find(one => one.row === at && one.index === index);
        if (isPlain || !box) return undressPagesCell(cell);
        const { borders, bold, fill, ink } = pagesLooks.cellLook(look, {
          ...box,
          rows: grid.rows,
          columns: grid.columns,
          heads
        });
        const line = side => (borders[side] ? `${borders[side].width}px solid #${borders[side].colour}` : '0');
        cell.dataset.pagesDressed = '';
        const rules = {
          '--pt-t': line('t'),
          '--pt-b': line('b'),
          '--pt-l': line('l'),
          '--pt-r': line('r'),
          '--pt-fill': fill ? `#${fill}` : 'transparent',
          '--pt-ink': ink ? `#${ink}` : 'inherit',
          '--pt-bold': bold ? '600' : 'inherit'
        };
        Object.entries(rules).forEach(([name, value]) => cell.style.getPropertyValue(name) !== value && cell.style.setProperty(name, value));
      });
    rows.forEach(dress);
    chain.slice(1).forEach(part => [...part.querySelectorAll(':scope > thead[data-pages-again] > tr')].forEach(dress));
  });
}
const PAGES_CELL_RULES = ['--pt-t', '--pt-b', '--pt-l', '--pt-r', '--pt-fill', '--pt-ink', '--pt-bold'];
function undressPagesCell(cell) {
  if (cell.dataset.pagesDressed === undefined) return;
  delete cell.dataset.pagesDressed;
  PAGES_CELL_RULES.forEach(name => cell.style.removeProperty(name));
  if (!cell.getAttribute('style')) cell.removeAttribute('style');
}

/* ---------- the box with the cursor, and the chosen part ---------- */
const pagesPartBetween = (grid, a, b) =>
  pagesLooks.wholeBoxes(grid, {
    top: Math.min(a.row, b.row),
    left: Math.min(a.column, b.column),
    bottom: Math.max(a.row + a.down, b.row + b.down) - 1,
    right: Math.max(a.column + a.across, b.column + b.across) - 1
  });
const pagesCellAt = node => {
  const cell = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.closest?.('td, th');
  return cell && editor.contains(cell) && !cell.closest('[data-pages-again], [data-pages-labels]') ? cell : null;
};
let pagesLastCell = null;
function pagesCaretCell() {
  const now = pagesCellAt(window.getSelection()?.anchorNode);
  return now || (pagesLastCell?.isConnected ? pagesLastCell : null);
}
// The table with everything needed to change it, or null with a word to the person.
function readPagesTable() {
  putPagesCaretBack();
  const { anchorNode, focusNode } = window.getSelection();
  const from = pagesCellAt(anchorNode) || pagesCaretCell();
  if (!from) {
    setStatus('Click in a table first.');
    return null;
  }
  let to = pagesCellAt(focusNode) || from;
  if (to.closest('table') !== from.closest('table') && pagesTableChain(from.closest('table'))[0] !== pagesTableChain(to.closest('table'))[0]) to = from;
  const table = joinPagesTable(from.closest('table'));
  const rows = pagesOwnRows(table);
  const grid = pagesGridOf(rows);
  const boxOf = cell => grid.boxes.find(box => rows[box.row] === cell.parentElement && box.index === cell.cellIndex);
  const [a, b] = [boxOf(from), boxOf(to)];
  const part = pagesPartBetween(grid, a, b);
  const cellOf = box => rows[box.row].cells[box.index];
  const inside = grid.boxes.filter(box => box.row >= part.top && box.row <= part.bottom && box.column >= part.left && box.column <= part.right);
  return { table, rows, grid, part, from, box: a, cellOf, inside };
}
function finishPagesTable(cell, said) {
  if (cell?.isConnected) {
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    rememberPagesEditorSelection();
  }
  finishPagesFormattingChange();
  refreshPagesSums();
  dressPagesTables();
  if (said) setStatus(said);
}
const emptyPagesCell = like => {
  const cell = document.createElement(like?.tagName || 'td');
  cell.append(document.createElement('br'));
  const shade = like?.getAttribute('data-pages-shade');
  if (shade) cell.setAttribute('data-pages-shade', shade);
  return cell;
};
// The box in this row that stands right of a column, or null at the end.
const pagesCellAfter = (rows, grid, row, column) => {
  const box = grid.boxes.find(one => one.row === row && one.column >= column);
  return box ? rows[row].cells[box.index] : null;
};

/* ---------- rows and columns ---------- */
function addPagesRow(below) {
  const now = readPagesTable();
  if (!now) return;
  const { rows, grid, part, cellOf } = now;
  const at = below ? part.bottom + 1 : part.top;
  const beside = rows[below ? part.bottom : part.top];
  const fresh = document.createElement('tr');
  const grown = new Set();
  for (let column = 0; column < grid.columns; column += 1) {
    const over = grid.places[at - 1]?.[column];
    if (over && over.row + over.down > at) {
      if (!grown.has(over)) cellOf(over).rowSpan = over.down + 1;
      grown.add(over);
    } else fresh.append(emptyPagesCell(null));
  }
  if (below) beside.after(fresh);
  else beside.before(fresh);
  finishPagesTable(fresh.cells[0] || now.from, below ? 'Row added below' : 'Row added above');
}
function addPagesColumn(right) {
  const now = readPagesTable();
  if (!now) return;
  const { table, rows, grid, part, cellOf } = now;
  const at = right ? part.right + 1 : part.left;
  const grown = new Set();
  const made = [];
  rows.forEach((row, index) => {
    const over = grid.places[index][at - 1];
    if (over && over.column + over.across > at) {
      if (!grown.has(over)) cellOf(over).colSpan = over.across + 1;
      grown.add(over);
      return;
    }
    const before = pagesCellAfter(rows, grid, index, at);
    made.push([row, before, emptyPagesCell(row.cells[0]?.tagName === 'TH' ? row.cells[0] : null)]);
  });
  made.forEach(([row, before, cell]) => row.insertBefore(cell, before));
  changePagesWidths(table, widths => widths.toSpliced(at, 0, 100 / (widths.length + 1)));
  finishPagesTable(made.find(([row]) => row === rows[part.top])?.[2] || now.from, right ? 'Column added on the right' : 'Column added on the left');
}
function changePagesWidths(table, change) {
  const widths = pagesLooks.readColumns(table.getAttribute('data-pages-columns'));
  if (!widths) return;
  const next = change(widths);
  if (next.length) table.setAttribute('data-pages-columns', pagesLooks.writeColumns(next));
}
function deletePagesRows() {
  const now = readPagesTable();
  if (!now) return;
  const { table, rows, grid, part, cellOf } = now;
  if (part.top === 0 && part.bottom === rows.length - 1) return deletePagesTable(table);
  const gone = row => row >= part.top && row <= part.bottom;
  for (const box of [...grid.boxes].reverse()) {
    if (box.down === 1) continue;
    const lost = Array.from({ length: box.down }, (_, at) => box.row + at).filter(gone).length;
    if (!lost || lost === box.down) continue;
    const cell = cellOf(box);
    cell.rowSpan = box.down - lost;
    // A joined box that began in a deleted row goes on in the next one.
    if (gone(box.row)) rows[part.bottom + 1].insertBefore(cell, pagesCellAfter(rows, grid, part.bottom + 1, box.column));
  }
  rows.slice(part.top, part.bottom + 1).forEach(row => row.remove());
  table.querySelectorAll('thead:empty, tbody:empty').forEach(piece => piece.remove());
  const left = pagesOwnRows(table);
  finishPagesTable(left[Math.min(part.top, left.length - 1)].cells[0], part.bottom > part.top ? 'Rows deleted' : 'Row deleted');
}
function deletePagesColumns() {
  const now = readPagesTable();
  if (!now) return;
  const { table, rows, grid, part, cellOf } = now;
  if (part.left === 0 && part.right === grid.columns - 1) return deletePagesTable(table);
  const cells = grid.boxes.map(box => [box, cellOf(box)]);
  cells.forEach(([box, cell]) => {
    const lost = Math.min(part.right, box.column + box.across - 1) - Math.max(part.left, box.column) + 1;
    if (lost <= 0) return;
    if (lost >= box.across) cell.remove();
    else cell.colSpan = box.across - lost;
  });
  changePagesWidths(table, widths => widths.filter((_, at) => at < part.left || at > part.right));
  const row = rows[part.top];
  finishPagesTable(
    row.cells[Math.min(now.from.cellIndex < 0 ? 0 : now.from.cellIndex, row.cells.length - 1)] || table.rows[0].cells[0],
    part.right > part.left ? 'Columns deleted' : 'Column deleted'
  );
}
function deletePagesTable(table) {
  const line = document.createElement('p');
  line.append(document.createElement('br'));
  const next = table.nextElementSibling;
  if (!next && !table.previousElementSibling) table.after(line);
  const place = next || table.previousElementSibling || line;
  table.remove();
  pagesLastCell = null;
  finishPagesTable(place, 'Table deleted');
  showPagesTableTab();
}

/* ---------- joining and splitting boxes ---------- */
function mergePagesCells() {
  const now = readPagesTable();
  if (!now) return;
  const { part, cellOf, inside, rows } = now;
  if (inside.length < 2) return setStatus('Drag over the boxes you want to join first.');
  const heads = rows.filter(row => row.parentElement.tagName === 'THEAD').length;
  if (part.top < heads && part.bottom >= heads) return setStatus('A heading that repeats on every page cannot be joined with the rows under it.');
  const [first, ...others] = inside.map(cellOf);
  const words = others.filter(cell => cell.textContent.trim() || cell.querySelector('img'));
  words.forEach(cell => {
    if (first.textContent.trim() || first.querySelector('img')) first.append(document.createElement('br'));
    else first.replaceChildren();
    first.append(...cell.childNodes);
  });
  others.forEach(cell => cell.remove());
  first.colSpan = part.right - part.left + 1;
  first.rowSpan = part.bottom - part.top + 1;
  ['colspan', 'rowspan'].forEach(name => first.getAttribute(name) === '1' && first.removeAttribute(name));
  finishPagesTable(first, 'Boxes joined');
}
function splitPagesCell() {
  const now = readPagesTable();
  if (!now) return;
  const { rows, grid, box, from, cellOf } = now;
  if (box.across > 1 || box.down > 1) {
    const cell = cellOf(box);
    const fresh = [];
    for (let row = box.row; row < box.row + box.down; row += 1) {
      const before = row === box.row ? cell.nextElementSibling : pagesCellAfter(rows, grid, row, box.column);
      for (let column = 0; column < box.across; column += 1) if (row > box.row || column) fresh.push([rows[row], before, emptyPagesCell(cell)]);
    }
    cell.removeAttribute('colspan');
    cell.removeAttribute('rowspan');
    fresh.forEach(([row, before, made]) => row.insertBefore(made, before));
    finishPagesTable(cell, 'Box split again');
    return;
  }
  const across = makePagesField('Columns', '2');
  const down = makePagesField('Rows', '1');
  [across, down].forEach(({ input }) => Object.assign(input, { type: 'number', min: '1', max: '12' }));
  openPagesDialog({
    title: 'Split this box',
    content: [pagesRow(across.label, down.label)],
    action: 'Split',
    onAction: () => {
      const [wide, high] = [Number(across.input.value), Number(down.input.value)];
      if (![wide, high].every(value => Number.isInteger(value) && value >= 1 && value <= 12)) return 'Choose 1 to 12 rows and columns.';
      if (wide * high < 2) return 'Choose at least two rows or two columns.';
      return () => {
        cutPagesCell(from, wide, high);
        finishPagesTable(from, 'Box split');
      };
    }
  });
}
// A single box is cut by making every other box of its row and column larger.
function cutPagesCell(cell, wide, high) {
  const table = cell.closest('table');
  const rows = pagesOwnRows(table);
  const grid = pagesGridOf(rows);
  const box = grid.boxes.find(one => rows[one.row] === cell.parentElement && one.index === cell.cellIndex);
  const cells = grid.boxes.map(one => [one, rows[one.row].cells[one.index]]);
  cells.forEach(([one, other]) => {
    if (other === cell) return;
    if (one.column <= box.column && one.column + one.across > box.column) other.colSpan = one.across + wide - 1;
    if (one.row <= box.row && one.row + one.down > box.row) other.rowSpan = one.down + high - 1;
  });
  changePagesWidths(table, widths => widths.toSpliced(box.column, 1, ...Array(wide).fill(widths[box.column] / wide)));
  for (let at = 1; at < wide; at += 1) cell.after(emptyPagesCell(cell));
  let after = cell.parentElement;
  for (let at = 1; at < high; at += 1) {
    const row = document.createElement('tr');
    for (let column = 0; column < wide; column += 1) row.append(emptyPagesCell(cell));
    after.after(row);
    after = row;
  }
}

/* ---------- sorting ---------- */
function sortPagesTable() {
  const now = readPagesTable();
  if (!now) return;
  const { table, rows, grid, box } = now;
  if (grid.boxes.some(one => one.down > 1)) return setStatus('Split the boxes that are joined over several rows first. Then the table can be sorted.');
  const heads = rows.filter(row => row.parentElement.tagName === 'THEAD').length;
  const look = pagesTableLook(table);
  const wordsAt = (row, column) => {
    const found = grid.places[row][column];
    return found ? rows[row].cells[found.index].textContent.replace(/\u200b/g, '').trim() : '';
  };
  const hasHead = heads > 0 || look.parts.includes('head') || [...rows[0].cells].every(cell => pagesLooks.readNumber(cell.textContent) === null);
  const head = makePagesElement('input', {
    type: 'checkbox',
    checked: hasHead
  });
  const tick = makePagesElement('label', { className: 'pages-tick' });
  tick.append(head, 'The first row holds headings');
  const column = makePagesChoice('Sort by', [], '');
  const fill = () => {
    const value = column.select.value || String(box.column);
    column.select.replaceChildren(
      ...Array.from({ length: grid.columns }, (_, at) =>
        makePagesElement('option', {
          value: String(at),
          text: (head.checked && wordsAt(0, at)) || `Column ${at + 1}`
        })
      )
    );
    column.select.value = value;
  };
  fill();
  head.addEventListener('change', fill);
  const guess = () => {
    const lines = rows
      .slice(1)
      .map((_, at) => wordsAt(at + 1, Number(column.select.value)))
      .filter(Boolean);
    if (lines.length && lines.every(words => pagesLooks.readNumber(words) !== null)) return 'numbers';
    return lines.length &&
      lines.every(
        words =>
          /\d{4}/.test(words) &&
          pagesLooks.sortOrder([words, ''], { kind: 'dates' })[0] === 0 &&
          !Number.isNaN(Date.parse(words.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, '$3-$2-$1')))
      )
      ? 'dates'
      : 'words';
  };
  const kind = makePagesChoice('As', Object.entries({ words: 'Words', numbers: 'Numbers', dates: 'Dates' }), guess());
  column.select.addEventListener('change', () => (kind.select.value = guess()));
  const way = makePagesChoice(
    'Order',
    Object.entries({
      up: 'A to Z, small to large',
      down: 'Z to A, large to small'
    }),
    'up'
  );
  openPagesDialog({
    title: 'Sort the table',
    content: [tick, pagesRow(column.label, kind.label, way.label)],
    action: 'Sort',
    onAction: () => () => {
      const start = Math.max(heads, head.checked ? 1 : 0);
      const end = look.parts.includes('total') ? rows.length - 1 : rows.length;
      const part = rows.slice(start, end);
      const order = pagesLooks.sortOrder(
        part.map((_, at) => wordsAt(start + at, Number(column.select.value))),
        { kind: kind.select.value, down: way.select.value === 'down' }
      );
      const place = document.createComment('');
      part[0]?.before(place);
      place.replaceWith(...order.map(at => part[at]));
      finishPagesTable(now.from, 'Table sorted');
    }
  });
}

/* ---------- sums ---------- */
// Every sum is worked out again, so it follows the numbers it uses.
function refreshPagesSums() {
  const tables = new Set([...editor.querySelectorAll('.pages-sum[data-pages-formula]')].map(sum => pagesTableChain(sum.closest('table') || editor)[0]));
  for (const table of tables) {
    if (table === editor) continue;
    const rows = pagesTableRows(table);
    const grid = pagesGridOf(rows);
    const cellAt = (row, column) => {
      const box = grid.places[row]?.[column];
      // A joined box counts once, in its first place.
      return box && box.row === row && box.column === column ? rows[box.row].cells[box.index] : null;
    };
    const busy = new Set();
    const values = new Map();
    const answer = (sum, at) => {
      if (values.has(sum)) return values.get(sum);
      if (busy.has(sum)) throw new Error('These sums use each other.');
      busy.add(sum);
      const value = pagesLooks.work(sum.dataset.pagesFormula, {
        at,
        rows: grid.rows,
        columns: grid.columns,
        valueAt
      });
      busy.delete(sum);
      values.set(sum, value);
      return value;
    };
    const valueAt = (row, column) => {
      const cell = cellAt(row, column);
      if (!cell) return null;
      const sum = cell.querySelector('.pages-sum[data-pages-formula]');
      return sum ? answer(sum, { row, column }) : pagesLooks.readNumber(cell.textContent);
    };
    grid.boxes.forEach(box =>
      rows[box.row].cells[box.index]?.querySelectorAll('.pages-sum[data-pages-formula]').forEach(sum => {
        let words;
        try {
          words = pagesLooks.writeNumber(answer(sum, box), sum.dataset.pagesNumber);
          sum.title = sum.dataset.pagesFormula;
        } catch (error) {
          busy.clear();
          words = '!';
          sum.title = `${sum.dataset.pagesFormula}: ${error.message}`;
        }
        if (sum.textContent !== words) sum.textContent = words;
      })
    );
  }
}
function openPagesSum() {
  const now = readPagesTable();
  if (!now) return;
  const { rows, grid, box, from } = now;
  const old = from.querySelector('.pages-sum');
  const valueAt = (row, column) => {
    const place = grid.places[row]?.[column];
    return place && place.row === row && place.column === column ? pagesLooks.readNumber(rows[row].cells[place.index].textContent) : null;
  };
  const isBelow = box.row > 0 && valueAt(box.row - 1, box.column) !== null;
  const formula = makePagesField('Sum', old?.dataset.pagesFormula || `=SUM(${isBelow || !box.column ? 'ABOVE' : 'LEFT'})`);
  const known = makePagesChoice('Add', [['', 'Choose…'], ...pagesLooks.FUNCTIONS.map(name => [name, name])], '');
  known.select.addEventListener('change', () => {
    if (known.select.value) formula.input.value = `=${known.select.value}(${/\(([^()]*)\)/.exec(formula.input.value)?.[1] || 'ABOVE'})`;
    show();
  });
  const look = makePagesChoice(
    'Number',
    Object.entries(pagesLooks.NUMBERS).map(([id, [caption]]) => [id, caption]),
    old?.dataset.pagesNumber || 'plain'
  );
  const result = makePagesElement('p', { className: 'pages-sum-answer' });
  result.setAttribute('role', 'status');
  const read = () =>
    pagesLooks.work(formula.input.value.trim(), {
      at: box,
      rows: grid.rows,
      columns: grid.columns,
      valueAt
    });
  const show = () => {
    try {
      result.textContent = `Answer: ${pagesLooks.writeNumber(read(), look.select.value)}`;
    } catch (error) {
      result.textContent = error.message;
    }
  };
  openPagesDialog({
    title: `Sum in box ${pagesLooks.letters(box.column)}${box.row + 1}`,
    content: [
      makePagesElement('p', {
        text: 'ABOVE, BELOW, LEFT and RIGHT are the numbers beside this box. A1 is the first box, B1 the one next to it.'
      }),
      formula.label,
      pagesRow(known.label, look.label),
      result
    ],
    action: old ? 'Save' : 'Put it in',
    onAction: () => {
      try {
        read();
      } catch (error) {
        return error.message;
      }
      return () => {
        const sum = makePagesElement('span', {
          className: 'pages-sum',
          text: '0'
        });
        sum.setAttribute('data-pages-formula', formula.input.value.trim());
        sum.setAttribute('data-pages-number', look.select.value);
        if (old) old.replaceWith(sum);
        else if (from.textContent.trim()) from.append(' ', sum);
        else from.replaceChildren(sum);
        finishPagesTable(from, 'The sum follows the numbers when they change');
      };
    }
  }).addEventListener('input', show);
  show();
  formula.input.focus();
}

/* ---------- looks ---------- */
function setPagesTableLook(change) {
  const now = readPagesTable();
  if (!now) return;
  const { table } = now;
  const look = { ...pagesTableLook(table), ...change };
  table.setAttribute('data-pages-table', look.style);
  table.setAttribute('data-pages-hue', look.hue);
  if (look.parts.length) table.setAttribute('data-pages-parts', look.parts.join(' '));
  else table.removeAttribute('data-pages-parts');
  finishPagesTable(now.from);
  renderToolbar();
}
function openPagesTableStyles() {
  const now = readPagesTable();
  if (!now) return;
  let look = pagesTableLook(now.table);
  const styles = makePagesElement('div', { className: 'pages-table-styles' });
  const hues = makePagesElement('div', { className: 'pages-table-hues' });
  const ticks = makePagesElement('div', { className: 'pages-ticks' });
  const sample = given => {
    const table = makePagesElement('table', {
      className: 'pages-table-sample'
    });
    for (let row = 0; row < 4; row += 1) {
      const line = table.insertRow();
      for (let column = 0; column < 3; column += 1) {
        const { borders, fill, ink, bold } = pagesLooks.cellLook(given, {
          row,
          column,
          rows: 4,
          columns: 3
        });
        const cell = line.insertCell();
        const mark = makePagesElement('i', {});
        mark.style.background = ink ? `#${ink}` : '#77777f';
        mark.style.height = bold ? '3px' : '2px';
        cell.append(mark);
        cell.style.background = fill ? `#${fill}` : '#fff';
        Object.entries({
          t: 'Top',
          b: 'Bottom',
          l: 'Left',
          r: 'Right'
        }).forEach(
          ([side, name]) => (cell.style[`border${name}`] = borders[side] ? `${borders[side].width}px solid #${borders[side].colour}` : '1px solid transparent')
        );
      }
    }
    return table;
  };
  const draw = () => {
    styles.replaceChildren(
      ...Object.entries(pagesLooks.TABLE_STYLES).map(([style, caption]) => {
        const button = makePagesElement('button', { type: 'button' });
        button.setAttribute('aria-pressed', String(look.style === style));
        button.append(sample({ ...look, style }), makePagesElement('span', { text: caption }));
        button.addEventListener('click', () => {
          look = { ...look, style };
          draw();
        });
        return button;
      })
    );
    hues.replaceChildren(
      ...Object.entries(pagesLooks.HUES).map(([hue, [caption, strong]]) => {
        const button = makePagesElement('button', {
          type: 'button',
          title: caption
        });
        button.setAttribute('aria-label', caption);
        button.setAttribute('aria-pressed', String(look.hue === hue));
        button.style.background = `#${strong}`;
        button.addEventListener('click', () => {
          look = { ...look, hue };
          draw();
        });
        return button;
      })
    );
  };
  Object.entries(pagesLooks.PARTS).forEach(([part, caption]) => {
    const label = makePagesElement('label', { className: 'pages-tick' });
    const box = makePagesElement('input', {
      type: 'checkbox',
      checked: look.parts.includes(part)
    });
    box.addEventListener('change', () => {
      look = {
        ...look,
        parts: Object.keys(pagesLooks.PARTS).filter(one => (one === part ? box.checked : look.parts.includes(one)))
      };
      draw();
    });
    label.append(box, caption);
    ticks.append(label);
  });
  draw();
  openPagesDialog({
    title: 'Table styles',
    content: [ticks, hues, styles],
    action: 'Use this style',
    onAction: () => () => setPagesTableLook(look)
  }).classList.add('is-wide');
}
function shadePagesCells(colour) {
  const now = readPagesTable();
  if (!now) return;
  now.inside.map(now.cellOf).forEach(cell => (colour ? cell.setAttribute('data-pages-shade', colour) : cell.removeAttribute('data-pages-shade')));
  refreshPagesLooks();
  finishPagesTable(now.from, colour ? 'Boxes coloured' : 'Colour taken away');
}
function alignPagesCells(align) {
  const now = readPagesTable();
  if (!now) return;
  now.inside.map(now.cellOf).forEach(cell => {
    cell.style.textAlign = align;
    cell.querySelectorAll('p').forEach(line => (line.style.textAlign = ''));
  });
  finishPagesTable(now.from);
}
// The rows up to the cursor go to the top of every page the table reaches.
function repeatPagesHeading() {
  const now = readPagesTable();
  if (!now) return;
  const { table, rows, part, grid } = now;
  const head = table.tHead;
  if (head) {
    pagesBodyOf(table).prepend(...head.rows);
    head.remove();
    finishPagesTable(now.from, 'The heading is only on the first page');
  } else {
    if (part.bottom >= rows.length - 1) return setStatus('A heading needs at least one row under it.');
    const last = pagesLooks.rowGroups(grid).find(([, to]) => to >= part.bottom)[1];
    if (part.bottom > 4 || last >= rows.length - 1) return setStatus('Click in the first row first. That row will be repeated.');
    const fresh = document.createElement('thead');
    fresh.append(...rows.slice(0, last + 1));
    table.prepend(fresh);
    finishPagesTable(now.from, 'The heading is now on every page this table reaches');
  }
  renderToolbar();
}
function evenPagesColumns() {
  const now = readPagesTable();
  if (!now) return;
  now.table.setAttribute('data-pages-columns', pagesLooks.writeColumns(Array(now.grid.columns).fill(1)));
  finishPagesTable(now.from, 'All columns are the same width');
}
function fitPagesColumns() {
  const now = readPagesTable();
  if (!now) return;
  now.table.removeAttribute('data-pages-columns');
  finishPagesTable(now.from, 'Columns follow their words');
}

/* ---------- dragging the line between two columns ---------- */
function pagesColumnEdge(event) {
  const cell = pagesCellAt(event.target);
  if (!cell || event.buttons) return null;
  const box = cell.getBoundingClientRect();
  if (box.right - event.clientX < 5 && cell.nextElementSibling) return { cell, right: true };
  return event.clientX - box.left < 4 && cell.previousElementSibling ? { cell: cell.previousElementSibling, right: true } : null;
}
function dragPagesColumn(event) {
  const edge =
    event.button === 0 &&
    pagesColumnEdge({
      target: event.target,
      clientX: event.clientX,
      buttons: 0
    });
  if (!edge) return;
  event.preventDefault();
  const table = edge.cell.closest('table');
  const rows = pagesTableRows(table);
  const grid = pagesGridOf(rows);
  const box = grid.boxes.find(one => rows[one.row] === edge.cell.parentElement && one.index === edge.cell.cellIndex);
  const at = box.column + box.across - 1;
  if (at >= grid.columns - 1) return;
  const widths = measurePagesColumns(table);
  if (widths.length !== grid.columns) return;
  const whole = table.getBoundingClientRect().width;
  const chain = pagesTableChain(table);
  const from = event.clientX;
  const least = whole * 0.03;
  const move = moved => {
    const step = Math.max(least - widths[at], Math.min(widths[at + 1] - least, moved.clientX - from));
    const next = widths.with(at, widths[at] + step).with(at + 1, widths[at + 1] - step);
    chain[0].setAttribute('data-pages-columns', pagesLooks.writeColumns(next));
    chain.forEach(part => {
      part.setAttribute('data-pages-columns', chain[0].getAttribute('data-pages-columns'));
      setPagesColumnWidths(part);
    });
  };
  const end = () => {
    document.removeEventListener('pointermove', move);
    chain.slice(1).forEach(part => part.removeAttribute('data-pages-columns'));
    finishPagesFormattingChange();
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', end, { once: true });
}

/* ---------- the Table tab ---------- */
function addPagesTableRibbon(toolbar) {
  const cell = pagesCaretCell();
  const table = cell && pagesTableChain(cell.closest('table'))[0];
  const look = table ? pagesTableLook(table) : { parts: [] };
  const large = (group, icon, caption, action, more = {}) => pagesTool(group, { icon, caption, size: 'large', action, ...more });
  const styles = ribbonGroup(toolbar, 'Style');
  large(styles, 'styleSet', 'Table styles', openPagesTableStyles, {
    hint: 'Lines, colours, stripes and a heading'
  });
  const parts = pagesToolStack(styles, 'pages-tool-stack');
  Object.entries(pagesLooks.PARTS)
    .slice(0, 3)
    .forEach(([part, caption]) =>
      pagesTool(parts, {
        icon: { head: 'tableHead', total: 'tableTotal', bands: 'tableBands' }[part],
        caption,
        size: 'small',
        pressed: look.parts.includes(part),
        action: () =>
          setPagesTableLook({
            parts: Object.keys(pagesLooks.PARTS).filter(one => (one === part) !== look.parts.includes(one))
          })
      })
    );
  large(styles, 'fill', 'Colour', button => openPagesColourMenu(button, 'Colour of the boxes', shadePagesCells), {
    menu: true,
    hint: 'Colour the chosen boxes'
  });

  const rows = ribbonGroup(toolbar, 'Rows & columns');
  [
    ['rowAbove', 'Row above', () => addPagesRow(false)],
    ['rowBelow', 'Row below', () => addPagesRow(true)],
    ['columnLeft', 'Column left', () => addPagesColumn(false)],
    ['columnRight', 'Column right', () => addPagesColumn(true)]
  ].forEach(([icon, caption, action]) => large(rows, icon, caption, action));
  large(
    rows,
    'tableDelete',
    'Delete',
    button =>
      openPagesMenu(
        button,
        'Delete',
        [
          { caption: 'Rows', pick: deletePagesRows },
          { caption: 'Columns', pick: deletePagesColumns },
          {
            caption: 'The whole table',
            pick: () => {
              const now = readPagesTable();
              if (now) deletePagesTable(now.table);
            }
          }
        ],
        'pages-menu-setup'
      ),
    { menu: true }
  );

  const boxes = ribbonGroup(toolbar, 'Boxes');
  large(boxes, 'mergeCells', 'Join', mergePagesCells, {
    hint: 'Make one box of the chosen boxes'
  });
  large(boxes, 'splitCells', 'Split', splitPagesCell, {
    hint: 'Make several boxes of this one'
  });
  const align = pagesToolStack(boxes, 'pages-tool-stack');
  [
    ['alignLeft', 'Left', 'left'],
    ['alignCentre', 'Middle', 'center'],
    ['alignRight', 'Right', 'right']
  ].forEach(([icon, caption, value]) =>
    pagesTool(align, {
      icon,
      caption,
      hint: `Words in the chosen boxes: ${caption.toLowerCase()}`,
      size: 'small',
      action: () => alignPagesCells(value)
    })
  );

  const widths = pagesToolStack(ribbonGroup(toolbar, 'Widths'), 'pages-tool-stack');
  pagesTool(widths, {
    icon: 'evenColumns',
    caption: 'Even columns',
    hint: 'Give every column the same width. You can also drag the line between two columns',
    size: 'small',
    action: evenPagesColumns
  });
  pagesTool(widths, {
    icon: 'fitColumns',
    caption: 'Fit the words',
    size: 'small',
    action: fitPagesColumns
  });

  const data = ribbonGroup(toolbar, 'Data');
  large(data, 'sort', 'Sort table', sortPagesTable, {
    hint: 'Put the rows in order by one column'
  });
  large(data, 'sum', 'Sum', openPagesSum, {
    hint: 'Add up, average or work out something from other boxes'
  });
  large(data, 'repeatHead', 'Repeat heading', repeatPagesHeading, {
    pressed: Boolean(table?.tHead),
    hint: 'Show the first row again on every page the table reaches'
  });
}

// The tab is there only while the cursor is in a table.
function showPagesTableTab() {
  const wanted = Boolean(pagesCellAt(window.getSelection()?.anchorNode));
  const tabs = ribbonTabs.pages;
  const has = tabs.includes('table');
  if (wanted === has) return;
  if (wanted) tabs.splice(tabs.indexOf('view') + 1, 0, 'table');
  else {
    tabs.splice(tabs.indexOf('table'), 1);
    if (state.ribbonTab === 'table') {
      state.ribbonTab = 'home';
      renderToolbar();
      return;
    }
  }
  if (state.app === 'pages' && state.view === 'workspace') renderRibbonTabs();
}

function arrangePagesTables() {
  if (launchAppId !== 'pages') return;
  document.addEventListener('selectionchange', () => {
    const { anchorNode, focusNode } = window.getSelection() || {};
    if (!anchorNode || !editor.contains(anchorNode)) return;
    const [from, to] = [pagesCellAt(anchorNode), pagesCellAt(focusNode)];
    pagesLastCell = from;
    showPagesTableTab();
    editor.querySelectorAll('[data-pages-chosen]').forEach(cell => cell.removeAttribute('data-pages-chosen'));
    if (!from || !to || from === to || from.closest('table') !== to.closest('table')) return;
    const rows = [...from.closest('table').rows];
    const grid = pagesGridOf(rows);
    const boxOf = cell => grid.boxes.find(box => rows[box.row] === cell.parentElement && box.index === cell.cellIndex);
    const [a, b] = [boxOf(from), boxOf(to)];
    const part = pagesPartBetween(grid, a, b);
    grid.boxes.forEach(box => {
      if (box.row >= part.top && box.row <= part.bottom && box.column >= part.left && box.column <= part.right)
        rows[box.row].cells[box.index].setAttribute('data-pages-chosen', '');
    });
  });
  editor.addEventListener('pointermove', event => {
    const isEdge = Boolean(pagesColumnEdge(event));
    if (editor.classList.contains('is-on-edge') !== isEdge) editor.classList.toggle('is-on-edge', isEdge);
  });
  editor.addEventListener('pointerdown', dragPagesColumn);
  editor.addEventListener('dblclick', event => {
    if (event.target.closest?.('.pages-sum')) openPagesSum();
  });
}
