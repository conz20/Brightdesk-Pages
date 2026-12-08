'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages passes detected DOCX warnings into the native export flow', () => {
  const app = read('app.js');
  assert.match(app, /importWarnings:normalisePagesImportWarnings\(doc\.importWarnings\)/);
  const main = read('main.js');
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
  assert.match(main, /dialog\.showMessageBox\(mainWindow/);
});

test('DOCX export cancellation returns before writing the new file', () => {
  const main = read('main.js');
  const confirmAt = main.indexOf('const lossWarning = preservingOriginalDocx || applyingDocxTextTransaction ? null : getDocxExportWarning(exportPayload, path.extname(filePath));');
  const cancelAt = main.indexOf('if (confirmation.response !== 1) return { canceled: true };', confirmAt);
  const exportAt = main.indexOf('exportResult = await exportOfficeFile(exportPayload, filePath, { docxPackageStore });', confirmAt);
  assert.ok(confirmAt >= 0);
  assert.ok(cancelAt > confirmAt);
  assert.ok(exportAt > cancelAt);
});

test('lossy DOCX export confirmation defaults to cancel and does not alter HTML export', () => {
  const policy = read('docx-export-policy.js');
  const main = read('main.js');
  assert.match(policy, /defaultId: 0/);
  assert.match(policy, /cancelId: 0/);
  assert.match(policy, /buttons: \['Cancel export', 'Export anyway'\]/);
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
});

test('an unchanged DOCX source skips conversion-loss confirmation and is passed to the package store', () => {
  const main = read('main.js');
  assert.match(main, /preservingOriginalDocx\s*=\s*payload\.kind === 'pages'[\s\S]*?payload\.docxSourceUnchanged === true/);
  assert.match(main, /preservingOriginalDocx \|\| applyingDocxTextTransaction \? null : getDocxExportWarning/);
  assert.match(main, /exportOfficeFile\(exportPayload, filePath, \{ docxPackageStore \}\)/);
  assert.match(main, /preservedSourcePackage: true/);
});

