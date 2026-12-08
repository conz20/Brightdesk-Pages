'use strict';

const PAPER_SIZES = new Set(['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'Legal', 'Letter', 'Tabloid']);
const DUPLEX_MODES = new Set(['simplex', 'longEdge', 'shortEdge']);
const SHEET_COUNTS = new Set([1, 2, 4, 6, 8, 9, 16]);
const MAX_PAGE_RANGE_ITEMS = 1000;
const MAX_PAGE_RANGE_LENGTH = 10000;

const PAPER_MEDIA_KEYWORDS = Object.freeze({
  iso_a3_297x420mm: 'A3',
  iso_a4_210x297mm: 'A4',
  iso_a5_148x210mm: 'A5',
  iso_a6_105x148mm: 'A6',
  'na_letter_8.5x11in': 'Letter',
  'na_legal_8.5x14in': 'Legal',
  'na_tabloid_11x17in': 'Tabloid'
});

function capability(status, extra = {}) {
  return { status, ...extra };
}

function readIppTokens(options, key) {
  const value = options?.[key];
  if (Array.isArray(value)) {
    const tokens = value.filter(item => typeof item === 'string' || typeof item === 'number')
      .map(item => String(item).trim()).filter(Boolean);
    return tokens.length ? tokens : null;
  }
  if (typeof value === 'string') {
    const tokens = value.split(/[\s,]+/).map(item => item.trim()).filter(Boolean);
    return tokens.length ? tokens : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return [String(value)];
  return null;
}

function readIppBoolean(options, key) {
  const value = options?.[key];
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return null;
}

function readIppIntegerSet(options, key, allowedValues) {
  const tokens = readIppTokens(options, key);
  if (!tokens) return null;
  const values = new Set();
  for (const token of tokens) {
    if (/^[1-9]\d*$/.test(token)) {
      const value = Number(token);
      if (Number.isSafeInteger(value)) values.add(value);
      continue;
    }
    const range = token.match(/^([1-9]\d*)-([1-9]\d*)$/);
    if (!range) continue;
    const lower = Number(range[1]);
    const upper = Number(range[2]);
    if (!Number.isSafeInteger(lower) || !Number.isSafeInteger(upper) || upper < lower || upper - lower > 1000) continue;
    for (let value = lower; value <= upper; value += 1) values.add(value);
  }
  const valuesAllowed = [...values].filter(value => allowedValues.has(value)).sort((a, b) => a - b);
  return valuesAllowed.length ? valuesAllowed : null;
}

function readIppCopiesRange(options) {
  const tokens = readIppTokens(options, 'copies-supported');
  if (!tokens || tokens.length !== 1) return null;
  const token = tokens[0];
  const match = token.match(/^([1-9]\d*)(?:-([1-9]\d*))?$/);
  if (!match) return null;
  const minimum = Number(match[1]);
  const maximum = Number(match[2] || match[1]);
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || maximum < minimum || maximum > 100000) return null;
  return { minimum, maximum };
}

function derivePrinterCapabilitySummary(options, platform = process.platform, evidenceSource = null) {
  const unknown = () => capability('unknown');
  const summary = {
    source: 'unknown',
    colour: unknown(),
    duplex: unknown(),
    pagesPerSheet: unknown(),
    paperSizes: unknown(),
    copies: unknown(),
    collation: unknown(),
    pageRanges: unknown(),
    orientation: unknown()
  };
  const source = platform === 'linux'
    ? 'linux-ipp'
    : platform === 'win32' && evidenceSource === 'windows-print-ticket'
      ? 'windows-print-ticket'
      : platform === 'darwin' && evidenceSource === 'macos-cups'
        ? 'macos-cups'
        : null;
  if (!source || !options || typeof options !== 'object' || Array.isArray(options)) return summary;

  const colourSupported = readIppBoolean(options, 'color-supported');
  if (colourSupported !== null) summary.colour = capability(colourSupported ? 'supported' : 'unsupported');

  const supportedSides = readIppTokens(options, 'sides-supported');
  if (supportedSides) {
    const knownModes = new Set(['one-sided', 'two-sided-long-edge', 'two-sided-short-edge']);
    const recognised = supportedSides.filter(value => knownModes.has(value));
    if (recognised.length) {
      const modes = [];
      if (recognised.includes('one-sided')) modes.push('simplex');
      if (recognised.includes('two-sided-long-edge')) modes.push('longEdge');
      if (recognised.includes('two-sided-short-edge')) modes.push('shortEdge');
      summary.duplex = capability(modes.some(value => value !== 'simplex') ? 'supported' : 'unsupported', { modes });
    }
  }

  const sheetValues = readIppIntegerSet(options, 'number-up-supported', SHEET_COUNTS);
  if (sheetValues) {
    summary.pagesPerSheet = capability(sheetValues.some(value => value > 1) ? 'supported' : 'unsupported', { values: sheetValues });
  }

  if (Array.isArray(options['media-supported']) && options['media-supported'].length === 0) {
    summary.paperSizes = capability('unsupported', { values: [] });
  } else {
    const mediaValues = readIppTokens(options, 'media-supported');
    if (mediaValues) {
      const paperSizes = [...new Set(mediaValues.map(value => PAPER_MEDIA_KEYWORDS[value]).filter(Boolean))];
      if (paperSizes.length) summary.paperSizes = capability('supported', { values: paperSizes });
    }
  }

  const copies = readIppCopiesRange(options);
  if (copies) {
    summary.copies = capability(copies.maximum > 1 ? 'supported' : 'unsupported', copies);
  }

  const collationValues = readIppTokens(options, 'multiple-document-handling-supported');
  if (collationValues) {
    const recognised = collationValues.filter(value =>
      value === 'separate-documents-collated-copies' ||
      value === 'separate-documents-uncollated-copies'
    );
    if (recognised.length) {
      summary.collation = capability(recognised.includes('separate-documents-collated-copies') ? 'supported' : 'unsupported');
    }
  }

  const pageRangesSupported = readIppBoolean(options, 'page-ranges-supported');
  if (pageRangesSupported !== null) summary.pageRanges = capability(pageRangesSupported ? 'supported' : 'unsupported');

  if (Array.isArray(options['orientation-requested-supported']) && options['orientation-requested-supported'].length === 0) {
    summary.orientation = capability('unsupported', { values: [] });
  } else {
    const orientationTokens = readIppTokens(options, 'orientation-requested-supported');
    if (orientationTokens) {
      const orientations = new Set();
      for (const value of orientationTokens) {
        if (value === '3' || value === 'portrait') orientations.add('portrait');
        if (value === '4' || value === '5' || value === 'landscape') orientations.add('landscape');
        if (value === '6') orientations.add('portrait');
      }
      if (orientations.size) summary.orientation = capability('supported', { values: [...orientations] });
    }
  }

  const discovered = Object.values(summary).some(value =>
    value && typeof value === 'object' && value.status !== 'unknown'
  );
  if (discovered) summary.source = source;
  return summary;
}

function getDirectPrintCapabilityBlockers(input, capabilities) {
  const blockers = [];
  const caps = capabilities && typeof capabilities === 'object' ? capabilities : {};
  if (input?.color === true && caps.colour?.status !== 'supported') blockers.push('colour');
  if (input?.duplexMode && input.duplexMode !== 'simplex' &&
      !(caps.duplex?.status === 'supported' && caps.duplex.modes?.includes(input.duplexMode))) blockers.push('duplex');
  const pagesPerSheet = Number(input?.pagesPerSheet ?? 1);
  if (pagesPerSheet > 1 &&
      !(caps.pagesPerSheet?.status === 'supported' && caps.pagesPerSheet.values?.includes(pagesPerSheet))) {
    blockers.push('pages per sheet');
  }
  const copies = Number(input?.copies ?? 1);
  if (copies > 1 &&
      !(caps.copies?.status === 'supported' && copies >= caps.copies.minimum && copies <= caps.copies.maximum)) {
    blockers.push('copies');
  }
  if (input?.collate === true && caps.collation?.status !== 'supported') blockers.push('collation');
  if (typeof input?.pageRange === 'string' && input.pageRange.trim() && caps.pageRanges?.status !== 'supported') {
    blockers.push('page ranges');
  }
  if (typeof input?.pageSize === 'string' &&
      !(caps.paperSizes?.status === 'supported' && caps.paperSizes.values?.includes(input.pageSize))) {
    blockers.push('paper size');
  }
  const orientation = input?.landscape === true ? 'landscape' : 'portrait';
  if (!(caps.orientation?.status === 'supported' && caps.orientation.values?.includes(orientation))) {
    blockers.push('orientation');
  }
  return blockers;
}


function parsePageRange(value, pageCount) {
  if (value === undefined || value === null || value === '') return [];
  if (typeof value !== 'string') {
    throw new TypeError('Page range must be entered as text.');
  }

  const range = value.trim();
  if (!range) return [];
  if (Buffer.byteLength(range, 'utf8') > MAX_PAGE_RANGE_LENGTH) {
    throw new RangeError('The page range is too long.');
  }
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 100000) {
    throw new RangeError('A valid document page count is required for a page range.');
  }

  const entries = range.split(',');
  if (entries.length > MAX_PAGE_RANGE_ITEMS) {
    throw new RangeError(`Too many page range entries; at most ${MAX_PAGE_RANGE_ITEMS} are allowed.`);
  }

  const pageRanges = entries.map((entry, index) => {
    const segment = entry.trim();
    if (!segment) {
      throw new TypeError(`Page range entry ${index + 1} is empty.`);
    }

    const match = segment.match(/^([1-9]\d*)\s*(?:-\s*([1-9]\d*))?$/);
    if (!match) {
      throw new TypeError('Enter page numbers or ranges separated by commas, such as 1-3, 5, 8-10.');
    }

    const from = Number(match[1]);
    const to = Number(match[2] || match[1]);
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to < from) {
      throw new RangeError(`Page range entry ${index + 1} is invalid or reversed.`);
    }
    if (to > pageCount) {
      throw new RangeError(`Page range entry ${index + 1} exceeds the document page count (${pageCount}).`);
    }

    return { from: from - 1, to: to - 1 };
  });

  const orderedRanges = [...pageRanges].sort((left, right) => left.from - right.from);
  for (let index = 1; index < orderedRanges.length; index += 1) {
    if (orderedRanges[index].from <= orderedRanges[index - 1].to) {
      throw new RangeError('Page ranges must not contain duplicate or overlapping pages.');
    }
  }

  return orderedRanges;
}

