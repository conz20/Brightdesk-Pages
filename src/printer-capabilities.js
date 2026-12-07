'use strict';

const PAGES_PER_SHEET_CHOICES = Object.freeze([1, 2, 4, 6, 9, 16]);
const PAPER_MEDIA = Object.freeze({
  iso_a4_210x297mm: 'A4',
  'na_letter_8.5x11in': 'Letter',
  'na_legal_8.5x14in': 'Legal',
  iso_a3_297x420mm: 'A3',
  iso_a5_148x210mm: 'A5',
  iso_a6_105x148mm: 'A6',
  na_ledger_11x17in: 'Tabloid'
});

function unknownListCapability(key) {
  return { status: 'unknown', [key]: [] };
}

function readTokens(value) {
  if (Array.isArray(value)) {
    if (value.length > 256) return null;
    return value.filter(item => typeof item === 'string' || typeof item === 'number')
      .map(item => String(item).trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof value === 'string' && value.length <= 4096) {
    return value.split(/[\s,;]+/).map(item => item.trim().toLowerCase()).filter(Boolean);
  }
  if (typeof value === 'number' && Number.isFinite(value)) return [String(value)];
  return null;
}

function enumCapability(options, sourceKey, outputKey, mapping, order) {
  if (!Object.prototype.hasOwnProperty.call(options, sourceKey)) {
    return { status: 'unknown', [outputKey]: [] };
  }
  const tokens = readTokens(options[sourceKey]);
  if (!tokens) return { status: 'unknown', [outputKey]: [] };
  const mapped = new Set();
  for (const token of tokens) {
    const value = mapping[token];
    if (value !== undefined) mapped.add(value);
  }
  const values = order.filter(value => mapped.has(value));
  return { status: values.length ? 'supported' : 'unsupported', [outputKey]: values };
}

function parseCopiesRange(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 999) {
    return { min: 1, max: value };
  }
  if (Array.isArray(value) && value.length === 2 &&
      value.every(item => Number.isInteger(Number(item)) && Number(item) >= 1 && Number(item) <= 999)) {
    const min = Number(value[0]);
    const max = Number(value[1]);
    return max >= min ? { min, max } : null;
  }
  if (typeof value === 'string' && value.length <= 64) {
    const match = value.trim().match(/^([1-9]\d{0,2})(?:\s*-\s*([1-9]\d{0,2}))?$/);
    if (!match) return null;
    const min = Number(match[1]);
    const max = Number(match[2] || match[1]);
    return max >= min ? { min, max } : null;
  }
  return null;
}

function normaliseCopiesCapability(options) {
  if (!Object.prototype.hasOwnProperty.call(options, 'copies-supported')) {
    return { status: 'unknown', min: null, max: null };
  }
  const range = parseCopiesRange(options['copies-supported']);
  return range
    ? { status: 'supported', ...range }
    : { status: 'unknown', min: null, max: null };
}

function normalisePrinterCapabilities(rawOptions) {
  const options = rawOptions && typeof rawOptions === 'object' && !Array.isArray(rawOptions)
    ? rawOptions
    : {};

  const color = enumCapability(
    options,
    'print-color-mode-supported',
    'modes',
    { color: 'colour', monochrome: 'grayscale' },
    ['colour', 'grayscale']
  );
  const duplex = enumCapability(
    options,
    'sides-supported',
    'modes',
    {
      'one-sided': 'simplex',
      'two-sided-long-edge': 'longEdge',
      'two-sided-short-edge': 'shortEdge'
    },
    ['simplex', 'longEdge', 'shortEdge']
  );
  const collate = enumCapability(
    options,
    'multiple-document-handling-supported',
    'values',
    {
      'separate-documents-collated-copies': true,
      'separate-documents-uncollated-copies': false
    },
    [true, false]
  );
  const pages = enumCapability(
    options,
    'number-up-supported',
    'values',
    Object.fromEntries(PAGES_PER_SHEET_CHOICES.map(value => [String(value), value])),
    [...PAGES_PER_SHEET_CHOICES]
  );
  const paper = enumCapability(
    options,
    'media-supported',
    'values',
    PAPER_MEDIA,
    ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'Legal', 'Letter', 'Tabloid']
  );

  return {
    copies: normaliseCopiesCapability(options),
    color,
    duplex,
    pagesPerSheet: pages,
    collate,
    paperSizes: paper
  };
}

module.exports = {
  normalisePrinterCapabilities,
  PAGES_PER_SHEET_CHOICES,
  PAPER_MEDIA
};
