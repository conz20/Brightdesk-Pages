'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const print = require('../src/pages-print');
const {
  normaliseWindowsPrintCapabilities,
  normaliseMacOSPrinterCapabilities
} = require('../src/native-printer-capability-normalizer');
const {
  cleanPrinterNames,
  getPrinterCapabilityHelperPaths,
  parseWindowsPrinterCapabilitiesResponse,
  parseMacOSPrinterCapabilitiesResponse
} = require('../src/native-printer-capability-provider');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { queryNativePrinterCapabilities } = require('../src/native-printer-capability-provider');

test('native and visible print controls share the same supported pages-per-sheet values', () => {
  const normalizer = fs.readFileSync(path.join(__dirname, '../src/native-printer-capability-normalizer.js'), 'utf8');
  const printSource = fs.readFileSync(path.join(__dirname, '../src/pages-print.js'), 'utf8');
  const nativeValues = normalizer.match(/const ALLOWED_N_UP = new Set\(\[([^\]]+)\]\)/)?.[1];
  const printValues = printSource.match(/const SHEET_COUNTS = new Set\(\[([^\]]+)\]\)/)?.[1];
  assert.ok(nativeValues && printValues);
  const parse = value => value.split(',').map(item => Number(item.trim()));
  assert.deepEqual(parse(nativeValues), parse(printValues));
});

test('Windows printer helper loads the documented System.Printing assembly before using LocalPrintServer', () => {
  const helper = fs.readFileSync(path.join(__dirname, '../src/native/windows/printer-capabilities.ps1'), 'utf8');
  assert.match(helper, /Add-Type -AssemblyName System\.Printing/);
  assert.match(helper, /Add-Type -AssemblyName ReachFramework/);
});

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
  }), {
    'color-supported': false,
    'sides-supported': ['one-sided'],
    'number-up-supported': [1],
    'media-supported': [],
    'multiple-document-handling-supported': ['separate-documents-uncollated-copies'],
    'orientation-requested-supported': []
  });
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


test('Windows native helper responses are matched only to requested printer names and sanitised', () => {
  const response = JSON.stringify({
    schema: 1,
    printers: [
      { name: 'Office Printer', capabilities: {
        colour: ['Color', 'Grayscale'],
        duplex: ['OneSided', 'TwoSidedLongEdge'],
        pagesPerSheet: [1, 2, 4],
        mediaSizes: ['ISOA4'],
        maxCopyCount: 25,
        collation: ['Collated'],
        orientation: ['Portrait', 'Landscape'],
        driverPrivateData: 'do not forward'
      } },
      { name: 'Unrequested Printer', capabilities: { colour: ['Color'] } },
      { name: 'Office Printer', capabilities: { colour: ['Color'] } }
    ]
  });
  const result = parseWindowsPrinterCapabilitiesResponse(response, ['Office Printer']);
  assert.equal(result.size, 1);
  assert.deepEqual(result.get('Office Printer'), {
    source: 'windows-print-ticket',
    options: {
      'color-supported': true,
      'sides-supported': ['one-sided', 'two-sided-long-edge'],
      'number-up-supported': [1, 2, 4],
      'media-supported': ['iso_a4_210x297mm'],
      'copies-supported': '1-25',
      'multiple-document-handling-supported': ['separate-documents-collated-copies'],
      'orientation-requested-supported': [3, 4]
    }
  });
});

test('macOS native helper responses retain only the requested queue and supported IPP fields', () => {
  const response = JSON.stringify({ printers: [
    { name: 'Studio Queue', capabilities: {
      'color-supported': true,
      'sides-supported': ['one-sided', 'two-sided-short-edge'],
      'number-up-supported': [1, 2],
      'media-supported': ['iso_a4_210x297mm'],
      'copies-supported': '1-5',
      'page-ranges-supported': true,
      'orientation-requested-supported': [3, 4],
      'printer-uri-supported': 'ipp://private.invalid/queue'
    } },
    { name: 'Other Queue', capabilities: { 'color-supported': true } }
  ] });
  const result = parseMacOSPrinterCapabilitiesResponse(response, ['Studio Queue']);
  assert.equal(result.size, 1);
  assert.equal(result.get('Studio Queue').source, 'macos-cups');
  assert.equal(JSON.stringify(result.get('Studio Queue')).includes('private.invalid'), false);
  assert.equal(result.get('Studio Queue').options['page-ranges-supported'], true);
});

