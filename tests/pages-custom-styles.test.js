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

test('does not allow custom styles to shadow built-in style names', () => {
  assert.throws(() => styles.createCustomStyle([], { name: 'Normal' }), /built-in style/i);
});

test('updating a custom style can clear a previously set property', () => {
  const original = [{ id: 'custom-note', name: 'Note', basedOn: 'normal', properties: { fontSize: 11, color: '#112233' } }];
  const updated = styles.updateCustomStyle(original, 'custom-note', { properties: { fontSize: 13 } });
  assert.deepEqual(updated[0].properties, { fontSize: 13 });
});
