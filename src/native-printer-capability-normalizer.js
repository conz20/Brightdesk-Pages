'use strict';

const MAX_MEDIA_VALUES = 64;
const MAX_OPTION_TEXT_LENGTH = 120;
const MAX_CAPABILITY_INTEGER = 100000;
const ALLOWED_N_UP = new Set([1, 2, 4, 6, 8, 9, 16]);
const ALLOWED_ORIENTATIONS = new Set([3, 4, 5, 6]);
const ALLOWED_MEDIA = new Set([
  'iso_a3_297x420mm',
  'iso_a4_210x297mm',
  'iso_a5_148x210mm',
  'iso_a6_105x148mm',
  'na_letter_8.5x11in',
  'na_legal_8.5x14in',
  'na_tabloid_11x17in'
]);
const ALLOWED_SIDES = new Set(['one-sided', 'two-sided-long-edge', 'two-sided-short-edge']);
const ALLOWED_COLLATION = new Set([
  'separate-documents-collated-copies',
  'separate-documents-uncollated-copies'
]);

const WINDOWS_MEDIA_KEYWORDS = Object.freeze({
  ISOA3: 'iso_a3_297x420mm',
  ISOA4: 'iso_a4_210x297mm',
  ISOA5: 'iso_a5_148x210mm',
  ISOA6: 'iso_a6_105x148mm',
  NorthAmericaLetter: 'na_letter_8.5x11in',
  NorthAmericaLegal: 'na_legal_8.5x14in',
  NorthAmericaTabloid: 'na_tabloid_11x17in'
});

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function boundedStringArray(value, allowed) {
  if (!Array.isArray(value) || value.length > MAX_MEDIA_VALUES) return null;
  const result = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.length > MAX_OPTION_TEXT_LENGTH || !allowed.has(item)) continue;
    if (!result.includes(item)) result.push(item);
  }
  return result.length ? result : null;
}

function boundedIntegerArray(value, allowed) {
  if (!Array.isArray(value) || value.length > MAX_MEDIA_VALUES) return null;
  const result = [];
  for (const item of value) {
    if (!Number.isSafeInteger(item) || !allowed.has(item) || result.includes(item)) continue;
    result.push(item);
  }
  return result.length ? result.sort((a, b) => a - b) : null;
}

function normaliseWindowsPrintCapabilities(value) {
  if (!isRecord(value)) return null;
  const options = {};

  if (Array.isArray(value.colour) && value.colour.length <= MAX_MEDIA_VALUES) {
    const validValues = value.colour.every(item => typeof item === 'string' && item.length <= MAX_OPTION_TEXT_LENGTH);
    options['color-supported'] = validValues && value.colour.includes('Color');
  }

  if (Array.isArray(value.duplex) && value.duplex.length <= MAX_MEDIA_VALUES) {
    const modes = new Set(value.duplex.filter(item => typeof item === 'string'));
    const sides = [];
    if (modes.has('OneSided')) sides.push('one-sided');
    if (modes.has('TwoSidedLongEdge')) sides.push('two-sided-long-edge');
    if (modes.has('TwoSidedShortEdge')) sides.push('two-sided-short-edge');
    if (sides.length) options['sides-supported'] = sides;
    else if (value.duplex.length === 0) options['sides-supported'] = ['one-sided'];
  }

  const pagesPerSheet = boundedIntegerArray(value.pagesPerSheet, ALLOWED_N_UP);
  if (pagesPerSheet) options['number-up-supported'] = pagesPerSheet;
  else if (Array.isArray(value.pagesPerSheet) && value.pagesPerSheet.length === 0) options['number-up-supported'] = [1];

  if (Array.isArray(value.mediaSizes) && value.mediaSizes.length <= MAX_MEDIA_VALUES) {
    const media = [...new Set(value.mediaSizes
      .filter(item => typeof item === 'string' && item.length <= MAX_OPTION_TEXT_LENGTH)
      .map(item => WINDOWS_MEDIA_KEYWORDS[item])
      .filter(Boolean))];
    if (media.length) options['media-supported'] = media;
    else if (value.mediaSizes.length === 0) options['media-supported'] = [];
  }

  if (Number.isSafeInteger(value.maxCopyCount) && value.maxCopyCount >= 1 && value.maxCopyCount <= MAX_CAPABILITY_INTEGER) {
    options['copies-supported'] = `1-${value.maxCopyCount}`;
  }

  if (Array.isArray(value.collation) && value.collation.length <= MAX_MEDIA_VALUES) {
    const modes = new Set(value.collation.filter(item => typeof item === 'string'));
    const supported = [];
    if (modes.has('Collated')) supported.push('separate-documents-collated-copies');
    if (modes.has('Uncollated')) supported.push('separate-documents-uncollated-copies');
    if (supported.length) options['multiple-document-handling-supported'] = supported;
    else if (value.collation.length === 0) options['multiple-document-handling-supported'] = ['separate-documents-uncollated-copies'];
  }

  if (Array.isArray(value.orientation) && value.orientation.length <= MAX_MEDIA_VALUES) {
    const modes = new Set(value.orientation.filter(item => typeof item === 'string'));
    const supported = [];
    if (modes.has('Portrait')) supported.push(3);
    if (modes.has('Landscape')) supported.push(4);
    if (modes.has('ReverseLandscape')) supported.push(5);
    if (modes.has('ReversePortrait')) supported.push(6);
    if (supported.length) options['orientation-requested-supported'] = supported;
    else if (value.orientation.length === 0) options['orientation-requested-supported'] = [];
  }

  return Object.keys(options).length ? options : null;
}

function normaliseMacOSPrinterCapabilities(value) {
  if (!isRecord(value)) return null;
  const options = {};
  if (typeof value['color-supported'] === 'boolean') options['color-supported'] = value['color-supported'];
  if (typeof value['page-ranges-supported'] === 'boolean') options['page-ranges-supported'] = value['page-ranges-supported'];

  const sides = boundedStringArray(value['sides-supported'], ALLOWED_SIDES);
  if (sides) options['sides-supported'] = sides;

  const numberUp = boundedIntegerArray(value['number-up-supported'], ALLOWED_N_UP);
  if (numberUp) options['number-up-supported'] = numberUp;

  const media = boundedStringArray(value['media-supported'], ALLOWED_MEDIA);
  if (media) options['media-supported'] = media;

  const collation = boundedStringArray(value['multiple-document-handling-supported'], ALLOWED_COLLATION);
  if (collation) options['multiple-document-handling-supported'] = collation;

  const orientation = boundedIntegerArray(value['orientation-requested-supported'], ALLOWED_ORIENTATIONS);
  if (orientation) options['orientation-requested-supported'] = orientation;

  if (typeof value['copies-supported'] === 'string' && value['copies-supported'].length <= 32) {
    const match = value['copies-supported'].match(/^([1-9]\d*)(?:-([1-9]\d*))?$/);
    if (match) {
      const minimum = Number(match[1]);
      const maximum = Number(match[2] || match[1]);
      if (Number.isSafeInteger(minimum) && Number.isSafeInteger(maximum) && minimum === 1 && maximum <= MAX_CAPABILITY_INTEGER) {
        options['copies-supported'] = `1-${maximum}`;
      }
    }
  }
  return Object.keys(options).length ? options : null;
}

module.exports = {
  ALLOWED_MEDIA,
  WINDOWS_MEDIA_KEYWORDS,
  normaliseWindowsPrintCapabilities,
  normaliseMacOSPrinterCapabilities
};