function coalesceAdjacentPageRanges(pageRanges) {
  return pageRanges.reduce((merged, range) => {
    const previous = merged[merged.length - 1];
    if (previous && previous.to + 1 === range.from) {
      previous.to = range.to;
    } else {
      merged.push({ ...range });
    }
    return merged;
  }, []);
}

function normalisePrintOptions(input, pageCount, availablePrinterNames, platform = process.platform) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Print settings are required.');
  }
  const names = Array.isArray(availablePrinterNames) ? availablePrinterNames : [];
  const deviceName = typeof input.deviceName === 'string' ? input.deviceName.trim() : '';
  if (!deviceName || !names.includes(deviceName)) throw new Error('The selected printer is not available.');
  const copies = input.copies === undefined ? 1 : Number(input.copies);
  if (!Number.isInteger(copies) || copies < 1 || copies > 99) {
    throw new RangeError('Copies must be a whole number between 1 and 99.');
  }
  const duplexMode = input.duplexMode === undefined ? 'simplex' : input.duplexMode;
  if (!DUPLEX_MODES.has(duplexMode)) throw new TypeError('The selected duplex mode is not supported.');
  const pagesPerSheet = input.pagesPerSheet === undefined ? 1 : Number(input.pagesPerSheet);
  if (!SHEET_COUNTS.has(pagesPerSheet)) throw new RangeError('Pages per sheet must be 1, 2, 4, 6, 9 or 16.');
  const pageSize = input.pageSize === undefined ? 'A4' : input.pageSize;
  if (!PAPER_SIZES.has(pageSize)) throw new TypeError('The selected paper size is not supported.');
  const pageRanges = coalesceAdjacentPageRanges(parsePageRange(input.pageRange, pageCount));
  if (platform === 'darwin' && pageRanges.length > 1) {
    throw new RangeError('macOS direct printing supports one page range at a time. Use the System Print Dialog for separate page ranges.');
  }
  return {
    silent: false,
    deviceName,
    copies,
    ...(pageRanges.length ? { pageRanges } : {}),
    color: input.color !== false,
    duplexMode,
    pagesPerSheet,
    pageSize,
    landscape: input.landscape === true,
    printBackground: input.printBackground === true,
    collate: input.collate === true,
    margins: { marginType: 'none' }
  };
}

module.exports = {
  parsePageRange,
  normalisePrintOptions,
  PAPER_SIZES,
  DUPLEX_MODES,
  SHEET_COUNTS,
  MAX_PAGE_RANGE_ITEMS,
  MAX_PAGE_RANGE_LENGTH,
  derivePrinterCapabilitySummary,
  getDirectPrintCapabilityBlockers
};
