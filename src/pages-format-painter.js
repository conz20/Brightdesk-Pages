'use strict';

const TAGS = new Set(['P', 'H1', 'H2', 'H3']);
const CLASSES = new Set(['pages-doc-title', 'pages-doc-no-spacing', 'pages-doc-subtitle']);
const FONTS = new Set(['Aptos', 'Arial', 'Calibri', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana']);
const ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);
const COLOUR = /^#[0-9a-f]{6}$/i;

function normaliseBlockStyle(value) {
  if (typeof value !== 'string' || value.length > 512) return '';
  const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
  if (!declarations.length || declarations.length > 10) return '';
  const seen = new Set();
  const valid = declarations.every(declaration => {
    const separator = declaration.indexOf(':');
    if (separator < 1) return false;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const raw = declaration.slice(separator + 1).trim();
    const lower = raw.toLowerCase();
    if (seen.has(property)) return false;
    seen.add(property);
    if (property === 'font-family') return FONTS.has(raw);
    if (property === 'font-size') {
      const size = lower.endsWith('pt') ? Number(lower.slice(0, -2)) : NaN;
      return Number.isInteger(size) && size >= 8 && size <= 72;
    }
    if (property === 'color' || property === 'background-color') return COLOUR.test(lower);
    if (property === 'text-align') return ALIGNMENTS.has(lower);
    if (property === 'margin-top' || property === 'margin-bottom') {
      const size = lower.endsWith('pt') ? Number(lower.slice(0, -2)) : NaN;
      return Number.isInteger(size) && size >= 0 && size <= 96;
    }
    if (property === 'line-height') return Number.isFinite(Number(lower)) && Number(lower) >= 1 && Number(lower) <= 3;
    if (property === 'margin-left' || property === 'margin-right') {
      const size = lower.endsWith('px') ? Number(lower.slice(0, -2)) : NaN;
      return Number.isInteger(size) && size >= 0 && size <= 240;
    }
    return false;
  });
  return valid ? declarations.join(';') : '';
}

function normaliseFormatSnapshot(input) {
  const source = input && typeof input === 'object' ? input : {};
  const tag = TAGS.has(source.tag) ? source.tag : 'P';
  const className = CLASSES.has(source.className) ? source.className : '';
  const customStyleId = typeof source.customStyleId === 'string'
    && /^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(source.customStyleId)
    ? source.customStyleId : '';
  return {
    tag,
    className,
    customStyleId,
    blockStyle: normaliseBlockStyle(source.blockStyle)
  };
}

const api = { normaliseBlockStyle, normaliseFormatSnapshot };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagesFormatPainter = api;
