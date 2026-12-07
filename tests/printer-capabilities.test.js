'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalisePrinterCapabilities } = require('../src/printer-capabilities');

test('marks capabilities unknown when the driver reports no standard support keys', () => {
  const result = normalisePrinterCapabilities({
    'device-uri': 'ipp://private-printer.local/ipp/print',
    printerName: 'Internal Queue',
    copies: '99',
    duplex: 'two-sided-long-edge',
    color: 'true',
    'number-up': '4'
  });

  assert.deepEqual(result, {
    copies: { status: 'unknown', min: null, max: null },
    color: { status: 'unknown', modes: [] },
    duplex: { status: 'unknown', modes: [] },
    pagesPerSheet: { status: 'unknown', values: [] },
    collate: { status: 'unknown', values: [] },
    paperSizes: { status: 'unknown', values: [] }
  });
  assert.doesNotMatch(JSON.stringify(result), /device-uri|private-printer|Internal Queue/);
});

test('normalises standard IPP capability values into a safe allowlisted summary', () => {
  const result = normalisePrinterCapabilities({
    'copies-supported': '1-25',
    'print-color-mode-supported': ['monochrome', 'color'],
    'sides-supported': ['one-sided', 'two-sided-long-edge', 'two-sided-short-edge'],
    'number-up-supported': ['1', '2', '4', '6', '9', '16', '64'],
    'multiple-document-handling-supported': ['separate-documents-collated-copies', 'separate-documents-uncollated-copies'],
    'media-supported': ['iso_a4_210x297mm', 'na_letter_8.5x11in', 'iso_a3_297x420mm', 'custom_media_foo']
  });

  assert.deepEqual(result, {
    copies: { status: 'supported', min: 1, max: 25 },
    color: { status: 'supported', modes: ['colour', 'grayscale'] },
    duplex: { status: 'supported', modes: ['simplex', 'longEdge', 'shortEdge'] },
    pagesPerSheet: { status: 'supported', values: [1, 2, 4, 6, 9, 16] },
    collate: { status: 'supported', values: [true, false] },
    paperSizes: { status: 'supported', values: ['A3', 'A4', 'Letter'] }
  });
});

test('marks explicitly empty or unsupported capability lists unsupported', () => {
  const result = normalisePrinterCapabilities({
    'print-color-mode-supported': [],
    'sides-supported': ['one-sided'],
    'number-up-supported': ['64'],
    'media-supported': ['custom_media_foo']
  });

  assert.deepEqual(result.color, { status: 'unsupported', modes: [] });
  assert.deepEqual(result.duplex, { status: 'supported', modes: ['simplex'] });
  assert.deepEqual(result.pagesPerSheet, { status: 'unsupported', values: [] });
  assert.deepEqual(result.paperSizes, { status: 'unsupported', values: [] });
  assert.equal(result.copies.status, 'unknown');
});

test('does not trust malformed values or infer capability from current printer settings', () => {
  const result = normalisePrinterCapabilities({
    'sides-supported': { unexpected: 'two-sided-long-edge' },
    'print-color-mode-supported': true,
    'number-up-supported': ['2', '4', '999'],
    'copies-supported': '1-999999',
    'media-supported': ['iso_a4_210x297mm']
  });

  assert.deepEqual(result.duplex, { status: 'unknown', modes: [] });
  assert.deepEqual(result.color, { status: 'unknown', modes: [] });
  assert.deepEqual(result.pagesPerSheet, { status: 'supported', values: [2, 4] });
  assert.deepEqual(result.copies, { status: 'unknown', min: null, max: null });
  assert.deepEqual(result.paperSizes, { status: 'supported', values: ['A4'] });
});
