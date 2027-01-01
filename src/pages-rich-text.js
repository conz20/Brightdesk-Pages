// Reads the page as plain parts (headings, lines, lists, tables, pictures) for saving in other formats.
// Deleted words and comments are left out, and added words are kept, so the file holds the finished text.
window.BrightdeskPagesRichText = (() => {
  'use strict';

  const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, hr, div, section, figure';
  const hex = value => {
    const parts = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(value || '');
    if (!parts || parts[4] === '0') return '';
    return `#${parts
      .slice(1, 4)
      .map(part => Number(part).toString(16).padStart(2, '0'))
      .join('')}`;
  };
  const points = value => {
    const size = parseFloat(value);
    if (!size) return 0;
    if (value.endsWith('pt')) return size;
    return value.endsWith('px') ? Math.round(size * 7.5) / 10 : 0;
  };

  function styleOf(element, style) {
    const tag = element.tagName;
    const own = element.style;
    const next = { ...style };
    if (tag === 'B' || tag === 'STRONG' || own.fontWeight === 'bold' || Number(own.fontWeight) >= 600) next.bold = true;
    if (own.fontWeight === 'normal' || own.fontWeight === '400') delete next.bold;
    if (tag === 'I' || tag === 'EM' || own.fontStyle === 'italic') next.italic = true;
    const lines = own.textDecorationLine || own.textDecoration;
    if (tag === 'U' || lines.includes('underline')) next.underline = true;
    if (['S', 'STRIKE'].includes(tag) || lines.includes('line-through')) next.strike = true;
    if (tag === 'SUP' || own.verticalAlign === 'super') next.raised = 'super';
    if (tag === 'SUB' || own.verticalAlign === 'sub') next.raised = 'sub';
    if (own.color || element.getAttribute('color')) next.color = hex(getComputedStyle(element).color);
    if (own.backgroundColor || tag === 'MARK') next.highlight = hex(getComputedStyle(element).backgroundColor);
    if (points(own.fontSize)) next.size = points(own.fontSize);
    if (element.hasAttribute('data-pages-effect')) next.effect = element.getAttribute('data-pages-effect');
    if (own.letterSpacing) next.spread = parseFloat(own.letterSpacing) || 0;
    // In Word the style itself carries the look. Other formats get it on the words.
    const named = !review && /^pages-own-([a-z0-9]+)$/.exec(element.className)?.[1];
    const look = named && window.BrightdeskPagesOwnStyle?.(named);
    if (look) Object.assign(next, { bold: look.bold, italic: look.italic, underline: look.underline, color: look.colour, size: look.size, font: look.font });
    const font = own.fontFamily || element.getAttribute('face');
    if (font) next.font = font.split(',')[0].replace(/["']/g, '').trim();
    if (tag === 'A' && element.getAttribute('href')) next.link = element.getAttribute('href');
    return Object.fromEntries(Object.entries(next).filter(([, value]) => value));
  }

  // Set while a Word file is read: it can hold the comments and tracked changes too.
  let review = null;

  // An equation goes along as words, so Word can make a real equation of it.
  function equationOf(node) {
    const object = window.BrightdeskPagesObjects.read(node.getAttribute('data-pages-object'));
    return object?.kind === 'equation' ? { equation: object.words } : {};
  }

  function runsOf(node, style, runs) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.data
        .replace(/[\n\r\t ]+/g, ' ')
        .replaceAll('\u00a0', ' ')
        .replaceAll('\u200b', '');
      if (text) runs.push({ text, ...style });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.matches('.pages-footnote')) {
      runs.push({ footnote: node.dataset.note || '', ...(style.comments ? { comments: style.comments } : {}) });
      return;
    }
    if (node.matches('.pages-tab')) {
      runs.push({ text: '\t', ...style });
      return;
    }
    if (node.matches('.pages-field')) {
      const { pagesField: kind, pagesHint: hint, pagesChoices: choices } = node.dataset;
      const field = {
        kind,
        ...(hint ? { hint } : {}),
        ...(choices ? { choices: choices.split('|') } : {}),
        ...(node.hasAttribute('data-pages-empty') ? { empty: true } : {})
      };
      runs.push({ text: node.textContent, ...style, field });
      return;
    }
    // Only Word files have a place for these marks.
    const name = review && node.matches('.pages-bookmark') ? node.id.replace('pages-bookmark-', '') : '';
    if (name) runs.push({ text: '', mark: { kind: 'bookmark', name } });
    if (node.matches('.pages-ref[data-pages-ref="page"]')) style = { ...style, page: true };
    if (review) style = review(node, style);
    else if (node.tagName === 'DEL') return;
    if (node.tagName === 'BR') runs.push({ text: '\n', ...style });
    else if (node.tagName === 'IMG')
      runs.push({
        picture: {
          data: bakePagesPicture(node),
          alt: node.alt,
          width: node.offsetWidth,
          height: node.offsetHeight,
          ...(node.getAttribute('data-pages-wrap') ? { wrap: node.getAttribute('data-pages-wrap') } : {}),
          ...equationOf(node)
        }
      });
    else node.childNodes.forEach(child => runsOf(child, styleOf(node, style), runs));
    if (name) runs.push({ text: '', mark: { kind: 'bookmarkEnd', name } });
    if (review && node.matches('.pages-index-mark'))
      runs.push({ text: '', mark: { kind: 'entry', entry: node.getAttribute('data-pages-entry') || node.textContent } });
  }
  function line(nodes, more, style = {}) {
    const runs = [];
    nodes.forEach(node => runsOf(node, style, runs));
    // The browser keeps an empty line open with a break that nobody typed.
    if (runs.at(-1)?.text === '\n') runs.pop();
    return { type: 'p', ...more, runs };
  }
  function lookOf(element) {
    const look = /^pages-doc-(title|subtitle)$/.exec(element.className)?.[1];
    const own = /^pages-own-([a-z0-9]+)$/.exec(element.className)?.[1];
    return look ? { look } : own ? { own } : ['pages-doc-no-spacing', 'pages-index-letter', 'pages-index-entry', 'pages-index-below', 'pages-figure-entry'].includes(element.className) ? { tight: true } : {};
  }
  // The line height and the gaps that the paragraph itself has. Only Word files take them.
  function spacingOf({ style }) {
    const gap = value => (/px$/.test(value || '') ? parseFloat(value) : undefined);
    const before = gap(style?.marginTop);
    const after = gap(style?.marginBottom);
    const spacing = {
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
      ...(style?.lineHeight ? { line: style.lineHeight } : {})
    };
    return Object.keys(spacing).length ? { spacing } : {};
  }
  // A place that something points at, and where the Tab key stops.
  function marksOf(element) {
    const tabs = element.getAttribute?.('data-pages-tabs');
    const indent = element.className === 'pages-index-below' ? 24 : Math.min(1200, Math.round(parseFloat(element.style?.marginLeft) || 0));
    return {
      ...spacingOf(element),
      ...(/^pages-(heading|caption)-/.test(element.id) ? { anchor: element.id } : {}),
      ...(tabs ? { tabs } : {}),
      ...(element.getAttribute?.('data-pages-border') ? { border: element.getAttribute('data-pages-border') } : {}),
      ...(element.getAttribute?.('data-pages-shade') ? { shade: element.getAttribute('data-pages-shade') } : {}),
      ...(indent >= 1 && element.tagName !== 'LI' ? { indent } : {})
    };
  }
  const alignOf = element =>
    ['center', 'right', 'justify'].includes(getComputedStyle(element).textAlign) ? { align: getComputedStyle(element).textAlign } : {};

  function read(parent, blocks, more = {}) {
    let loose = [];
    const finish = () => {
      if (loose.some(node => node.textContent.trim() || node.nodeName === 'IMG' || node.querySelector?.('img')))
        blocks.push(line(loose, { ...more, ...alignOf(parent) }, styleOf(parent, {})));
      loose = [];
    };
    for (const node of parent.childNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE || !node.matches(BLOCKS)) {
        if (node.nodeType === Node.ELEMENT_NODE && node.matches('.pages-page-break')) {
          finish();
          blocks.push({ type: 'break' });
        } else if (node.nodeType !== Node.COMMENT_NODE) loose.push(node);
        continue;
      }
      finish();
      const tag = node.tagName;
      if (node.classList.contains('pages-page-break')) blocks.push({ type: 'break' });
      else if (node.hasAttribute('data-pages-section')) {
        const { pagesSection: kind, pagesColumns: columns, pagesTurn: turn } = node.dataset;
        blocks.push({ type: 'section', ...window.BrightdeskPagesSections.readSection({ kind, columns, turn }) });
      } else if (node.hasAttribute('data-pages-column-break')) blocks.push({ type: 'columnBreak' });
      else if (node.getAttribute('data-pages-page-break') === 'true') blocks.push({ type: 'break' });
      else if (tag === 'HR') blocks.push({ type: 'line' });
      else if (node.classList.contains('pages-text-box')) {
        const inside = [];
        read(node, inside);
        blocks.push({
          type: 'box',
          wrap: node.dataset.pagesWrap || 'left',
          fill: node.dataset.pagesFill || 'none',
          width: parseInt(node.style.width, 10) || 40,
          blocks: inside
        });
      } else if (tag === 'UL' || tag === 'OL') readList(node, blocks, 0);
      else if (tag === 'TABLE' && node.hasAttribute('data-pages-more')) continue;
      else if (tag === 'TABLE')
        blocks.push({
          type: 'table',
          ...(node.dataset.pagesLabels ? { labels: node.dataset.pagesLabels } : {}),
          ...readTable(node)
        });
      else if (/^H[1-6]$/.test(tag))
        blocks.push(line([...node.childNodes], { type: tag.toLowerCase(), ...marksOf(node), ...alignOf(node) }, styleOf(node, {})));
      else if (node.querySelector(BLOCKS)) read(node, blocks, tag === 'BLOCKQUOTE' ? { type: 'quote' } : more);
      else
        blocks.push(
          line(
            [...node.childNodes],
            {
              ...more,
              ...(tag === 'BLOCKQUOTE' ? { type: 'quote' } : {}),
              ...lookOf(node),
              ...marksOf(node),
              ...alignOf(node)
            },
            styleOf(node, {})
          )
        );
    }
    finish();
  }
  // Every row gets all its places. A place that a joined box covers is empty in "rows" and null in "spans".
  function readTable(table) {
    const rows = table.hasAttribute('data-pages-labels') ? [...table.rows] : pagesTableRows(table);
    const grid = pagesLooks.gridOf(rows.map(row => [...row.cells].map(cell => ({ across: cell.colSpan, down: cell.rowSpan }))));
    const attribute = name => table.getAttribute(name);
    const spans = grid.places.map((line, row) =>
      Array.from({ length: grid.columns }, (_, column) => {
        const box = line[column];
        if (!box) return {};
        if (box.row !== row || box.column !== column) return null;
        const shade = rows[row].cells[box.index].getAttribute('data-pages-shade');
        return { ...(box.across > 1 ? { across: box.across } : {}), ...(box.down > 1 ? { down: box.down } : {}), ...(shade ? { shade } : {}) };
      })
    );
    return {
      ...(attribute('data-pages-table') || attribute('data-pages-parts')
        ? {
            look: {
              style: attribute('data-pages-table') || 'grid',
              parts: pagesLooks.readParts(attribute('data-pages-parts')) || [],
              hue: attribute('data-pages-hue') || 'blue'
            }
          }
        : {}),
      ...(attribute('data-pages-columns') ? { columns: pagesLooks.readColumns(attribute('data-pages-columns')) } : {}),
      ...(pagesLooks.readRoom(attribute('data-pages-room')) ? { room: pagesLooks.readRoom(attribute('data-pages-room')) } : {}),
      ...(table.tHead ? { heads: rows.filter(row => row.parentElement.tagName === 'THEAD').length } : {}),
      spans,
      rows: spans.map((line, row) =>
        line.map((span, column) => {
          const box = grid.places[row][column];
          const inside = [];
          if (!span || !box) return inside;
          const cell = rows[row].cells[box.index];
          read(cell, inside);
          if (cell.tagName === 'TH') inside.forEach(part => part.runs?.forEach(run => Object.assign(run, { bold: true })));
          return inside;
        })
      )
    };
  }
  function readList(list, blocks, level, scheme = list.getAttribute('data-pages-levels') || '', above = []) {
    const kind = list.tagName === 'OL' ? 'numbers' : 'bullets';
    let count = 0;
    const path = () => [...above, Math.max(1, count)];
    for (const item of list.children) {
      if (item.matches('ul, ol')) readList(item, blocks, level + 1, scheme, path());
      if (item.tagName !== 'LI') continue;
      count += 1;
      const label = scheme && kind === 'numbers' ? { scheme, label: window.BrightdeskPagesExtras.levelLabel(scheme, path()) } : {};
      const inside = [...item.childNodes];
      blocks.push(
        line(
          inside.filter(node => !node.matches?.('ul, ol')),
          { list: kind, level, ...label, ...spacingOf(item) }
        )
      );
      inside.filter(node => node.matches?.('ul, ol')).forEach(node => readList(node, blocks, level + 1, scheme, path()));
    }
  }

  return Object.freeze({
    read(element, { withReview = false } = {}) {
      const blocks = [];
      const marks = window.BrightdeskPagesReview;
      review = withReview
        ? (node, style) => {
            const comment = node.tagName === 'SPAN' ? marks.readComment(node.getAttribute('data-pages-comment')) : null;
            const next = { ...style };
            if (comment) next.comments = [...(style.comments || []), comment];
            if (node.tagName === 'INS' || node.tagName === 'DEL') next.change = marks.changeOf(node);
            return next;
          }
        : null;
      try {
        read(element, blocks);
      } finally {
        review = null;
      }
      return blocks;
    }
  });
})();
