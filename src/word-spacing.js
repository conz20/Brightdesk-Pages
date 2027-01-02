'use strict';

// Carries the line height, the gaps between paragraphs and the text size of a Word file into Pages and back.

const { createFontResolver, inAttribute, wordFontStyle } = require('./word-fonts');

const MARK = 'brightdesk-word-spacing-';
const TWIPS_PER_PIXEL = 15;
const SINGLE = 240;
const MAX_GAP = 200;
const MAX_STYLE_DEPTH = 30;
const LOOK_AHEAD = 200;
const WORD_POINTS = 10;
// The line spacings in the Pages menu. They mean the same number in Word.
const MENU = new Set(['1', '1.15', '1.5', '2']);

// How high one line of a font is, next to its size. Word's single spacing is this height; a web page's is the size.
const LINE_HEIGHTS = new Map(
  Object.entries({
    'times new roman': 1.149,
    'liberation serif': 1.149,
    arial: 1.149,
    'liberation sans': 1.149,
    helvetica: 1.149,
    'courier new': 1.133,
    'liberation mono': 1.133,
    calibri: 1.221,
    carlito: 1.221,
    cambria: 1.172,
    caladea: 1.172,
    georgia: 1.136,
    verdana: 1.215,
    tahoma: 1.207
  })
);
const USUAL_LINE_HEIGHT = 1.17;

const lineHeightOf = font => LINE_HEIGHTS.get(String(font || '').toLowerCase()) ?? USUAL_LINE_HEIGHT;
const rounded = (value, places) => String(Number(value.toFixed(places)));
const within = (value, low, high) => Math.min(high, Math.max(low, value));
const lettersOf = text => String(text || '').replace(/\s+/g, '');

function wordsOf(item) {
  if (item?.type === 'text') return item.value || '';
  return (item?.children || []).map(wordsOf).join('');
}

function createSpacing(model) {
  const { styles = [], defaults = {} } = model;
  const fonts = createFontResolver(model);
  const byId = new Map(styles.map(style => [`${style.type} ${style.styleId}`, style]));
  const normal = styles.find(style => style.type === 'paragraph' && style.default)?.styleId;
  const fromStyle = (type, id) => {
    const steps = [];
    for (let style = byId.get(`${type} ${id}`); style && steps.length < MAX_STYLE_DEPTH; style = byId.get(`${type} ${style.basedOn}`)) {
      const { spacing, contextualSpacing } = style.paragraphProperties || {};
      steps.unshift({ ...spacing, ...(contextualSpacing === undefined ? {} : { together: contextualSpacing }) });
    }
    return Object.assign({}, ...steps);
  };
  const styleIdOf = paragraph => {
    const id = paragraph?.paragraphProperties?.styleId;
    return byId.has(`paragraph ${id}`) ? id : normal;
  };
  const spacingOf = (paragraph, tableStyle) => {
    const { spacing, contextualSpacing } = paragraph.paragraphProperties || {};
    return {
      ...defaults.paragraphProperties?.spacing,
      ...fromStyle('table', tableStyle),
      ...fromStyle('paragraph', styleIdOf(paragraph)),
      ...spacing,
      ...(contextualSpacing === undefined ? {} : { together: contextualSpacing })
    };
  };

  return (paragraph, before, after, tableStyle) => {
    const spacing = spacingOf(paragraph, tableStyle);
    const run = (paragraph.inlines || []).find(inline => inline.kind === 'run' && (inline.items || []).some(item => item.kind === 'text' && item.text.trim()));
    const look = fonts.resolve(
      paragraph.paragraphProperties?.styleId,
      run?.properties?.styleId,
      fonts.lookOf(run?.properties),
      tableStyle
    );
    const points = within(look.points || WORD_POINTS, 1, 400);
    const single = lineHeightOf(look.font);
    // Some styles leave out the gap between two paragraphs of the same style, as in most lists.
    const sameStyle = other => spacing.together && other?.kind === 'paragraph' && styleIdOf(other) === styleIdOf(paragraph);
    const gap = (twips, other) => rounded(sameStyle(other) ? 0 : within((twips || 0) / TWIPS_PER_PIXEL, 0, MAX_GAP), 2);
    let line = single;
    if (spacing.line > 0) {
      const pixels = spacing.line / TWIPS_PER_PIXEL;
      if (spacing.lineRule === 'exact') line = `${rounded(within(pixels, 1, MAX_GAP), 2)}px`;
      else if (spacing.lineRule === 'atLeast') line = pixels > single * points * (4 / 3) ? `${rounded(within(pixels, 1, MAX_GAP), 2)}px` : single;
      else line = within((spacing.line / SINGLE) * single, 0.5, 5);
    }
    return [
      // The font of the words, so an empty part of a line is not higher than its letters.
      wordFontStyle({ font: look.font, points: look.points && Math.round(points * 2) / 2 }),
      `line-height: ${typeof line === 'number' ? notInMenu(rounded(line, 3)) : line}`,
      `margin-top: ${gap(spacing.before, before)}px`,
      `margin-bottom: ${gap(spacing.after, after)}px`
    ]
      .filter(Boolean)
      .join('; ');
  };
}

