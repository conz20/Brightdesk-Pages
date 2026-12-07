'use strict';

const PAPER_SIZES = new Set(['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'Legal', 'Letter', 'Tabloid']);
const DUPLEX_MODES = new Set(['simplex', 'longEdge', 'shortEdge']);
const SHEET_COUNTS = new Set([1, 2, 4, 6, 9, 16]);
const MAX_PAGE_RANGE_ITEMS = 1000;
const MAX_PAGE_RANGE_LENGTH = 10000;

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

function requireReportedCapability(capability, value, label, isDefault) {
  if (!capability || capability.status === 'unknown') {
    if (isDefault) return false;
    throw new Error(`The selected printer has not reported support for ${label}. Use the System Print Dialog.`);
  }
  const inReportedRange = Number.isInteger(value) &&
    Number.isInteger(capability.min) &&
    Number.isInteger(capability.max) &&
    value >= capability.min &&
    value <= capability.max;
  const explicitlyListed = capability.values?.includes(value) || capability.modes?.includes(value);
  if (capability.status !== 'supported' || (!inReportedRange && !explicitlyListed)) {
    if (isDefault && capability.status === 'unsupported') return false;
    throw new Error(`The selected printer has not reported support for ${label}. Use the System Print Dialog.`);
  }
  return true;
}

function normalisePrintOptions(input, pageCount, availablePrinterNames, platform = process.platform, printerCapabilities = null) {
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

  const options = {
    silent: true,
    deviceName,
    ...(pageRanges.length ? { pageRanges } : {}),
    landscape: input.landscape === true,
    printBackground: input.printBackground === true,
    margins: { marginType: 'none' }
  };

  if (!printerCapabilities) {
    return {
      ...options,
      copies,
      color: input.color !== false,
      duplexMode,
      pagesPerSheet,
      pageSize,
      collate: input.collate === true
    };
  }

  const selectedColourMode = input.color === false ? 'grayscale' : 'colour';
  if (requireReportedCapability(printerCapabilities.copies, copies, 'the requested copy count', copies === 1)) {
    const { min = 1, max = 99 } = printerCapabilities.copies;
    if (copies < min || copies > max) {
      throw new RangeError(`This printer reports a copies range of ${min} to ${max}.`);
    }
    options.copies = copies;
  }
  if (requireReportedCapability(printerCapabilities.color, selectedColourMode, 'the requested colour mode', input.color !== false)) {
    options.color = selectedColourMode === 'colour';
  }
  if (requireReportedCapability(printerCapabilities.duplex, duplexMode, 'the requested two-sided mode', duplexMode === 'simplex')) {
    options.duplexMode = duplexMode;
  }
  if (requireReportedCapability(printerCapabilities.pagesPerSheet, pagesPerSheet, 'the requested pages-per-sheet setting', pagesPerSheet === 1)) {
    options.pagesPerSheet = pagesPerSheet;
  }
  if (requireReportedCapability(printerCapabilities.collate, input.collate === true, 'collation', input.collate !== false)) {
    options.collate = input.collate === true;
  }
  if (printerCapabilities.paperSizes?.status === 'supported' && printerCapabilities.paperSizes.values?.includes(pageSize)) {
    options.pageSize = pageSize;
  } else if (printerCapabilities.paperSizes?.status === 'supported') {
    throw new Error(`This printer has not reported support for ${pageSize} paper. Use the System Print Dialog.`);
  }

  return options;
}

module.exports = {
  parsePageRange,
  normalisePrintOptions,
  PAPER_SIZES,
  DUPLEX_MODES,
  SHEET_COUNTS,
  MAX_PAGE_RANGE_ITEMS,
  MAX_PAGE_RANGE_LENGTH
};
