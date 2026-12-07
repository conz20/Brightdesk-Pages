'use strict';

const PAPER_SIZES = new Set(['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'Legal', 'Letter', 'Tabloid']);
const DUPLEX_MODES = new Set(['simplex', 'longEdge', 'shortEdge']);
const SHEET_COUNTS = new Set([1, 2, 4, 6, 9, 16]);

function parsePageRange(value, pageCount) {
  const range = typeof value === 'string' ? value.trim() : '';
  if (!range) return [];
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 100000) {
    throw new RangeError('A valid document page count is required for a page range.');
  }
  const match = range.match(/^([1-9]\d*)(?:-([1-9]\d*))?$/);
  if (!match) throw new TypeError('Enter one page number or a single page range, such as 2-4.');
  const from = Number(match[1]);
  const to = Number(match[2] || match[1]);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to < from) {
    throw new RangeError('The page range is invalid or reversed.');
  }
  if (to > pageCount) throw new RangeError(`The page range exceeds the document page count (${pageCount}).`);
  return [{ from: from - 1, to: to - 1 }];
}

function normalisePrintOptions(input, pageCount, availablePrinterNames) {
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
  const pageRanges = parsePageRange(input.pageRange, pageCount);
  return {
    silent: true,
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

module.exports = { parsePageRange, normalisePrintOptions, PAPER_SIZES, DUPLEX_MODES, SHEET_COUNTS };
