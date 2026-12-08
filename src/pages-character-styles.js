'use strict';

const BUILT_IN_BASES = new Set(['defaultCharacter']);
const FONT_STACKS = Object.freeze({
  Aptos: 'Aptos, Arial, sans-serif',
  Arial: 'Arial, sans-serif',
  Calibri: 'Calibri, Arial, sans-serif',
  'Courier New': '"Courier New", monospace',
  Georgia: 'Georgia, serif',
  'Times New Roman': '"Times New Roman", serif',
  Verdana: 'Verdana, sans-serif'
});
const FONT_FAMILIES = new Set(Object.keys(FONT_STACKS));
const STYLE_LIMIT = 20;
const NAME_LIMIT = 40;
const ID_PATTERN = /^char-custom-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOUR_PATTERN = /^#[0-9a-f]{6}$/i;

function cleanCharacterProperties(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'fontFamily' && FONT_FAMILIES.has(item)) result.fontFamily = item;
    else if (key === 'fontSize' && Number.isInteger(item) && item >= 8 && item <= 72) result.fontSize = item;
    else if ((key === 'color' || key === 'backgroundColor') && typeof item === 'string' && COLOUR_PATTERN.test(item)) result[key] = item.toLowerCase();
    else if (['bold', 'italic', 'underline'].includes(key) && typeof item === 'boolean') result[key] = item;
  }
  return result;
}

function hasCycle(styles) {
  const byId = new Map(styles.map(style => [style.id, style]));
  for (const style of styles) {
    const visited = new Set([style.id]);
    let base = style.basedOn;
    while (byId.has(base)) {
      if (visited.has(base)) return true;
      visited.add(base);
      base = byId.get(base).basedOn;
    }
  }
  return false;
}

function normaliseCustomCharacterStyles(input) {
  if (!Array.isArray(input)) return [];
  const candidates = [];
  const ids = new Set();
  const names = new Set();
  for (const candidate of input.slice(0, STYLE_LIMIT)) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    const id = typeof candidate.id === 'string' ? candidate.id : '';
    const name = typeof candidate.name === 'string'
      ? candidate.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_LIMIT)
      : '';
    const basedOn = typeof candidate.basedOn === 'string' ? candidate.basedOn : 'defaultCharacter';
    const foldedName = name.toLocaleLowerCase('en-AU');
    if (!ID_PATTERN.test(id) || !name || ids.has(id) || names.has(foldedName)) continue;
    candidates.push({ id, name, basedOn, properties: cleanCharacterProperties(candidate.properties) });
    ids.add(id);
    names.add(foldedName);
  }
  const byId = new Map(candidates.map(style => [style.id, style]));
  const ordered = [];
  const added = new Set();
  const visiting = new Set();
  function visit(style) {
    if (added.has(style.id)) return true;
    if (visiting.has(style.id)) return false;
    if (!BUILT_IN_BASES.has(style.basedOn) && !byId.has(style.basedOn)) return false;
    visiting.add(style.id);
    const parent = byId.get(style.basedOn);
    if (parent && !visit(parent)) {
      visiting.delete(style.id);
      return false;
    }
    visiting.delete(style.id);
    added.add(style.id);
    ordered.push(style);
    return true;
  }
  candidates.forEach(visit);
  return ordered;
}

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'style';
}

function validBase(base, styles) {
  return BUILT_IN_BASES.has(base) || styles.some(style => style.id === base);
}

function createCustomCharacterStyle(input, definition) {
  const styles = normaliseCustomCharacterStyles(input);
  if (styles.length >= STYLE_LIMIT) throw new Error('The custom character style limit has been reached.');
  const name = typeof definition?.name === 'string'
    ? definition.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_LIMIT)
    : '';
  if (!name) throw new Error('Enter a character style name.');
  if (styles.some(style => style.name.toLocaleLowerCase('en-AU') === name.toLocaleLowerCase('en-AU'))) {
    throw new Error('A character style with that name already exists.');
  }
  const basedOn = typeof definition.basedOn === 'string' ? definition.basedOn : 'defaultCharacter';
  if (!validBase(basedOn, styles)) throw new Error('Choose an existing character style base.');
  const root = `char-custom-${slugify(name)}`;
  let id = root;
  let suffix = 2;
  while (styles.some(style => style.id === id)) id = `${root}-${suffix++}`;
  return [...styles, { id, name, basedOn, properties: cleanCharacterProperties(definition.properties) }];
}

