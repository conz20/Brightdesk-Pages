'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const print = require('../src/pages-print');
const {
  normaliseWindowsPrintCapabilities,
  normaliseMacOSPrinterCapabilities
} = require('../src/native-printer-capability-normalizer');

test('Windows PrintCapabilities values are mapped from explicit driver evidence only', () => {
  const options = normaliseWindowsPrintCapabilities({
    colour: ['Color', 'Grayscale'],
    duplex: ['OneSided', 'TwoSidedLongEdge', 'TwoSidedShortEdge'],
    pagesPerSheet: [1, 2, 4, 9],
    mediaSizes: ['ISOA4', 'NorthAmericaLetter', 'NorthAmericaLegal', 'NorthAmericaTabloid', 'VendorCustomPaper'],
    maxCopyCount: 99,
    collation: ['Collated', 'Uncollated'],
    orientation: ['Portrait', 'Landscape', 'ReverseLandscape'],
    pageRanges: true,
    printerUri: 'ipp://private-printer.invalid/queue',
    driverName: 'Private printer driver'
  });
  assert.deepEqual(options, {
    'color-supported': true,
    'sides-supported': ['one-sided', 'two-sided-long-edge', 'two-sided-short-edge'],
    'number-up-supported': [1, 2, 4, 9],
    'media-supported': ['iso_a4_210x297mm', 'na_letter_8.5x11in', 'na_legal_8.5x14in', 'na_tabloid_11x17in'],
    'copies-supported': '1-99',
    'multiple-document-handling-supported': ['separate-documents-collated-copies', 'separate-documents-uncollated-copies'],
    'orientation-requested-supported': [3, 4, 5]
  });
  assert.equal(JSON.stringify(options).includes('private-printer'), false);
  assert.equal(JSON.stringify(options).includes('Private printer'), false);
  const summary = print.derivePrinterCapabilitySummary(options, 'win32', 'windows-print-ticket');
  assert.equal(summary.source, 'windows-print-ticket');
  assert.equal(summary.colour.status, 'supported');
  assert.deepEqual(summary.duplex.modes, ['simplex', 'longEdge', 'shortEdge']);
  assert.deepEqual(summary.pagesPerSheet.values, [1, 2, 4, 9]);
  assert.deepEqual(summary.paperSizes.values, ['A4', 'Letter', 'Legal', 'Tabloid']);
  assert.deepEqual(summary.orientation.values, ['portrait', 'landscape']);
});

test('Windows missing PrintCapabilities remain unknown and do not expose driver metadata', () => {
  assert.equal(normaliseWindowsPrintCapabilities(null), null);
  assert.equal(normaliseWindowsPrintCapabilities({}), null);
  assert.deepEqual(normaliseWindowsPrintCapabilities({
    colour: [], duplex: [], pagesPerSheet: [], mediaSizes: [], collation: [], orientation: [],
    maxCopyCount: null, printerUri: 'ipp://private.invalid/queue'
  }), { 'color-supported': false });
  const summary = print.derivePrinterCapabilitySummary({}, 'win32', 'windows-print-ticket');
  assert.equal(summary.source, 'unknown');
  for (const key of ['colour', 'duplex', 'pagesPerSheet', 'paperSizes', 'copies', 'collation', 'pageRanges', 'orientation']) {
    assert.equal(summary[key].status, 'unknown');
  }
});

test('Windows PrintCapabilities parser rejects malformed, out-of-range and unfamiliar values', () => {
  const options = normaliseWindowsPrintCapabilities({
    colour: ['Color', { bad: true }],
    duplex: ['TwoSidedLongEdge', 'VendorDuplex'],
    pagesPerSheet: [1, 2, 4, 999999, '8'],
    mediaSizes: ['ISOA4', 'CustomVendorTray'],
    maxCopyCount: 100001,
    collation: ['VendorCollation'],
    orientation: ['Portrait', 'VendorOrientation']
  });
  assert.deepEqual(options, {
    'color-supported': false,
    'sides-supported': ['two-sided-long-edge'],
    'number-up-supported': [1, 2, 4],
    'media-supported': ['iso_a4_210x297mm'],
    'orientation-requested-supported': [3]
  });
});

