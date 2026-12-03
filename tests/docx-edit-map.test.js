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
  assert.match(result.reason, /simple Word paragraphs|original simple Word paragraphs/i);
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
