'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createDocxSourceParagraphBindings,
  buildDocxTextEditsFromProjection
} = require('../src/docx-edit-map');

function paragraph(text, styleId = null, overrides = {}) {
  const run = {
    properties: {},
    text,
    items: [{ kind: 'text', text }],
    ...overrides.run
  };
  return {
    kind: 'paragraph',
    paragraphProperties: styleId ? { styleId } : {},
    inlines: [{ kind: 'run', ...run }],
    runs: [run],
    hyperlinks: [],
    plainText: text,
    ...overrides.paragraph
  };
}

function model(blocks, styles = []) {
  return {
    schemaVersion: 1,
    conformance: 'transitional',
    mainDocumentPart: 'word/document.xml',
    body: { blocks, sections: [], finalSection: null, plainText: blocks.map(item => item.plainText || '').join('\n') },
    styles,
    numbering: { abstractNumbers: [], instances: [] },
    relationships: []
  };
}

function projection(tagName, text, extra = {}) {
  return { tagName, text, simpleText: true, ...extra };
}

test('DOCX edit map binds unchanged plain paragraphs to their original source runs', () => {
  const source = model([paragraph('First'), paragraph('Second')]);
  const result = createDocxSourceParagraphBindings(source, [
    projection('p', 'First'),
    projection('p', 'Second')
  ]);

  assert.equal(result.supported, true);
  assert.deepEqual(result.bindings, [
    { sourceParagraphIndex: 0, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 1, sourceRunIndex: 0, tagName: 'p' }
  ]);
});

test('DOCX edit map recognises heading paragraph tags without changing their source styles', () => {
  const source = model([paragraph('Chapter', 'Heading1'), paragraph('Subheading', 'Heading2')], [
    { styleId: 'Heading1', name: 'heading 1' },
    { styleId: 'Heading2', name: 'heading 2' }
  ]);
  const result = createDocxSourceParagraphBindings(source, [
    projection('h1', 'Chapter'),
    projection('h2', 'Subheading')
  ]);
  assert.equal(result.supported, true);
  assert.deepEqual(result.bindings.map(item => item.tagName), ['h1', 'h2']);
});

test('DOCX edit map produces exact expected-text edits only for changed bound paragraphs', () => {
  const source = model([paragraph('Original one'), paragraph('Original two')]);
  const bound = createDocxSourceParagraphBindings(source, [
    projection('p', 'Original one'),
    projection('p', 'Original two')
  ]);
  const result = buildDocxTextEditsFromProjection(source, [
    projection('p', 'Updated one', { sourceParagraphIndex: 0 }),
    projection('p', 'Original two', { sourceParagraphIndex: 1 })
  ]);

  assert.equal(bound.supported, true);
  assert.equal(result.supported, true);
  assert.deepEqual(result.edits, [{
    paragraphIndex: 0,
    runIndex: 0,
    expectedText: 'Original one',
    text: 'Updated one'
  }]);
});

test('DOCX edit map returns no transaction for an unchanged projection', () => {
  const source = model([paragraph('Same')]);
  const result = buildDocxTextEditsFromProjection(source, [
    projection('p', 'Same', { sourceParagraphIndex: 0 })
  ]);
  assert.equal(result.supported, true);
  assert.deepEqual(result.edits, []);
});

test('DOCX edit map rejects tables and other non-paragraph source blocks', () => {
  const source = model([{ kind: 'table', rows: [], properties: {}, gridWidths: [] }]);
  const result = createDocxSourceParagraphBindings(source, []);
  assert.equal(result.supported, false);
  assert.match(result.reason, /only simple Word paragraphs/i);
});