test('macOS CUPS response is restricted to recognised supported IPP attributes', () => {
  const options = normaliseMacOSPrinterCapabilities({
    'color-supported': true,
    'sides-supported': ['one-sided', 'two-sided-long-edge'],
    'number-up-supported': [1, 2, 4],
    'media-supported': ['iso_a4_210x297mm', 'na_letter_8.5x11in'],
    'copies-supported': '1-20',
    'multiple-document-handling-supported': ['separate-documents-collated-copies'],
    'page-ranges-supported': true,
    'orientation-requested-supported': [3, 4],
    'printer-uri-supported': 'ipp://private-printer.invalid/queue',
    'printer-commands': ['vendor-command'],
    'printer-location': 'Private office',
    'device-uri': 'socket://private.invalid'
  });
  assert.deepEqual(options, {
    'color-supported': true,
    'sides-supported': ['one-sided', 'two-sided-long-edge'],
    'number-up-supported': [1, 2, 4],
    'media-supported': ['iso_a4_210x297mm', 'na_letter_8.5x11in'],
    'copies-supported': '1-20',
    'multiple-document-handling-supported': ['separate-documents-collated-copies'],
    'page-ranges-supported': true,
    'orientation-requested-supported': [3, 4]
  });
  const summary = print.derivePrinterCapabilitySummary(options, 'darwin', 'macos-cups');
  assert.equal(summary.source, 'macos-cups');
  assert.equal(summary.colour.status, 'supported');
  assert.deepEqual(summary.paperSizes.values, ['A4', 'Letter']);
  assert.equal(summary.copies.maximum, 20);
});

test('macOS CUPS response rejects malformed and oversized attributes rather than guessing', () => {
  assert.equal(normaliseMacOSPrinterCapabilities(null), null);
  assert.equal(normaliseMacOSPrinterCapabilities({ 'printer-uri-supported': 'ipp://private.invalid' }), null);
  const options = normaliseMacOSPrinterCapabilities({
    'color-supported': 'true',
    'sides-supported': ['two-sided-long-edge', { vendor: 'value' }, 'vendor-secret'],
    'number-up-supported': [1, 2, 4, 999999],
    'media-supported': ['iso_a4_210x297mm', 'x'.repeat(600)],
    'copies-supported': '1-999999999999',
    'page-ranges-supported': false,
    'orientation-requested-supported': [3, 4, 5, 1000]
  });
  assert.deepEqual(options, {
    'sides-supported': ['two-sided-long-edge'],
    'number-up-supported': [1, 2, 4],
    'media-supported': ['iso_a4_210x297mm'],
    'page-ranges-supported': false,
    'orientation-requested-supported': [3, 4, 5]
  });
});

test('platform-specific native evidence is required; Electron option bags cannot enable Windows or macOS controls', () => {
  const options = {
    'color-supported': true,
    'sides-supported': ['two-sided-long-edge'],
    'number-up-supported': [1, 2, 4],
    'media-supported': ['iso_a4_210x297mm'],
    'copies-supported': '1-10',
    'multiple-document-handling-supported': ['separate-documents-collated-copies'],
    'page-ranges-supported': true,
    'orientation-requested-supported': [3, 4]
  };
  assert.equal(print.derivePrinterCapabilitySummary(options, 'win32').source, 'unknown');
  assert.equal(print.derivePrinterCapabilitySummary(options, 'darwin').source, 'unknown');
  assert.equal(print.derivePrinterCapabilitySummary(options, 'win32', 'macos-cups').source, 'unknown');
  assert.equal(print.derivePrinterCapabilitySummary(options, 'darwin', 'windows-print-ticket').source, 'unknown');
});
