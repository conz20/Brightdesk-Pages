// Sections, columns, text boxes and the place of pictures: what a document may hold, and which lines share a page.
// Everything is kept in the document itself, so AutoSave, recovery and Undo cover it.
(() => {
  'use strict';

  const WRAPS = ['left', 'center', 'right'];
  const FILLS = ['none', 'grey', 'blue', 'green', 'yellow'];
  const ALLOWED = {
    HR: {
      'data-pages-section': ['start', 'next', 'continuous'],
      'data-pages-columns': ['1', '2', '3'],
      'data-pages-turn': ['portrait', 'landscape'],
      'data-pages-column-break': ['true']
    },
    IMG: { 'data-pages-wrap': WRAPS },
    DIV: {
      class: ['pages-text-box'],
      'data-pages-wrap': WRAPS,
      'data-pages-fill': FILLS
    }
  };
  // The width of a text box or picture, as a part of the space between the margins.
  const WIDTH = /^width:\s*(\d{2,3})%;?$/;

  function isLayoutAttribute(tag, name, value) {
    if (name === 'style') return tag === 'DIV' && Number(WIDTH.exec(value)?.[1]) >= 15 && Number(WIDTH.exec(value)[1]) <= 100;
    return Boolean(ALLOWED[tag]?.[name]?.includes(value));
  }

  // What a section mark says about the text after it.
  function readSection(mark) {
    const columns = Number(mark.columns);
    return {
      kind: ['start', 'next', 'continuous'].includes(mark.kind) ? mark.kind : 'next',
      columns: [1, 2, 3].includes(columns) ? columns : 1,
      turn: ['portrait', 'landscape'].includes(mark.turn) ? mark.turn : ''
    };
  }

  // Where the page that starts at `from` has to end at the latest, and how it is laid out.
  // Text in one column may share a page with text in two or three; two and three cannot share one.
  function pageRange(items, from) {
    const turn = items[from].section?.turn || '';
    let columns = 1;
    let to = from;
    while (to < items.length) {
      const item = items[to];
      const own = item.section?.columns || 1;
      if (to > from && (item.pageBreakBefore || (item.section?.turn || '') !== turn || (own > 1 && columns > 1 && own !== columns))) break;
      if (own > 1) columns = own;
      to += 1;
    }
    return { to, turn, columns };
  }

  // Fills pages one by one. `fits(from, to, page)` looks at the real layout; more lines never need less room.
  function fillPages(items, fits) {
    const pages = [];
    let from = 0;
    while (from < items.length) {
      const range = pageRange(items, from);
      let low = from + 1;
      let high = range.to;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (fits(from, middle, range)) low = middle;
        else high = middle - 1;
      }
      // Headings go to the next page together with the text under them, unless they do not fit on a page together.
      if (low < range.to) {
        let first = low;
        while (first > from && items[first - 1].keepWithNext) first -= 1;
        if (first > from && first < low && fits(first, low + 1, pageRange(items, first))) low = first;
      }
      const used = Array.from({ length: low - from }, (_, at) => from + at);
      const columns = Math.max(1, ...used.map(at => items[at].section?.columns || 1));
      pages.push({ items: used, columns, turn: range.turn });
      from = low;
    }
    return pages;
  }

  // For formats without sections: a new page stays a new page, and a text box becomes its own lines.
  function flatten(blocks) {
    return blocks.flatMap(block => {
      if (block.type === 'section') return block.kind === 'next' ? [{ type: 'break' }] : [];
      if (block.type === 'columnBreak') return [];
      if (block.type === 'box') return flatten(block.blocks);
      return [block];
    });
  }

  const api = {
    WRAPS,
    FILLS,
    isLayoutAttribute,
    readSection,
    pageRange,
    fillPages,
    flatten
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPagesSections = api;
})();
