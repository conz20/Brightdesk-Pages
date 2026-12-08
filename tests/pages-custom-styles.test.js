'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const styles = require('../src/pages-custom-styles');

test('normalises custom paragraph styles and rejects unsafe values', () => {
  const result = styles.normaliseCustomStyles([
    { id: 'custom-body', name: 'Body Copy', basedOn: 'normal', properties: { fontSize: 12, color: '#123456', textAlign: 'left' } },
    { id: 'bad-style', name: 'Bad', properties: { backgroundImage: 'url(https://example.com)' } }
  ]);
  assert.deepEqual(result, [
    { id: 'custom-body', name: 'Body Copy', basedOn: 'normal', properties: { fontSize: 12, color: '#123456', textAlign: 'left' } }
  ]);
});

test('creates a uniquely named custom style with validated properties', () => {
  const created = styles.createCustomStyle([], { name: 'Callout', basedOn: 'normal', properties: { fontSize: 14, color: '#224466' } });
  assert.equal(created.length, 1);
  assert.equal(created[0].name, 'Callout');
  assert.match(created[0].id, /^custom-/);
  assert.throws(() => styles.createCustomStyle(created, { name: 'callout' }), /already exists/i);
});

test('updates a custom style without changing its stable id', () => {
  const original = [{ id: 'custom-note', name: 'Note', basedOn: 'normal', properties: { fontSize: 11 } }];
  const updated = styles.updateCustomStyle(original, 'custom-note', { name: 'Side Note', properties: { fontSize: 13 } });
  assert.equal(updated[0].id, 'custom-note');
  assert.equal(updated[0].name, 'Side Note');
  assert.equal(updated[0].properties.fontSize, 13);
});

test('resolves inherited properties and prevents inheritance cycles', () => {
  const definitions = [
    { id: 'custom-base', name: 'Base', basedOn: 'normal', properties: { fontSize: 12, color: '#111111' } },
    { id: 'custom-child', name: 'Child', basedOn: 'custom-base', properties: { fontSize: 16 } }
  ];
  assert.deepEqual(styles.resolveCustomStyle(definitions, 'custom-child'), { fontSize: 16, color: '#111111' });
  assert.throws(() => styles.updateCustomStyle(definitions, 'custom-base', { basedOn: 'custom-child' }), /cycle/i);
});

test('refuses to delete a style that another custom style inherits from', () => {
  const definitions = [
    { id: 'custom-base', name: 'Base', basedOn: 'normal', properties: {} },
    { id: 'custom-child', name: 'Child', basedOn: 'custom-base', properties: {} }
  ];
  assert.throws(() => styles.deleteCustomStyle(definitions, 'custom-base'), /used by/i);
  assert.equal(styles.deleteCustomStyle(definitions, 'custom-child').length, 1);
});

test('converts validated custom style properties to a safe paragraph declaration string', () => {
  assert.equal(
    styles.toSafeBlockStyle({ fontFamily: 'Georgia', fontSize: 16, color: '#123456', backgroundColor: '#ffffff', textAlign: 'center', marginTop: 12, marginBottom: 8, lineSpacing: 1.5 }),
    'font-family:Georgia;font-size:16pt;color:#123456;background-color:#ffffff;text-align:center;margin-top:12pt;margin-bottom:8pt;line-height:1.5'
  );
});

test('never emits unapproved CSS declarations from custom style data', () => {
  assert.equal(styles.toSafeBlockStyle({ fontFamily: 'url(https://example.com)', fontSize: '12px', color: 'red', position: 'fixed', textAlign: 'expression(alert(1))' }), '');
});

test('clears a previously set property when an edited style inherits that value', () => {
  const original = [{ id: 'custom-clear', name: 'Clear', basedOn: 'normal', properties: { fontSize: 16, color: '#123456' } }];
  const updated = styles.updateCustomStyle(original, 'custom-clear', { properties: { fontSize: 12 } });
  assert.deepEqual(updated[0].properties, { fontSize: 12 });
});

test('normalises a custom style whose parent appears later in the stored list', () => {
  const stored = [
    { id: 'custom-child', name: 'Child', basedOn: 'custom-parent', properties: { fontSize: 16 } },
    { id: 'custom-parent', name: 'Parent', basedOn: 'normal', properties: { color: '#123456' } }
  ];
  assert.deepEqual(styles.resolveCustomStyle(stored, 'custom-child'), { color: '#123456', fontSize: 16 });
});

test('caps the number of custom paragraph styles and rejects the next item', () => {
  let definitions = [];
  for (let index = 1; index <= styles.STYLE_LIMIT; index++) {
    definitions = styles.createCustomStyle(definitions, { name: `Style ${index}` });
  }
  assert.equal(definitions.length, styles.STYLE_LIMIT);
  assert.throws(() => styles.createCustomStyle(definitions, { name: 'One too many' }), /limit/i);
});

test('warns when a custom paragraph style is used in a document exported to DOCX', () => {
  const definitions = [
    { id: 'custom-callout', name: 'Callout', basedOn: 'normal', properties: { fontSize: 16 } },
    { id: 'custom-note', name: 'Note', basedOn: 'normal', properties: { color: '#123456' } }
  ];
  assert.deepEqual(styles.getDocxExportWarnings(definitions, []), []);
  assert.deepEqual(styles.getDocxExportWarnings(definitions, ['custom-callout']), [
    'Custom paragraph styles are not yet mapped to Word styles. Formatting for these styles may be simplified during DOCX conversion: Callout.'
  ]);
});

test('warns about used custom style markers even when their definitions are missing', () => {
  assert.match(
    styles.getDocxExportWarnings([], ['custom-missing'])[0],
    /Custom paragraph styles.*custom-missing/
  );
});

test('deduplicates style IDs in DOCX conversion warnings', () => {
  const definitions = [{ id: 'custom-callout', name: 'Callout', basedOn: 'normal', properties: {} }];
  const warnings = styles.getDocxExportWarnings(definitions, ['custom-callout', 'custom-callout']);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Callout/);
  assert.doesNotMatch(warnings[0], /other styles/);
});