function updateCustomCharacterStyle(input, id, patch) {
  const styles = normaliseCustomCharacterStyles(input);
  const current = styles.find(style => style.id === id);
  if (!current) throw new Error('Custom character style not found.');
  const name = patch && Object.hasOwn(patch, 'name')
    ? (typeof patch.name === 'string' ? patch.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_LIMIT) : '')
    : current.name;
  if (!name) throw new Error('Enter a character style name.');
  if (styles.some(style => style.id !== id && style.name.toLocaleLowerCase('en-AU') === name.toLocaleLowerCase('en-AU'))) {
    throw new Error('A character style with that name already exists.');
  }
  const basedOn = patch && Object.hasOwn(patch, 'basedOn') ? patch.basedOn : current.basedOn;
  if (!validBase(basedOn, styles) || basedOn === id) {
    throw new Error('Choose a valid character style base; inheritance cannot contain a cycle.');
  }
  const properties = patch && Object.hasOwn(patch, 'properties')
    ? cleanCharacterProperties(patch.properties)
    : current.properties;
  const result = styles.map(style => style.id === id ? { id, name, basedOn, properties } : style);
  if (hasCycle(result)) throw new Error('Character style inheritance cannot contain a cycle.');
  return normaliseCustomCharacterStyles(result);
}

function deleteCustomCharacterStyle(input, id) {
  const styles = normaliseCustomCharacterStyles(input);
  if (!styles.some(style => style.id === id)) return styles;
  if (styles.some(style => style.basedOn === id)) {
    throw new Error('This character style is used by another custom character style.');
  }
  return styles.filter(style => style.id !== id);
}

function resolveCustomCharacterStyle(input, id) {
  const styles = normaliseCustomCharacterStyles(input);
  const byId = new Map(styles.map(style => [style.id, style]));
  const style = byId.get(id);
  if (!style) throw new Error('Custom character style not found.');
  const resolve = (current, visited) => {
    if (visited.has(current.id)) throw new Error('Character style inheritance cycle detected.');
    const nextVisited = new Set(visited);
    nextVisited.add(current.id);
    const inherited = byId.has(current.basedOn) ? resolve(byId.get(current.basedOn), nextVisited) : {};
    return { ...inherited, ...current.properties };
  };
  return resolve(style, new Set());
}

function toSafeInlineStyle(properties) {
  const safe = cleanCharacterProperties(properties);
  const declarations = [];
  if (safe.fontFamily) declarations.push(`font-family:${FONT_STACKS[safe.fontFamily]}`);
  if (safe.fontSize) declarations.push(`font-size:${safe.fontSize}pt`);
  if (safe.color) declarations.push(`color:${safe.color}`);
  if (safe.backgroundColor) declarations.push(`background-color:${safe.backgroundColor}`);
  if (Object.hasOwn(safe, 'bold')) declarations.push(`font-weight:${safe.bold ? 'bold' : 'normal'}`);
  if (Object.hasOwn(safe, 'italic')) declarations.push(`font-style:${safe.italic ? 'italic' : 'normal'}`);
  if (Object.hasOwn(safe, 'underline')) declarations.push(`text-decoration:${safe.underline ? 'underline' : 'none'}`);
  return declarations.join(';');
}

function getDocxExportWarnings(input, usedIds) {
  if (!Array.isArray(usedIds) || !usedIds.length) return [];
  const definitions = normaliseCustomCharacterStyles(input);
  const byId = new Map(definitions.map(style => [style.id, style]));
  const validIds = [...new Set(usedIds.filter(id => typeof id === 'string' && ID_PATTERN.test(id)))];
  const ids = validIds.slice(0, STYLE_LIMIT);
  if (!ids.length) return [];
  const names = ids.map(id => byId.get(id)?.name || id);
  const suffix = ids.length < validIds.length ? ', and other styles' : '';
  const detail = (names.join(', ') + suffix).slice(0, 360);
  return [
    `Custom character styles are not yet mapped to Word styles. Formatting for these styles may be simplified during DOCX conversion: ${detail}.`
  ];
}

const BrightdeskPagesCharacterStyles = {
  STYLE_LIMIT,
  cleanCharacterProperties,
  normaliseCustomCharacterStyles,
  createCustomCharacterStyle,
  updateCustomCharacterStyle,
  deleteCustomCharacterStyle,
  resolveCustomCharacterStyle,
  toSafeInlineStyle,
  getDocxExportWarnings
};

if (typeof module !== 'undefined' && module.exports) module.exports = BrightdeskPagesCharacterStyles;
if (typeof window !== 'undefined') window.BrightdeskPagesCharacterStyles = BrightdeskPagesCharacterStyles;
