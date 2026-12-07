'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const print = require('../src/pages-print');

test('accepts an empty page range as all pages and converts a one-based range for Electron', () => {
  assert.deepEqual(print.parsePageRange('', 8), []);
  assert.deepEqual(print.parsePageRange('3', 8), [{ from: 2, to: 2 }]);
  assert.deepEqual(print.parsePageRange('2-4', 8), [{ from: 1, to: 3 }]);
});

test('rejects malformed, reversed and out-of-document page ranges', () => {
  for (const range of ['0', '4-2', '1,,3', 'abc', '-2', '2-']) {
    assert.throws(() => print.parsePageRange(range, 8));
  }
  assert.throws(() => print.parsePageRange('2-9', 8), /page count/i);
});


test('accepts comma-separated page numbers and ranges with optional surrounding whitespace', () => {
  assert.deepEqual(print.parsePageRange('1-3, 5, 8-10', 10), [
    { from: 0, to: 2 },
    { from: 4, to: 4 },
    { from: 7, to: 9 }
  ]);
  assert.deepEqual(print.parsePageRange(' 1 - 3, 5, 8 - 10 ', 10), [
    { from: 0, to: 2 },
    { from: 4, to: 4 },
    { from: 7, to: 9 }
  ]);
});

test('rejects empty, duplicate, overlapping and excessively long page-range lists', () => {
  for (const range of ['1,,3', '1,', ',1', '1,1', '1-3,3-5', '1-4,2', '1-3, 11', '1-3,,5']) {
    assert.throws(() => print.parsePageRange(range, 10));
  }
  assert.throws(() => print.parsePageRange('1,'.repeat(1001) + '1', 10000), /too many|long/i);
});

test('normalises validated native printer options', () => {
  assert.deepEqual(print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    copies: 2,
    pageRange: '2-4',
    color: false,
    duplexMode: 'longEdge',
    pagesPerSheet: 2,
    pageSize: 'A4',
    landscape: true,
    printBackground: true,
    collate: true
  }, 8, ['Office_Printer']), {
    silent: true,
    deviceName: 'Office_Printer',
    copies: 2,
    pageRanges: [{ from: 1, to: 3 }],
    color: false,
    duplexMode: 'longEdge',
    pagesPerSheet: 2,
    pageSize: 'A4',
    landscape: true,
    printBackground: true,
    collate: true,
    margins: { marginType: 'none' }
  });
});

test('rejects missing printers and unsafe print settings', () => {
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'missing' }, 3, ['available']), /printer/i);
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'available', copies: 0 }, 3, ['available']), /copies/i);
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'available', copies: 100 }, 3, ['available']), /copies/i);
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'available', duplexMode: 'auto' }, 3, ['available']), /duplex/i);
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'available', pageSize: 'EXECUTABLE' }, 3, ['available']), /paper size/i);
  assert.throws(() => print.normalisePrintOptions({ deviceName: 'available', pagesPerSheet: 3 }, 3, ['available']), /pages per sheet/i);
});


test('passes multiple validated page ranges to the native printer options', () => {
  const options = print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    pageRange: '1-3, 5, 8-10'
  }, 10, ['Office_Printer']);
  assert.deepEqual(options.pageRanges, [
    { from: 0, to: 2 },
    { from: 4, to: 4 },
    { from: 7, to: 9 }
  ]);
});


test('rejects non-text and overlong page-range input instead of treating it as all pages', () => {
  assert.throws(() => print.parsePageRange(3, 8), /text|string/i);
  assert.throws(() => print.parsePageRange(['1-3'], 8), /text|string/i);
  assert.throws(() => print.parsePageRange('1'.repeat(10001), 100000), /too long|length/i);
});


test('coalesces adjacent page ranges for macOS direct printing', () => {
  const options = print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    pageRange: '1-3, 4-5'
  }, 10, ['Office_Printer'], 'darwin');
  assert.deepEqual(options.pageRanges, [{ from: 0, to: 4 }]);
});

test('rejects separate page ranges for macOS direct printing instead of silently omitting them', () => {
  assert.throws(() => print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    pageRange: '1-3, 5, 8-10'
  }, 10, ['Office_Printer'], 'darwin'), /macOS.*one page range|one page range.*macOS/i);
});

test('sorts page selections into physical document order regardless of entry order', () => {
  assert.deepEqual(print.parsePageRange('5, 1-3, 8', 10), [
    { from: 0, to: 2 },
    { from: 4, to: 4 },
    { from: 7, to: 7 }
  ]);
});

test('coalesces unordered but adjacent selections before macOS direct printing', () => {
  const options = print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    pageRange: '5, 1-3, 4'
  }, 10, ['Office_Printer'], 'darwin');
  assert.deepEqual(options.pageRanges, [{ from: 0, to: 4 }]);
});
