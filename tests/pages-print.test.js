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
  for (const range of ['0', '4-2', '1,3', '2 - 4', 'abc', '-2', '2-']) {
    assert.throws(() => print.parsePageRange(range, 8));
  }
  assert.throws(() => print.parsePageRange('2-9', 8), /page count/i);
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