test('native helper paths stay inside app resources or the local source tree', () => {
  const path = require('node:path');
  assert.equal(
    getPrinterCapabilityHelperPaths({ platform: 'win32', isPackaged: true, resourcesPath: 'C:/Brightdesk/resources' }).windowsScript,
    path.join('C:/Brightdesk/resources', 'native', 'windows', 'printer-capabilities.ps1')
  );
  assert.equal(
    getPrinterCapabilityHelperPaths({ platform: 'darwin', isPackaged: true, resourcesPath: '/Applications/Pages.app/Contents/Resources' }).macExecutable,
    path.join('/Applications/Pages.app/Contents/Resources', 'native', 'macos', 'brightdesk-printer-capabilities')
  );
  assert.equal(
    getPrinterCapabilityHelperPaths({ platform: 'darwin', sourceRoot: '/work/Pages' }).macExecutable,
    path.join('/work/Pages', 'release', 'native', 'macos', 'brightdesk-printer-capabilities')
  );
});

test('native printer names are bounded, de-duplicated and reject control characters', () => {
  assert.deepEqual(cleanPrinterNames(['Queue A', 'Queue A', '', 'Queue ' + String.fromCharCode(10) + 'B', 'Queue B']), ['Queue A', 'Queue B']);
  assert.equal(cleanPrinterNames(['x'.repeat(257)]).length, 0);
  assert.equal(cleanPrinterNames(Array.from({ length: 100 }, (_, index) => 'Queue ' + index)).length, 64);
});

test('malformed native helper output fails closed to an empty capability map', () => {
  assert.equal(parseWindowsPrinterCapabilitiesResponse('not json', ['Office Printer']).size, 0);
  assert.equal(parseMacOSPrinterCapabilitiesResponse('{"printers":[]}', ['Office Printer']).size, 0);
  assert.equal(parseWindowsPrinterCapabilitiesResponse(JSON.stringify({ schema: 2, printers: [] }), ['Office Printer']).size, 0);
});


function fakeNativeSpawn(output, exitCode = 0, calls = []) {
  return (executable, args, spawnOptions) => {
    calls.push({ executable, args, spawnOptions });
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.kill = () => { child.wasKilled = true; };
    queueMicrotask(() => {
      if (output !== null) child.stdout.emit('data', Buffer.from(output));
      child.emit('close', exitCode);
    });
    return child;
  };
}

test('Windows provider invokes PowerShell with a bounded encoded printer list and no shell', async () => {
  const calls = [];
  const output = JSON.stringify({ schema: 1, printers: [{
    name: 'Office Printer', capabilities: { colour: ['Color'], duplex: ['TwoSidedLongEdge'], mediaSizes: ['ISOA4'], maxCopyCount: 5 }
  }] });
  const result = await queryNativePrinterCapabilities(['Office Printer'], 'win32', {
    sourceRoot: '/repo', powershellPath: 'powershell.exe', spawnImpl: fakeNativeSpawn(output, 0, calls), timeoutMs: 1000
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].executable, 'powershell.exe');
  assert.equal(calls[0].spawnOptions.shell, false);
  assert.equal(calls[0].spawnOptions.windowsHide, true);
  assert.ok(calls[0].args.includes('-NoProfile'));
  assert.ok(calls[0].args.includes('-ExecutionPolicy'));
  assert.ok(calls[0].args.includes('RemoteSigned'));
  const encodedAt = calls[0].args.indexOf('-PrinterNamesBase64') + 1;
  assert.equal(Buffer.from(calls[0].args[encodedAt], 'base64').toString('utf8'), '["Office Printer"]');
  assert.equal(result.get('Office Printer').source, 'windows-print-ticket');
});

test('macOS provider invokes the packaged helper without a shell and maps only supported IPP evidence', async () => {
  const calls = [];
  const output = JSON.stringify({ printers: [{
    name: 'Studio Queue', capabilities: {
      'color-supported': true,
      'sides-supported': ['two-sided-long-edge'],
      'media-supported': ['iso_a4_210x297mm'],
      'copies-supported': '1-4',
      'orientation-requested-supported': [3, 4]
    }
  }] });
  const result = await queryNativePrinterCapabilities(['Studio Queue'], 'darwin', {
    isPackaged: true,
    resourcesPath: '/Applications/Pages.app/Contents/Resources',
    spawnImpl: fakeNativeSpawn(output, 0, calls),
    timeoutMs: 1000
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].executable, '/Applications/Pages.app/Contents/Resources/native/macos/brightdesk-printer-capabilities');
  assert.deepEqual(calls[0].args, ['Studio Queue']);
  assert.equal(calls[0].spawnOptions.shell, false);
  assert.equal(result.get('Studio Queue').source, 'macos-cups');
});