// A height worked out from a font must not be taken for a number somebody chose in the menu.
const notInMenu = height => (MENU.has(height) ? `${height}${height.includes('.') ? '' : '.00'}1` : height);

function sourceParagraphs(blocks, tableStyle, found = []) {
  (blocks || []).forEach((block, at) => {
    if (block.kind === 'paragraph') found.push({ paragraph: block, before: blocks[at - 1], after: blocks[at + 1], tableStyle });
    else if (block.kind === 'table')
      for (const row of block.rows || []) for (const cell of row.cells || []) sourceParagraphs(cell.blocks, block.properties?.styleId, found);
  });
  return found;
}

function createWordSpacing(model) {
  const styles = [];
  return {
    transformDocument(document) {
      if (!model) return document;
      const styleOf = createSpacing(model);
      const source = sourceParagraphs(model.body?.blocks).map(item => ({ ...item, letters: lettersOf(item.paragraph.plainText) }));
      let next = 0;
      const mark = item => {
        if (item?.type === 'paragraph') {
          const letters = lettersOf(wordsOf(item));
          if (!letters) return item;
          const end = Math.min(source.length, next + LOOK_AHEAD);
          let at = next;
          while (at < end && source[at].letters !== letters) at++;
          if (at === end) return item;
          next = at + 1;
          const { paragraph, before, after, tableStyle } = source[at];
          const name = `${MARK}${styles.length}`;
          styles.push(styleOf(paragraph, before, after, tableStyle));
          return { ...item, children: [{ type: 'bookmarkStart', name }, ...item.children] };
        }
        return item?.children ? { ...item, children: item.children.map(mark) } : item;
      };
      return mark(document);
    },
    finish(html, maxBytes) {
      const plain = text => text.replaceAll(new RegExp(`<a id="${MARK}\\d+"></a>`, 'g'), '');
      const styled = plain(
        html.replaceAll(new RegExp(`<(p|h[1-6]|li)><a id="${MARK}(\\d+)"></a>`, 'g'), (whole, tag, at) => (styles[at] ? `<${tag} style="${inAttribute(styles[at])}">` : whole))
      );
      // A very large document keeps its words even when its spacing would take it over the limit.
      return Buffer.byteLength(styled, 'utf8') <= maxBytes ? styled : plain(html);
    }
  };
}

/** The spacing of a paragraph in Pages, as Word writes it. */
function spacingForWord({ before, after, line } = {}, font) {
  const twips = value => Math.round(within(value, 0, MAX_GAP) * TWIPS_PER_PIXEL);
  const spacing = {
    ...(Number.isFinite(before) ? { before: twips(before) } : {}),
    ...(Number.isFinite(after) ? { after: twips(after) } : {})
  };
  const height = Number.parseFloat(line);
  if (height > 0) {
    if (String(line).endsWith('px')) Object.assign(spacing, { line: twips(height), lineRule: 'exact' });
    else Object.assign(spacing, { line: Math.round((MENU.has(String(line)) ? height : height / lineHeightOf(font)) * SINGLE), lineRule: 'auto' });
  }
  return Object.keys(spacing).length ? spacing : undefined;
}

/** What each paragraph of a simple Word file looks like in Pages, to see whether it was changed there. */
function createParagraphLooks(model) {
  const styleOf = createSpacing(model);
  return at => styleOf(model.body.blocks[at], model.body.blocks[at - 1], model.body.blocks[at + 1]);
}

module.exports = { createWordSpacing, createParagraphLooks, spacingForWord };