test('missing or corrupted local DOCX source requires a warning before conversion fallback', () => {
  const main = read('main.js');
  assert.match(main, /docxPackageStore && await docxPackageStore\.has\(payload\.docxSourceId\)/);
  assert.match(main, /retained original DOCX package is not available or failed its integrity check/);
  assert.match(main, /docxSourceUnchanged: false/);
  assert.match(main, /getDocxExportWarning\(exportPayload, path\.extname\(filePath\)\)/);
  assert.match(main, /exportOfficeFile\(exportPayload, filePath, \{ docxPackageStore \}\)/);
});
test('a rejected safe DOCX transaction requires a second cancel-first conversion confirmation', () => {
  const main = read('main.js');
  assert.match(main, /error\?\.code !== 'DOCX_TEXT_TRANSACTION_REJECTED'/);
  assert.match(main, /The safe text-only DOCX transaction could not be applied/);
  assert.match(main, /const fallbackWarning = getDocxExportWarning\(fallbackPayload/);
  assert.match(main, /if \(confirmation\.response !== 1\) return \{ canceled: true \};/);
  assert.match(main, /exportOfficeFile\(fallbackPayload, filePath, \{ docxPackageStore \}\)/);
});
test('safe text-only DOCX edits bypass conversion warning only after source and layout verification', () => {
  const main = read('main.js');
  assert.match(main, /payload\.docxSourceLayoutUnchanged === true/);
  assert.match(main, /buildDocxTextEditsFromProjection\(sourceModel, payload\.docxProjection\)/);
  assert.match(main, /mapped\.supported && mapped\.edits\.length > 0/);
  assert.match(main, /preservingOriginalDocx \|\| applyingDocxTextTransaction \? null : getDocxExportWarning/);
  const app = read('app.js');
  assert.match(app, /function bindPagesDocxSourceParagraphs\(doc\)/);
  assert.match(app, /fingerprintPagesDocxLayoutState\(doc\)/);
  assert.match(app, /data-bd-docx-source-paragraph/);
});

test('Pages binds text-edit markers to simple DOCX paragraphs inside table cells', () => {
  const app = read('app.js');
  assert.match(app, /function projectDocxSourceNode\(node\)/);
  assert.match(app, /kind: 'table', rows/);
  assert.match(app, /cells\.push\(\{ colSpan: Number\(cellNode\.colSpan\) \|\| 1, blocks \}\)/);
  assert.match(app, /function collectDocxSourceParagraphNodes\(nodes\)/);
  assert.match(app, /const paragraphNodes = collectDocxSourceParagraphNodes\(nodes\)/);
  assert.match(app, /paragraphNodes\.forEach\(\(node, index\) => node\.setAttribute\('data-bd-docx-source-paragraph'/);
});

test('Pages editor projects real DOM-shaped table blocks and paragraph markers in source order', () => {
  const app = read('app.js');
  const start = app.indexOf('function projectDocxSourceNode(node) {');
  const end = app.indexOf('function collectDocxSourceProjection() {', start);
  assert.ok(start >= 0 && end > start, 'table projection helpers must exist');
  const helperSource = app.slice(start, end) +
    '\nthis.projectDocxSourceNodes = projectDocxSourceNodes;' +
    '\nthis.collectDocxSourceParagraphNodes = collectDocxSourceParagraphNodes;';
  const sandbox = { Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } };
  vm.runInNewContext(helperSource, sandbox);

  const textNode = value => ({
    nodeType: 3,
    nodeValue: value,
    textContent: value
  });
  const element = (tag, attributes = {}, children = []) => {
    const attrs = Object.entries(attributes).map(([name, value]) => ({ name, value: String(value) }));
    return {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      attributes: attrs,
      childNodes: children,
      children: children.filter(child => child.nodeType === 1),
      textContent: children.map(child => child.textContent || child.nodeValue || '').join(''),
      colSpan: Number(attributes.colspan) || 1,
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attributes, name) ? String(attributes[name]) : null;
      }
    };
  };
  const paragraph = text => element('p', {}, [textNode(text)]);
  const first = paragraph('Before');
  const cellA = element('td', {}, [paragraph('Cell A')]);
  const cellB = element('td', { colspan: 2 }, [paragraph('Cell B')]);
  const row = element('tr', {}, [cellA, cellB]);
  const table = element('table', {}, [element('tbody', {}, [row])]);
  const last = paragraph('After');
  const nodes = [first, table, last];

  const projection = sandbox.projectDocxSourceNodes(nodes);
  assert.deepEqual(
    Array.from(projection, block => block.kind),
    ['paragraph', 'table', 'paragraph']
  );
  assert.equal(projection[1].rows.length, 1);
  assert.equal(projection[1].rows[0].cells.length, 2);
  assert.equal(projection[1].rows[0].cells[1].colSpan, 2);
  assert.deepEqual(
    Array.from(projection[1].rows[0].cells, cell => cell.blocks[0].text),
    ['Cell A', 'Cell B']
  );

  const paragraphNodes = sandbox.collectDocxSourceParagraphNodes(nodes);
  assert.equal(paragraphNodes.length, 4);
  assert.deepEqual(
    Array.from(paragraphNodes, node => node.textContent),
    ['Before', 'Cell A', 'Cell B', 'After']
  );
});

