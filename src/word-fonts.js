'use strict';

// Carries the font and size of each piece of text from a Word file into Pages.
// Word works them out in steps, each able to replace the one before: the document's
// defaults, the style of the table the words are in (with what it sets for a header or total row), the paragraph style and the styles it builds on, the character style,
// and last what was chosen for the words themselves. A style may name a theme font.
//
// Word keeps three fonts for each piece of text, and uses one by the letters: one for Chinese, Japanese and
// Korean (eastAsia), one for Arabic, Hebrew, Thai, Hindi and other complex scripts (cs), and one for the rest.
// Each step can replace each of them on its own. Pages gives the letters of each script a span with that
// script's font, because a list of fonts in one span would not pass the editor's checks, show in the font
// box or save as the Latin font. Complex scripts take their own size (szCs) where one is set.
// A hint (w:hint) of eastAsia or cs gives that script's font to the letters and signs outside basic Latin that
// belong to no script of their own, such as curly quotes, dashes, accented Latin, Greek and Cyrillic, as Word does.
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
const SCRIPT_FONTS = { eastAsia: ['eastAsia', 'eastAsiaTheme'], cs: ['cs', 'cstheme'] };
const SCRIPT_KEYS = ['eastAsia', 'cs', 'csPoints', 'eastAsiaLanguage', 'bidiLanguage', 'hint'];
const HINTS = new Set(['eastAsia', 'cs']);
const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u3000-\u303f\u3200-\u33ff\uff00-\uffef]/u;
const COMPLEX = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]/u;
const LETTER = /\p{L}/u;
// The script whose font in the theme serves a language, as Word picks it from w:lang.
const LANGUAGE_SCRIPTS = {
  ja: 'Jpan', ko: 'Hang', ar: 'Arab', fa: 'Arab', ur: 'Arab', ps: 'Arab', sd: 'Arab', ug: 'Arab', he: 'Hebr', yi: 'Hebr',
  th: 'Thai', hi: 'Deva', mr: 'Deva', ne: 'Deva', sa: 'Deva', bn: 'Beng', ta: 'Taml', te: 'Telu', kn: 'Knda',
  ml: 'Mlym', gu: 'Gujr', pa: 'Guru', or: 'Orya', si: 'Sinh', km: 'Khmr', lo: 'Laoo', my: 'Mymr', bo: 'Tibt', dv: 'Thaa', syr: 'Syrc'
};

function languageScript(tag) {
  const [first, ...rest] = String(tag || '').toLowerCase().split('-');
  if (first === 'zh') return rest.some(part => ['tw', 'hk', 'mo', 'hant'].includes(part)) ? 'Hant' : 'Hans';
  return LANGUAGE_SCRIPTS[first];
}

function scriptOf(character, hint) {
  if (EAST_ASIAN.test(character)) return 'eastAsia';
  if (COMPLEX.test(character)) return 'cs';
  if (HINTS.has(hint) && character.codePointAt(0) > 0x7f && !/\s/u.test(character)) return hint;
  return LETTER.test(character) ? 'latin' : null;
}

/**
 * Splits a run's parts (strings of text, or anything else) into groups of one script each. Spaces, digits,
 * punctuation and other parts go with the letters before them, or after them at the start. A `hint` of
 * eastAsia or cs claims the characters outside basic Latin that have no script of their own.
 */
function scriptRuns(parts, hint) {
  const groups = [];
  const add = (script, part) => {
    const last = groups.at(-1);
    if (!last) groups.push({ script, parts: [part] });
    else if (script === null || script === last.script) last.parts.push(part);
    else if (last.script === null) Object.assign(last, { script }).parts.push(part);
    else groups.push({ script, parts: [part] });
  };
  for (const part of parts) {
    if (typeof part !== 'string') {
      add(null, part);
      continue;
    }
    let piece = '';
    let script = null;
    for (const character of part) {
      const own = scriptOf(character, hint);
      if (own && script && own !== script) {
        add(script, piece);
        piece = '';
      }
      if (own) script = own;
      piece += character;
    }
    if (piece) add(script, piece);
  }
  for (const group of groups) group.script ??= 'latin';
  return groups;
}

