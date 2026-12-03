'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { mapDocxTextEdits } = require('../src/docx-text-edit-mapper');

function model(paragraphs, styles = []) {
  return {
    schemaVersion: 1,
    conformance: 'transitional',
    mainDocumentPart: 'word/document.xml',
    body: {
      blocks: paragraphs.map(item => ({
        kind: 'paragraph',
        paragraphProperties: item.styleId ? { styleId: item.styleId } : {},
        inlines: [{
          kind: 'run',
          text: item.text,
          properties: {},
          items: [{ kind: 'text', text: item.text, preserveSpace: false }]
        }]
      })),
      sections: [],
      finalSection: null,
      plainText: paragraphs.map(item => item.text).join('\n')
    },
    styles,
    numbering: { abstractNumbers: [], instances: [] },
    relationships: []
  };
}

test('DOCX mapper creates text edits for matching plain paragraphs only', () => {
  const source = model([
    { text: 'Original first' },
    { text: 'Original second' }
  ]);
  const result = mapDocxTextEdits(source, [
    { tag: 'p', text: 'Changed first', plainText: true },
    { tag: 'p', text: 'Original second', plainText: true }
  ], { layoutUnchanged: true });

  assert.deepEqual(result, {
    supported: true,
    edits: [{
      paragraphIndex: 0,
      runIndex: 0,
      expectedText: 'Original first',
      text: 'Changed first'
    }]
  });
});

test('DOCX mapper accepts supported heading styles without changing their paragraph style', () => {
  const source = model(
    [{ styleId: 'Heading2', text: 'Old heading' }],
    [{ styleId: 'Heading2', name: 'heading 2', type: 'paragraph' }]
  );
  const result = mapDocxTextEdits(source, [
    { tag: 'h2', text: 'New heading', plainText: true }
  ], { layoutUnchanged: true });

  assert.equal(result.supported, true);
  assert.equal(result.edits[0].expectedText, 'Old heading');
  assert.equal(result.edits[0].text, 'New heading');
});

test('DOCX mapper returns no edits when the imported text is unchanged', () => {
  const source = model([{ text: 'No change' }]);
  const result = mapDocxTextEdits(source, [
    { tag: 'p', text: 'No change', plainText: true }
  ], { layoutUnchanged: true });

  assert.deepEqual(result, { supported: true, edits: [] });
});

test('DOCX mapper blocks changed page settings and document design', () => {
  const source = model([{ text: 'Original' }]);
  const result = mapDocxTextEdits(source, [
    { tag: 'p', text: 'Changed', plainText: true }
  ], { layoutUnchanged: false });

  assert.equal(result.supported, false);
  assert.match(result.reason, /layout or document design settings/i);
});

test('DOCX mapper rejects paragraph insertion, deletion, tables and multiple source runs', () => {
  const source = model([{ text: 'One' }, { text: 'Two' }]);
  const countMismatch = mapDocxTextEdits(source, [
    { tag: 'p', text: 'One', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(countMismatch.supported, false);
  assert.match(countMismatch.reason, /added, removed or structurally changed/i);

  const withTable = {
    ...model([{ text: 'One' }]),
    body: { ...model([{ text: 'One' }]).body, blocks: [{ kind: 'table', rows: [] }] }
  };
  const tableResult = mapDocxTextEdits(withTable, [
    { tag: 'p', text: 'One', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(tableResult.supported, false);
  assert.match(tableResult.reason, /tables|multiple runs/i);

  const multipleRuns = model([{ text: 'One' }]);
  multipleRuns.body.blocks[0].inlines.push({
    kind: 'run', text: 'Two', properties: {}, items: [{ kind: 'text', text: 'Two' }]
  });
  const runResult = mapDocxTextEdits(multipleRuns, [
    { tag: 'p', text: 'OneTwo', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(runResult.supported, false);
});

test('DOCX mapper rejects formatting changes and non-text editor structures', () => {
  const formatted = model([{ text: 'Original' }]);
  formatted.body.blocks[0].inlines[0].properties.bold = true;
  const formatResult = mapDocxTextEdits(formatted, [
    { tag: 'p', text: 'Changed', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(formatResult.supported, false);
  assert.match(formatResult.reason, /character formatting/i);

  const htmlStructureResult = mapDocxTextEdits(model([{ text: 'Original' }]), [
    { tag: 'p', text: 'Changed', plainText: false }
  ], { layoutUnchanged: true });
  assert.equal(htmlStructureResult.supported, false);

  const tagResult = mapDocxTextEdits(model([{ styleId: 'Heading1', text: 'Heading' }]), [
    { tag: 'p', text: 'Changed', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(tagResult.supported, false);
});

test('DOCX mapper blocks numbering, paragraph layout and unsupported Word inline structures', () => {
  const source = model([{ text: 'Original' }]);
  source.body.blocks[0].paragraphProperties.numbering = { numId: 2, level: 0 };
  const numbered = mapDocxTextEdits(source, [
    { tag: 'p', text: 'Changed', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(numbered.supported, false);

  const unsupported = model([{ text: 'Original' }]);
  unsupported.body.blocks[0].inlines[0].items.push({ kind: 'tab' });
  const inline = mapDocxTextEdits(unsupported, [
    { tag: 'p', text: 'Original', plainText: true }
  ], { layoutUnchanged: true });
  assert.equal(inline.supported, false);
});
