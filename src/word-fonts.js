'use strict';

// Carries the font and size of each piece of text from a Word file into Pages.
// Word works them out in steps, each able to replace the one before: the document's
// defaults, the style of the table the words are in (with what it sets for a header or total row), the paragraph style and the styles it builds on, the character style,
// and last what was chosen for the words themselves. A style may name a theme font.
//
// The Word converter leaves fonts out of its result. Each different look gets a
// class during conversion, replaced by a style after it.

// The same plain names and sizes the editor accepts in app.js.
const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
const MAX_POINTS = 400;
const MAX_LOOKS = 200;
const MAX_STYLE_DEPTH = 30;
const CLASS_NAME = 'brightdesk-word-font';
const SPAN = new RegExp(`<span class="${CLASS_NAME}-(\\d+)">([\\s\\S]*?)</span>`, 'g');
const TEXT_PARTS = new Set(['text', 'tab', 'break']);

function wordFontStyle({ font, points }) {
  const styles = [];
  if (typeof font === 'string' && FONT_NAME.test(font)) styles.push(`font-family: "${font}"`);
  if (Number.isInteger(points * 2) && points >= 1 && points <= MAX_POINTS) styles.push(`font-size: ${points}pt`);
  return styles.join('; ');
}

const inAttribute = style => style.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

/** Answers with the look of some text, from its styles and from what was chosen for it. */
function createFontResolver({ styles = [], defaults = {} }) {
  const themeFonts = defaults.themeFonts ?? {};
  const byId = new Map(styles.map(style => [`${style.type} ${style.styleId}`, style]));
  const normal = styles.find(style => style.type === 'paragraph' && style.default);
  const known = new Map();

  const lookOf = ({ fonts = {}, fontSizeHalfPoints } = {}) => {
    const theme = /^(major|minor)/.exec(fonts.asciiTheme ?? fonts.hAnsiTheme ?? '')?.[1];
    const font = themeFonts[theme] ?? fonts.ascii ?? fonts.hAnsi;
    return { ...(font ? { font } : {}), ...(fontSizeHalfPoints ? { points: fontSizeHalfPoints / 2 } : {}) };
  };
  const styleLook = (type, id) => {
    const key = `${type} ${id}`;
    if (!known.has(key)) {
      const steps = [];
      for (let style = byId.get(key); style && steps.length < MAX_STYLE_DEPTH; style = byId.get(`${type} ${style.basedOn}`)) steps.unshift(lookOf(style.runProperties));
      known.set(key, Object.assign({}, ...steps));
    }
    return known.get(key);
  };
  const partLook = (id, part) => {
    const steps = [];
    for (let style = byId.get(`table ${id}`); style && steps.length < MAX_STYLE_DEPTH; style = byId.get(`table ${style.basedOn}`)) steps.unshift(lookOf(style.parts?.[part]?.runProperties));
    return Object.assign({}, ...steps);
  };

  return {
    lookOf,
    resolve: (paragraphStyle, characterStyle, chosen, tableStyle, rowParts = []) => ({
      ...lookOf(defaults.runProperties),
      ...styleLook('table', tableStyle),
      ...Object.assign({}, ...rowParts.map(part => partLook(tableStyle, part))),
      ...styleLook('paragraph', byId.has(`paragraph ${paragraphStyle}`) ? paragraphStyle : normal?.styleId),
      ...styleLook('character', characterStyle),
      ...chosen
    })
  };
}

/** The look of words that have a paragraph style and nothing chosen for them, as the editor writes it. */
function paragraphFontStyle(model, paragraph) {
  return wordFontStyle(createFontResolver(model).resolve(paragraph.paragraphProperties?.styleId));
}

/** The special rows of a table style that apply to row `at` of `count`, as Word applies them, later ones winning. */
function rowParts(look, at, count) {
  return [look.firstRow && at === 0 && 'firstRow', look.lastRow && at === count - 1 && 'lastRow'].filter(Boolean);
}

function tablesOf(blocks, found = []) {
  for (const block of blocks) {
    if (block?.kind !== 'table') continue;
    found.push(block);
    for (const row of block.rows || []) for (const cell of row.cells || []) tablesOf(cell.blocks || [], found);
  }
  return found;
}

function countTables(element) {
  if (!element || typeof element !== 'object' || !Array.isArray(element.children)) return 0;
  return (element.type === 'table' ? 1 : 0) + element.children.reduce((total, child) => total + countTables(child), 0);
}

function createWordFontCarrier(model) {
  const { resolve } = createFontResolver(model);
  const looks = new Map();

  // The converter does not keep which special rows a table uses, so they are read from the file's own model,
  // whose tables come in the same order. If the counts differ, no special row is used.
  const tableLooks = tablesOf(model.body?.blocks || []).map(table => table.properties?.look || {});
  let tableAt = 0;
  // A table inside another uses only its own style, as in Word.
  const carry = (element, paragraphStyle, table = {}) => {
    if (!element || typeof element !== 'object' || !Array.isArray(element.children)) return element;
    if (element.type === 'table') {
      const look = tableLooks[tableAt++] || {};
      const rows = element.children;
      return { ...element, children: rows.map((row, at) => carry(row, paragraphStyle, { style: element.styleId, parts: rowParts(look, at, rows.length) })) };
    }
    if (element.type !== 'run') {
      const style = element.type === 'paragraph' ? element.styleId : paragraphStyle;
      return { ...element, children: element.children.map(child => carry(child, style, table)) };
    }
    // Pictures and note numbers keep their own handling.
    if (!element.children.length || !element.children.every(child => TEXT_PARTS.has(child.type))) return element;
    const { font, fontSize } = element;
    const style = wordFontStyle(resolve(paragraphStyle, element.styleId, { ...(font ? { font } : {}), ...(fontSize ? { points: fontSize } : {}) }, table.style, table.parts));
    if (!style || (!looks.has(style) && looks.size >= MAX_LOOKS)) return element;
    if (!looks.has(style)) looks.set(style, looks.size);
    const name = `${CLASS_NAME}-${looks.get(style)}`;
    const inner = { type: 'run', children: element.children, styleId: name, styleName: name, highlight: null, verticalAlignment: 'baseline' };
    return { ...element, children: [inner] };
  };

  return {
    options: {
      styleMap: Array.from({ length: MAX_LOOKS }, (_, at) => `r[style-name='${CLASS_NAME}-${at}'] => span.${CLASS_NAME}-${at}`),
      transformDocument: document => {
        if (countTables(document) !== tableLooks.length) tableLooks.length = 0;
        tableAt = 0;
        return carry(document);
      }
    },
    // A very large document keeps its words even when its fonts would take it over the limit.
    finish(html, maxBytes) {
      const styles = [...looks.keys()].map(inAttribute);
      const styled = html.replace(SPAN, (_, at, words) => `<span style="${styles[at]}">${words}</span>`);
      return Buffer.byteLength(styled, 'utf8') <= maxBytes ? styled : html.replace(SPAN, '$2');
    }
  };
}

/** For the simplified preview, which builds the page without the converter. */
function createRunFontStyle(model) {
  const { lookOf, resolve } = createFontResolver(model);
  return (paragraph, properties, table = {}) => inAttribute(wordFontStyle(resolve(paragraph.paragraphProperties?.styleId, undefined, lookOf(properties), table.style, table.parts)));
}

module.exports = { createWordFontCarrier, createRunFontStyle, paragraphFontStyle, rowParts };