/** The style for the letters of each script, from a look. */
function scriptFontStyles(look) {
  const named = font => typeof font === 'string' && FONT_NAME.test(font);
  return {
    latin: wordFontStyle(look),
    eastAsia: wordFontStyle({ font: named(look.eastAsiaFont) ? look.eastAsiaFont : look.font, points: look.points }),
    cs: wordFontStyle({ font: named(look.csFont) ? look.csFont : look.font, points: look.csPoints ?? look.points })
  };
}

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

  // The fonts for Chinese, Japanese, Korean and complex scripts stay as named until the end, because the
  // language that picks among the theme's fonts may come from another step.
  const lookOf = ({ fonts = {}, fontSizeHalfPoints, complexScriptFontSizeHalfPoints, language } = {}) => {
    const theme = /^(major|minor)/.exec(fonts.asciiTheme ?? fonts.hAnsiTheme ?? '')?.[1];
    const font = themeFonts[theme] ?? fonts.ascii ?? fonts.hAnsi;
    const look = { ...(font ? { font } : {}), ...(fontSizeHalfPoints ? { points: fontSizeHalfPoints / 2 } : {}) };
    for (const [script, [name, themeName]] of Object.entries(SCRIPT_FONTS))
      if (fonts[name] || fonts[themeName]) look[script] = { name: fonts[name], theme: fonts[themeName] };
    if (complexScriptFontSizeHalfPoints) look.csPoints = complexScriptFontSizeHalfPoints / 2;
    if (language?.eastAsia) look.eastAsiaLanguage = language.eastAsia;
    if (language?.bidi) look.bidiLanguage = language.bidi;
    if (fonts.hint) look.hint = fonts.hint;
    return look;
  };
  // A theme font for a script is the theme's font for the language's script if it names one, else its plain
  // ea or cs font. Without a language Pages does not guess one, so Japanese is not preferred over Chinese.
  const scriptFont = (chosen, language) => {
    if (!chosen) return undefined;
    const [, kind, slot] = /^(major|minor)(EastAsia|Bidi|Ascii|HAnsi)$/.exec(chosen.theme ?? '') ?? [];
    const typeface = !kind ? undefined : slot === 'EastAsia' || slot === 'Bidi'
      ? themeFonts.scripts?.[kind]?.[languageScript(language)] ?? themeFonts[`${kind}${slot}`]
      : themeFonts[kind];
    return typeface ?? chosen.name;
  };
  const finish = ({ eastAsia, cs, eastAsiaLanguage, bidiLanguage, ...look }) => {
    const eastAsiaFont = scriptFont(eastAsia, eastAsiaLanguage);
    const csFont = scriptFont(cs, bidiLanguage);
    return { ...look, ...(eastAsiaFont ? { eastAsiaFont } : {}), ...(csFont ? { csFont } : {}) };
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
    resolve: (paragraphStyle, characterStyle, chosen, tableStyle, rowParts = []) => finish({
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

/** How many rows and columns make one band of table style `id`, from it or what it builds on. */
function tableBandSizes(styles = [], id) {
  const sizes = {};
  let style = styles.find(each => each.type === 'table' && each.styleId === id);
  for (let steps = 0; style && steps < MAX_STYLE_DEPTH; steps += 1) {
    sizes.rows ??= style.bands?.rows;
    sizes.columns ??= style.bands?.columns;
    const basedOn = style.basedOn;
    style = styles.find(each => each.type === 'table' && each.styleId === basedOn);
  }
  return { rows: sizes.rows || 1, columns: sizes.columns || 1 };
}

/**
 * The special parts of a table style that apply to the cell at `row` of `rows` and `column` of `columns`,
 * in Word's order, later ones winning: bands, first and last column, header and total row, then the corners.
 */
function cellParts(look, bands, row, rows, column, columns) {
  const top = look.firstRow && row === 0;
  const bottom = look.lastRow && row === rows - 1;
  const left = look.firstColumn && column === 0;
  const right = look.lastColumn && column === columns - 1;
  // Bands are counted after the header row and first column, which are not banded. A table without a
  // look setting uses no bands, as it uses no special rows.
  const band = (on, at, skipFirst, size) => on && !(skipFirst && at === 0) ? 1 + (Math.floor((at - (skipFirst ? 1 : 0)) / size) % 2) : 0;
  const across = band(look.noVBand === false, column, look.firstColumn, bands.columns);
  const down = band(look.noHBand === false, row, look.firstRow, bands.rows);
  return [
    across && `band${across}Vert`, down && `band${down}Horz`,
    left && 'firstCol', right && 'lastCol', top && 'firstRow', bottom && 'lastRow',
    top && left && 'nwCell', top && right && 'neCell', bottom && left && 'swCell', bottom && right && 'seCell'
  ].filter(Boolean);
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

const textOfRun = run => (run.items || []).filter(item => item.kind === 'text').map(item => item.text).join('');

function runsOf(blocks, found = []) {
  for (const block of blocks) {
    if (block?.kind === 'paragraph') found.push(...(block.runs || []));
    else if (block?.kind === 'table') for (const row of block.rows || []) for (const cell of row.cells || []) runsOf(cell.blocks || [], found);
  }
  return found;
}

function createWordFontCarrier(model) {
  const { lookOf, resolve } = createFontResolver(model);
  const looks = new Map();

  // The converter keeps only the Latin font chosen for the words. Their other fonts and languages come from the
  // same words in the file's own model, found by their text near where the last ones were.
  const sourceRuns = runsOf(model.body?.blocks || []).map(run => ({
    text: textOfRun(run),
    scripts: Object.fromEntries(Object.entries(lookOf(run.properties)).filter(([key]) => SCRIPT_KEYS.includes(key)))
  }));
  let lastRun = -1;
  const chosenScripts = text => {
    if (!text) return {};
    for (let at = Math.max(0, lastRun - 8); at < Math.min(sourceRuns.length, lastRun + 33); at += 1) {
      const run = sourceRuns[at];
      if (run.used || run.text !== text) continue;
      run.used = true;
      lastRun = at;
      return run.scripts;
    }
    return {};
  };
  const lookClass = style => {
    if (!style || (!looks.has(style) && looks.size >= MAX_LOOKS)) return null;
    if (!looks.has(style)) looks.set(style, looks.size);
    return `${CLASS_NAME}-${looks.get(style)}`;
  };
  const innerRun = (children, name) => ({ type: 'run', children, styleId: name, styleName: name, highlight: null, verticalAlignment: 'baseline' });

  // The converter does not keep which special rows and columns a table uses, so they are read from the file's own
  // model, whose tables come in the same order. If the counts differ, no special row or column is used.
  const tableLooks = tablesOf(model.body?.blocks || []).map(table => table.properties?.look || {});
  let tableAt = 0;
  // A table inside another uses only its own style, as in Word.
  const carry = (element, paragraphStyle, table = {}) => {
    if (!element || typeof element !== 'object' || !Array.isArray(element.children)) return element;
    if (element.type === 'table') {
      const look = tableLooks[tableAt++] || {};
      const bands = tableBandSizes(model.styles, element.styleId);
      const rows = element.children;
      return {
        ...element,
        children: rows.map((row, at) => !Array.isArray(row?.children) ? row : {
          ...row,
          children: row.children.map((cell, column) => carry(cell, paragraphStyle, { style: element.styleId, parts: cellParts(look, bands, at, rows.length, column, row.children.length) }))
        })
      };
    }
    if (element.type !== 'run') {
      const style = element.type === 'paragraph' ? element.styleId : paragraphStyle;
      return { ...element, children: element.children.map(child => carry(child, style, table)) };
    }
    // Pictures and note numbers keep their own handling.
    if (!element.children.length || !element.children.every(child => TEXT_PARTS.has(child.type))) return element;
    const { font, fontSize } = element;
    const text = element.children.filter(child => child.type === 'text').map(child => child.value).join('');
    const chosen = { ...(font ? { font } : {}), ...(fontSize ? { points: fontSize } : {}), ...chosenScripts(text) };
    const look = resolve(paragraphStyle, element.styleId, chosen, table.style, table.parts);
    const styles = scriptFontStyles(look);
    if (styles.eastAsia === styles.latin && styles.cs === styles.latin) {
      const name = lookClass(styles.latin);
      return name ? { ...element, children: [innerRun(element.children, name)] } : element;
    }
    const groups = scriptRuns(element.children.map(child => (child.type === 'text' ? child.value : child)), look.hint);
    const children = groups.map(group => innerRun(group.parts.map(part => (typeof part === 'string' ? { type: 'text', value: part } : part)), lookClass(styles[group.script])));
    return { ...element, children };
  };

  return {
    options: {
      styleMap: Array.from({ length: MAX_LOOKS }, (_, at) => `r[style-name='${CLASS_NAME}-${at}'] => span.${CLASS_NAME}-${at}`),
      transformDocument: document => {
        if (countTables(document) !== tableLooks.length) tableLooks.length = 0;
        tableAt = 0;
        lastRun = -1;
        for (const run of sourceRuns) run.used = false;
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
// It answers with the style for the letters of each script.
function createRunFontStyle(model) {
  const { lookOf, resolve } = createFontResolver(model);
  return (paragraph, properties, table = {}) => {
    const look = resolve(paragraph.paragraphProperties?.styleId, undefined, lookOf(properties), table.style, table.parts);
    const styles = scriptFontStyles(look);
    return { latin: inAttribute(styles.latin), eastAsia: inAttribute(styles.eastAsia), cs: inAttribute(styles.cs), hint: look.hint };
  };
}

module.exports = { createFontResolver, inAttribute, wordFontStyle, createWordFontCarrier, createRunFontStyle, paragraphFontStyle, cellParts, tableBandSizes, scriptRuns };
