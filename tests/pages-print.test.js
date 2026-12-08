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
    silent: false,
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


test('normal print submission keeps the operating-system print dialog visible', () => {
  const options = print.normalisePrintOptions({
    deviceName: 'Office_Printer',
    copies: 1
  }, 1, ['Office_Printer']);

  assert.equal(options.silent, false);
  assert.equal(options.deviceName, 'Office_Printer');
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


test('printer capability discovery reads only explicit Linux IPP attributes and never forwards raw printer options', () => {
  const capabilities = print.derivePrinterCapabilitySummary({
    'color-supported': 'true',
    'sides-supported': 'one-sided,two-sided-long-edge,two-sided-short-edge',
    'number-up-supported': '1,2,4,8',
    'media-supported': 'iso_a4_210x297mm,na_letter_8.5x11in,na_tabloid_11x17in',
    'copies-supported': '1-99',
    'multiple-document-handling-supported': 'separate-documents-collated-copies,separate-documents-uncollated-copies',
    'page-ranges-supported': 'true',
    'orientation-requested-supported': '3,4,5,6',
    'device-uri': 'ipp://private-printer.invalid/queue',
    'printer-commands': 'vendor-private-command',
    'printer-location': 'Private Office'
  }, 'linux');
  assert.equal(capabilities.source, 'linux-ipp');
  assert.deepEqual(capabilities.colour, { status: 'supported' });
  assert.deepEqual(capabilities.duplex, { status: 'supported', modes: ['simplex', 'longEdge', 'shortEdge'] });
  assert.deepEqual(capabilities.pagesPerSheet, { status: 'supported', values: [1, 2, 4, 8] });
  assert.deepEqual(capabilities.paperSizes, { status: 'supported', values: ['A4', 'Letter', 'Tabloid'] });
  assert.deepEqual(capabilities.copies, { status: 'supported', minimum: 1, maximum: 99 });
  assert.deepEqual(capabilities.collation, { status: 'supported' });
  assert.deepEqual(capabilities.pageRanges, { status: 'supported' });
  assert.deepEqual(capabilities.orientation, { status: 'supported', values: ['portrait', 'landscape'] });
  assert.equal(JSON.stringify(capabilities).includes('device-uri'), false);
  assert.equal(JSON.stringify(capabilities).includes('private-printer'), false);
  assert.equal(JSON.stringify(capabilities).includes('vendor-private-command'), false);
  assert.equal(JSON.stringify(capabilities).includes('Private Office'), false);
});

test('missing, unfamiliar and non-Linux printer options remain unknown rather than guessed', () => {
  const options = {
    'printer-make-and-model': 'Colour Duplex Laser Printer',
    'printer-info': 'Supports colour, duplex and 16-up',
    'device-uri': 'dnssd://private-device.invalid/queue'
  };
  const linux = print.derivePrinterCapabilitySummary(options, 'linux');
  assert.equal(linux.source, 'unknown');
  for (const name of ['colour', 'duplex', 'pagesPerSheet', 'paperSizes', 'copies', 'collation', 'pageRanges']) {
    assert.equal(linux[name].status, 'unknown', `${name} must remain unknown without an explicit supported attribute`);
  }
  const windows = print.derivePrinterCapabilitySummary({
    'color-supported': 'true',
    'sides-supported': 'two-sided-long-edge'
  }, 'win32');
  assert.equal(windows.source, 'unknown');
  assert.equal(windows.colour.status, 'unknown');
  assert.equal(windows.duplex.status, 'unknown');
});

test('printer capability discovery reports explicit unsupported values separately from unknown', () => {
  const capabilities = print.derivePrinterCapabilitySummary({
    'color-supported': 'false',
    'sides-supported': 'one-sided',
    'number-up-supported': '1',
    'media-supported': 'iso_a4_210x297mm',
    'copies-supported': '1-1',
    'multiple-document-handling-supported': 'separate-documents-uncollated-copies',
    'page-ranges-supported': 'false',
    'orientation-requested-supported': '3'
  }, 'linux');
  assert.deepEqual(capabilities.colour, { status: 'unsupported' });
  assert.deepEqual(capabilities.duplex, { status: 'unsupported', modes: ['simplex'] });
  assert.deepEqual(capabilities.pagesPerSheet, { status: 'unsupported', values: [1] });
  assert.deepEqual(capabilities.paperSizes, { status: 'supported', values: ['A4'] });
  assert.deepEqual(capabilities.copies, { status: 'unsupported', minimum: 1, maximum: 1 });
  assert.deepEqual(capabilities.collation, { status: 'unsupported' });
  assert.deepEqual(capabilities.pageRanges, { status: 'unsupported' });
  assert.deepEqual(capabilities.orientation, { status: 'supported', values: ['portrait'] });
});

test('direct print blocks unconfirmed requested options and allows only explicitly supported values', () => {
  const capabilities = print.derivePrinterCapabilitySummary({
    'color-supported': 'true',
    'sides-supported': 'one-sided,two-sided-long-edge',
    'number-up-supported': '1,2,4',
    'media-supported': 'iso_a4_210x297mm,na_letter_8.5x11in',
    'copies-supported': '1-10',
    'multiple-document-handling-supported': 'separate-documents-collated-copies',
    'orientation-requested-supported': '3,4'
  }, 'linux');
  const request = { color: true, duplexMode: 'longEdge', pagesPerSheet: 2, copies: 2, collate: true, pageSize: 'A4', landscape: true, pageRange: '' };
  assert.deepEqual(print.getDirectPrintCapabilityBlockers(request, capabilities), []);
  assert.deepEqual(print.getDirectPrintCapabilityBlockers({ ...request, duplexMode: 'shortEdge' }, capabilities), ['duplex']);
  assert.deepEqual(print.getDirectPrintCapabilityBlockers({ ...request, pagesPerSheet: 9 }, capabilities), ['pages per sheet']);
  assert.deepEqual(print.getDirectPrintCapabilityBlockers({ ...request, copies: 11 }, capabilities), ['copies']);
  assert.deepEqual(print.getDirectPrintCapabilityBlockers({ ...request, pageRange: '1-2' }, capabilities), ['page ranges']);
  assert.deepEqual(print.getDirectPrintCapabilityBlockers({ ...request, pageSize: 'Legal' }, capabilities), ['paper size']);
  const unknown = print.derivePrinterCapabilitySummary({}, 'darwin');
  assert.ok(print.getDirectPrintCapabilityBlockers(request, unknown).length > 0);
});