test('native capability provider returns unknown on timeout or helper failure', async () => {
  let killed = false;
  const slowSpawn = () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.kill = () => { killed = true; };
    return child;
  };
  const timedOut = await queryNativePrinterCapabilities(['Office Printer'], 'win32', {
    sourceRoot: '/repo', powershellPath: 'powershell.exe', spawnImpl: slowSpawn, timeoutMs: 5
  });
  assert.equal(killed, true);
  assert.equal(timedOut.size, 0);
  const failed = await queryNativePrinterCapabilities(['Office Printer'], 'win32', {
    sourceRoot: '/repo', powershellPath: 'powershell.exe', spawnImpl: fakeNativeSpawn('', 2), timeoutMs: 1000
  });
  assert.equal(failed.size, 0);
});


test('Windows explicitly empty capability collections are unsupported while absent values remain unknown', () => {
  const options = normaliseWindowsPrintCapabilities({
    colour: [],
    duplex: [],
    pagesPerSheet: [],
    mediaSizes: [],
    collation: [],
    orientation: [],
    maxCopyCount: null
  });
  assert.deepEqual(options, {
    'color-supported': false,
    'sides-supported': ['one-sided'],
    'number-up-supported': [1],
    'media-supported': [],
    'multiple-document-handling-supported': ['separate-documents-uncollated-copies'],
    'orientation-requested-supported': []
  });
  const summary = print.derivePrinterCapabilitySummary(options, 'win32', 'windows-print-ticket');
  assert.equal(summary.source, 'windows-print-ticket');
  assert.equal(summary.colour.status, 'unsupported');
  assert.equal(summary.duplex.status, 'unsupported');
  assert.equal(summary.pagesPerSheet.status, 'unsupported');
  assert.equal(summary.paperSizes.status, 'unsupported');
  assert.equal(summary.collation.status, 'unsupported');
  assert.equal(summary.orientation.status, 'unsupported');
  assert.equal(summary.copies.status, 'unknown');
});

test('Windows PrintCapabilities accepts the documented eight-up integer value', () => {
  const options = normaliseWindowsPrintCapabilities({ pagesPerSheet: [1, 2, 4, 8, 16] });
  assert.deepEqual(options['number-up-supported'], [1, 2, 4, 8, 16]);
  const summary = print.derivePrinterCapabilitySummary(options, 'win32', 'windows-print-ticket');
  assert.equal(summary.pagesPerSheet.status, 'supported');
  assert.ok(summary.pagesPerSheet.values.includes(8));
});


test('Windows and macOS helper source uses platform-native capability APIs and not PPD metadata', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const windows = fs.readFileSync(path.join(root, 'src', 'native', 'windows', 'printer-capabilities.ps1'), 'utf8');
  const macos = fs.readFileSync(path.join(root, 'src', 'native', 'macos', 'printer-capabilities.c'), 'utf8');
  assert.ok(windows.includes('GetPrintCapabilities()'));
  assert.ok(windows.includes('OutputColorCapability'));
  assert.ok(windows.includes('DuplexingCapability'));
  assert.ok(windows.includes('PagesPerSheetCapability'));
  assert.ok(windows.includes('PageMediaSizeCapability'));
  assert.ok(macos.includes('cupsGetNamedDest'));
  assert.ok(macos.includes('cupsCopyDestInfo'));
  assert.ok(macos.includes('cupsFindDestSupported'));
  assert.ok(macos.includes('color-supported'));
  assert.ok(macos.includes('orientation-requested-supported'));
  assert.ok(!macos.includes('ppdOpenFile'));
  assert.ok(!macos.includes('ppdFindAttr'));
});

test('Windows native helper treats an absent colour capability as explicitly unsupported', () => {
  const source = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'src', 'native', 'windows', 'printer-capabilities.ps1'),
    'utf8'
  );
  assert.ok(source.includes('if ($null -eq $capabilities.OutputColorCapability)'));
  assert.ok(source.includes('$evidence.colour = @()'));
});