test('Pages editor refuses table structures it cannot safely map', () => {
  const app = read('app.js');
  const start = app.indexOf('function projectDocxSourceNode(node) {');
  const end = app.indexOf('function collectDocxSourceProjection() {', start);
  assert.ok(start >= 0 && end > start);
  const helperSource = app.slice(start, end) + '\nthis.projectDocxSourceNodes = projectDocxSourceNodes;';
  const sandbox = { Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } };
  vm.runInNewContext(helperSource, sandbox);

  const textNode = value => ({ nodeType: 3, nodeValue: value, textContent: value });
  const element = (tag, attributes = {}, children = []) => ({
    nodeType: 1,
    tagName: tag.toUpperCase(),
    attributes: Object.entries(attributes).map(([name, value]) => ({ name, value: String(value) })),
    childNodes: children,
    children: children.filter(child => child.nodeType === 1),
    textContent: children.map(child => child.textContent || child.nodeValue || '').join(''),
    colSpan: Number(attributes.colspan) || 1,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? String(attributes[name]) : null;
    }
  });
  const cell = text => element('td', {}, [element('p', {}, [textNode(text)])]);
  const tableWith = (firstCell, secondCell) => element('table', {}, [
    element('tbody', {}, [element('tr', {}, [firstCell, secondCell])])
  ]);
  const complexCell = element('td', {}, [
    element('p', { class: 'formatted' }, [textNode('Not plain text')])
  ]);
  const mergedCell = element('td', { rowspan: 2 }, [
    element('p', {}, [textNode('Merged')])
  ]);
  const nestedCell = element('td', {}, [
    element('p', {}, [textNode('Outer')]),
    element('table', {}, [element('tbody', {}, [element('tr', {}, [cell('Nested'), cell('Table')])])])
  ]);

  const complexProjection = sandbox.projectDocxSourceNodes([tableWith(complexCell, cell('Other'))]);
  assert.equal(complexProjection[0].rows[0].cells[0].blocks[0].simpleText, false);

  const mergedProjection = sandbox.projectDocxSourceNodes([tableWith(mergedCell, cell('Other'))]);
  assert.equal(mergedProjection[0].rows[0].cells[0].colSpan, -1);

  const nestedProjection = sandbox.projectDocxSourceNodes([tableWith(nestedCell, cell('Other'))]);
  assert.equal(nestedProjection[0].rows[0].cells[0].blocks[1].kind, 'table');
});

test('Pages validates and retains structured DOCX loss reports from imports and project files', () => {
  const app = read('app.js');
  const start = app.indexOf('function normalisePagesDocxLossReport(value) {');
  const end = app.indexOf('\nfunction renderPagesImportWarning()', start);
  assert.ok(start >= 0 && end > start, 'the loss-report normalizer must exist');
  const helper = app.slice(start, end) + '\nthis.normalisePagesDocxLossReport = normalisePagesDocxLossReport;';
  const sandbox = {};
  vm.runInNewContext(helper, sandbox);

  const input = {
    schemaVersion: 1,
    findings: [{
      code: 'comments',
      severity: 'warning',
      affectedPart: 'word/comments.xml',
      category: 'comments',
      preservationStatus: 'not-guaranteed-by-conversion',
      affectedOperations: ['edit', 'export', 'invalid'],
      message: 'Comments may change. https://example.invalid/private',
      safeNextAction: 'Keep the original file.'
    }, {
      code: '../invalid',
      severity: 'warning',
      category: 'unsafe',
      affectedOperations: ['export'],
      message: 'Bad code must be ignored.',
      safeNextAction: 'Do not trust this finding.'
    }, {
      code: 'bad-path',
      severity: 'warning',
      affectedPart: '../outside.xml',
      category: 'unsupported-feature',
      preservationStatus: 'not-guaranteed-by-conversion',
      affectedOperations: ['export'],
      message: 'A path is outside the package.',
      safeNextAction: 'Keep the original file.'
    }]
  };
  const result = JSON.parse(JSON.stringify(sandbox.normalisePagesDocxLossReport(input)));
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.findings.length, 2);
  assert.equal(result.findings[0].affectedPart, 'word/comments.xml');
  assert.deepEqual(result.findings[0].affectedOperations, ['edit', 'export']);
  assert.equal(result.findings[0].message.includes('https://'), false);
  assert.equal(result.findings[1].affectedPart, null);

  assert.match(app, /state\.docs\.pages\.docxLossReport = normalisePagesDocxLossReport\(state\.docs\.pages\.docxLossReport\)/);
  assert.match(app, /docxLossReport:normalisePagesDocxLossReport\(data\.docxLossReport\)/);
  assert.match(app, /docxLossReport:normalisePagesDocxLossReport\(doc\.docxLossReport\)/);
});