test('DOCX edit map rejects custom paragraph styles whose visual changes cannot be verified', () => {
  const source = model([paragraph('Custom style', 'CustomBody')], [
    { styleId: 'CustomBody', name: 'Custom Body' }
  ]);
  const result = createDocxSourceParagraphBindings(source, [projection('p', 'Custom style')]);
  const disguised = model([paragraph('Disguised heading', 'HeadingCustom')], [
    { styleId: 'HeadingCustom', name: 'Heading 1' }
  ]);
  const disguisedResult = createDocxSourceParagraphBindings(disguised, [projection('h1', 'Disguised heading')]);
  assert.equal(result.supported, false);
  assert.equal(disguisedResult.supported, false);
  assert.match(result.reason, /simple Word paragraphs|original simple Word paragraphs|paragraph style/i);
});
test('DOCX edit map rejects multiple runs, mixed formatting and non-text inline items', () => {
  const multipleRuns = paragraph('First');
  multipleRuns.inlines.push({ kind: 'run', properties: {}, text: ' second', items: [{ kind: 'text', text: ' second' }] });
  multipleRuns.runs.push(multipleRuns.inlines[1]);
  const formatted = paragraph('Bold');
  formatted.inlines[0].properties = { bold: true };
  const structural = paragraph('Line');
  structural.inlines[0].items = [{ kind: 'break' }];
  for (const item of [multipleRuns, formatted, structural]) {
    const result = createDocxSourceParagraphBindings(model([item]), [projection('p', item.plainText)]);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map rejects special Word text items and mismatched flattened runs', () => {
  const special = paragraph('Hyphen');
  special.inlines[0].items[0].special = 'noBreakHyphen';
  const mismatched = paragraph('Original');
  mismatched.runs[0].text = 'Different';
  for (const item of [special, mismatched]) {
    const result = createDocxSourceParagraphBindings(model([item]), [projection('p', item.plainText)]);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map rejects tabs and line breaks before producing a text transaction', () => {
  const source = model([paragraph('Original')]);
  const result = buildDocxTextEditsFromProjection(source, [
    projection('p', 'Changed\nparagraph', { sourceParagraphIndex: 0 })
  ]);
  assert.equal(result.supported, false);
  assert.match(result.reason, /tabs and line breaks/i);
});
test('DOCX edit map rejects unsupported paragraph properties and numbering', () => {
  const aligned = paragraph('Aligned');
  aligned.paragraphProperties.alignment = 'center';
  const numbered = paragraph('Numbered');
  numbered.paragraphProperties.numbering = { numId: 1, level: 0 };
  for (const item of [aligned, numbered]) {
    const result = createDocxSourceParagraphBindings(model([item]), [projection('p', item.plainText)]);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map rejects reordered, duplicated, missing or newly inserted editor paragraphs', () => {
  const source = model([paragraph('One'), paragraph('Two')]);
  const cases = [
    [projection('p', 'Two', { sourceParagraphIndex: 1 }), projection('p', 'One', { sourceParagraphIndex: 0 })],
    [projection('p', 'One', { sourceParagraphIndex: 0 }), projection('p', 'One copy', { sourceParagraphIndex: 0 })],
    [projection('p', 'One', { sourceParagraphIndex: 0 })],
    [projection('p', 'One', { sourceParagraphIndex: 0 }), projection('p', 'New', {})]
  ];
  for (const items of cases) {
    const result = buildDocxTextEditsFromProjection(source, items);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map rejects formatting markup, paragraph-type changes and unsafe text values', () => {
  const source = model([paragraph('Original')]);
  const cases = [
    [projection('p', 'Changed', { sourceParagraphIndex: 0, simpleText: false })],
    [projection('h1', 'Changed', { sourceParagraphIndex: 0 })],
    [projection('p', 42, { sourceParagraphIndex: 0 })]
  ];
  for (const items of cases) {
    const result = buildDocxTextEditsFromProjection(source, items);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map refuses empty or invalid projections instead of guessing', () => {
  const source = model([paragraph('Original')]);
  assert.equal(createDocxSourceParagraphBindings(source, []).supported, false);
  assert.equal(buildDocxTextEditsFromProjection(source, null).supported, false);
  assert.equal(buildDocxTextEditsFromProjection(null, []).supported, false);
});

function projectedParagraph(tagName, text, extra = {}) {
  return { kind: 'paragraph', tagName, text, simpleText: true, ...extra };
}

function projectedTable(rows) {
  return {
    kind: 'table',
    rows: rows.map(cells => ({
      cells: cells.map(blocks => ({ blocks }))
    }))
  };
}

function simpleTable(rows) {
  return {
    kind: 'table',
    properties: { styleId: 'TableGrid' },
    gridWidths: [2400, 3600],
    rows: rows.map(cells => ({
      properties: {},
      cells: cells.map(blocks => ({
        properties: {},
        blocks: blocks.map(text => paragraph(text))
      }))
    }))
  };
}

test('DOCX edit map binds and edits simple paragraphs inside unchanged table cells in document order', () => {
  const source = model([
    paragraph('Before table'),
    simpleTable([
      [['A1'], ['B1']],
      [['A2'], ['B2']]
    ]),
    paragraph('After table')
  ]);
  const projection = [
    projectedParagraph('p', 'Before table'),
    projectedTable([
      [[projectedParagraph('p', 'A1')], [projectedParagraph('p', 'B1')]],
      [[projectedParagraph('p', 'A2')], [projectedParagraph('p', 'B2')]]
    ]),
    projectedParagraph('p', 'After table')
  ];

  const bindings = createDocxSourceParagraphBindings(source, projection);
  assert.equal(bindings.supported, true);
  assert.deepEqual(bindings.bindings, [
    { sourceParagraphIndex: 0, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 1, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 2, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 3, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 4, sourceRunIndex: 0, tagName: 'p' },
    { sourceParagraphIndex: 5, sourceRunIndex: 0, tagName: 'p' }
  ]);

  projection[1].rows[0].cells[0].blocks[0].sourceParagraphIndex = 1;
  projection[1].rows[0].cells[1].blocks[0].text = 'Updated B1';
  projection[1].rows[0].cells[1].blocks[0].sourceParagraphIndex = 2;
  projection[1].rows[1].cells[0].blocks[0].sourceParagraphIndex = 3;
  projection[1].rows[1].cells[1].blocks[0].sourceParagraphIndex = 4;
  projection[0].sourceParagraphIndex = 0;
  projection[2].sourceParagraphIndex = 5;

  const edits = buildDocxTextEditsFromProjection(source, projection);
  assert.equal(edits.supported, true);
  assert.deepEqual(edits.edits, [{
    paragraphIndex: 2,
    runIndex: 0,
    expectedText: 'B1',
    text: 'Updated B1'
  }]);
});

test('DOCX edit map rejects table row, cell and paragraph structure changes', () => {
  const source = model([
    simpleTable([
      [['A1'], ['B1']],
      [['A2'], ['B2']]
    ])
  ]);
  const makeProjection = () => projectedTable([
    [[projectedParagraph('p', 'A1', { sourceParagraphIndex: 0 })], [projectedParagraph('p', 'B1', { sourceParagraphIndex: 1 })]],
    [[projectedParagraph('p', 'A2', { sourceParagraphIndex: 2 })], [projectedParagraph('p', 'B2', { sourceParagraphIndex: 3 })]]
  ]);
  const changedRowCount = makeProjection();
  changedRowCount.rows.pop();
  const changedCellCount = makeProjection();
  changedCellCount.rows[0].cells.pop();
  const movedParagraph = makeProjection();
  [movedParagraph.rows[0].cells[0], movedParagraph.rows[0].cells[1]] =
    [movedParagraph.rows[0].cells[1], movedParagraph.rows[0].cells[0]];
  const insertedParagraph = makeProjection();
  insertedParagraph.rows[0].cells[0].blocks.push(projectedParagraph('p', 'New', { sourceParagraphIndex: 4 }));

  for (const projection of [changedRowCount, changedCellCount, movedParagraph, insertedParagraph]) {
    const result = buildDocxTextEditsFromProjection(source, [projection]);
    assert.equal(result.supported, false);
  }
});

test('DOCX edit map matches table cell grid spans and refuses merged cells', () => {
  const table = simpleTable([[['Wide'], ['Next']]]);
  table.rows[0].cells[0].properties.gridSpan = 2;
  const projection = projectedTable([[
    [projectedParagraph('p', 'Wide')],
    [projectedParagraph('p', 'Next')]
  ]]);
  projection.rows[0].cells[0].colSpan = 2;
  projection.rows[0].cells[0].blocks[0].sourceParagraphIndex = 0;
  projection.rows[0].cells[1].blocks[0].sourceParagraphIndex = 1;
  const mapped = createDocxSourceParagraphBindings(model([table]), [projection]);
  assert.equal(mapped.supported, true, mapped.reason || 'Expected a simple single-row grid-span table to map');
  projection.rows[0].cells[0].colSpan = 1;
  assert.equal(buildDocxTextEditsFromProjection(model([table]), [projection]).supported, false);

  table.rows[0].cells[0].properties.verticalMerge = 'restart';
  assert.equal(createDocxSourceParagraphBindings(model([table]), [projectedTable([[
    [projectedParagraph('p', 'Wide')], [projectedParagraph('p', 'Next')]
  ]])]).supported, false);
});

test('DOCX edit map rejects nested tables and non-simple paragraphs inside cells', () => {
  const nested = simpleTable([[['Cell']]]);
  nested.rows[0].cells[0].blocks = [nested];
  const formatted = simpleTable([[['Cell']]]);
  formatted.rows[0].cells[0].blocks[0].paragraphProperties.alignment = 'center';
  const multipleRuns = simpleTable([[['Cell']]]);
  multipleRuns.rows[0].cells[0].blocks[0].inlines.push({
    kind: 'run', properties: {}, text: ' text', items: [{ kind: 'text', text: ' text' }]
  });
  multipleRuns.rows[0].cells[0].blocks[0].runs.push(multipleRuns.rows[0].cells[0].blocks[0].inlines[1]);

  for (const table of [nested, formatted, multipleRuns]) {
    const result = createDocxSourceParagraphBindings(model([table]), [
      projectedTable([[ [projectedParagraph('p', 'Cell')] ]])
    ]);
    assert.equal(result.supported, false);
  }
});

