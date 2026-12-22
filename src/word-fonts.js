'use strict';

// Carries the font and size of each piece of text from a Word file into Pages.
// Word works them out in steps, each able to replace the one before: the document's
// defaults, the style of the table the words are in, the paragraph style and the styles it builds on, the character style,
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

  return {
    lookOf,
    resolve: (paragraphStyle, characterStyle, chosen, tableStyle) => ({
      ...lookOf(defaults.runProperties),
      ...styleLook('table', tableStyle),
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

function createWordFontCarrier(model) {
  const { resolve } = createFontResolver(model);
  const looks = new Map();

  // A table inside another uses only its own style, as in Word.
  const carry = (element, paragraphStyle, tableStyle) => {
    if (!element || typeof element !== 'object' || !Array.isArray(element.children)) return element;
    if (element.type !== 'run') {
      const style = element.type === 'paragraph' ? element.styleId : paragraphStyle;
      const table = element.type === 'table' ? element.styleId : tableStyle;
      return { ...element, children: element.children.map(child => carry(child, style, table)) };
    }
    // Pictures and note numbers keep their own handling.
    if (!element.children.length || !element.children.every(child => TEXT_PARTS.has(child.type))) return element;
    const { font, fontSize } = element;
    const style = wordFontStyle(resolve(paragraphStyle, element.styleId, { ...(font ? { font } : {}), ...(fontSize ? { points: fontSize } : {}) }, tableStyle));
    if (!style || (!looks.has(style) && looks.size >= MAX_LOOKS)) return element;
    if (!looks.has(style)) looks.set(style, looks.size);
    const name = `${CLASS_NAME}-${looks.get(style)}`;
    const inner = { type: 'run', children: element.children, styleId: name, styleName: name, highlight: null, verticalAlignment: 'baseline' };
    return { ...element, children: [inner] };
  };

  return {
    options: {
      styleMap: Array.from({ length: MAX_LOOKS }, (_, at) => `r[style-name='${CLASS_NAME}-${at}'] => span.${CLASS_NAME}-${at}`),
      transformDocument: document => carry(document)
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
  return (paragraph, properties, tableStyle) => inAttribute(wordFontStyle(resolve(paragraph.paragraphProperties?.styleId, undefined, lookOf(properties), tableStyle)));
}

module.exports = { createWordFontCarrier, createRunFontStyle, paragraphFontStyle };
