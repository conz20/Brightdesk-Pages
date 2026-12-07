'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const styles = require('../src/pages-character-styles');

test('normalises character styles and rejects unsafe properties and broken bases', () => {
  const result = styles.normaliseCustomCharacterStyles([
    { id: 'char-custom-emphasis', name: 'Emphasis', basedOn: 'defaultCharacter', properties: { bold: true, italic: true, color: '#123456' } },
    { id: 'char-custom-unsafe', name: 'Unsafe', basedOn: 'defaultCharacter', properties: { fontFamily: 'url(https://example.com)', fontSize: '12px', color: 'red', position: 'fixed' } },
    { id: 'char-custom-orphan', name: 'Orphan', basedOn: 'missing-style', properties: { bold: true } }
  ]);
  assert.deepEqual(result, [
    { id: 'char-custom-emphasis', name: 'Emphasis', basedOn: 'defaultCharacter', properties: { bold: true, italic: true, color: '#123456' } },
    { id: 'char-custom-unsafe', name: 'Unsafe', basedOn: 'defaultCharacter', properties: {} }
  ]);
});

test('creates a uniquely named character style with a validated base and stable id', () => {
  const created = styles.createCustomCharacterStyle([], {
    name: 'Strong Emphasis',
    basedOn: 'defaultCharacter',
    properties: { bold: true, fontSize: 14 }
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].name, 'Strong Emphasis');
  assert.match(created[0].id, /^char-custom-/);
  assert.throws(() => styles.createCustomCharacterStyle(created, { name: 'strong emphasis' }), /already exists/i);
});

test('updates character-style definitions without changing their ids', () => {
  const initial = [{ id: 'char-custom-note', name: 'Note', basedOn: 'defaultCharacter', properties: { bold: true, color: '#123456' } }];
  const updated = styles.updateCustomCharacterStyle(initial, 'char-custom-note', {
    name: 'Side Note',
    basedOn: 'defaultCharacter',
    properties: { italic: true, bold: false }
  });
  assert.equal(updated[0].id, 'char-custom-note');
  assert.equal(updated[0].name, 'Side Note');
  assert.deepEqual(updated[0].properties, { italic: true, bold: false });
});

test('resolves inherited character properties when a child is stored before its parent', () => {
  const definitions = [
    { id: 'char-custom-child', name: 'Child', basedOn: 'char-custom-base', properties: { italic: true } },
    { id: 'char-custom-base', name: 'Base', basedOn: 'defaultCharacter', properties: { fontFamily: 'Georgia', bold: true } }
  ];
  assert.deepEqual(styles.resolveCustomCharacterStyle(definitions, 'char-custom-child'), {
    fontFamily: 'Georgia', bold: true, italic: true
  });
  assert.throws(() => styles.updateCustomCharacterStyle(definitions, 'char-custom-base', {
    name: 'Base', basedOn: 'char-custom-child', properties: {}
  }), /cycle/i);
});

test('prevents deletion of a character style that another style inherits from', () => {
  const definitions = [
    { id: 'char-custom-base', name: 'Base', basedOn: 'defaultCharacter', properties: { bold: true } },
    { id: 'char-custom-child', name: 'Child', basedOn: 'char-custom-base', properties: { italic: true } }
  ];
  assert.throws(() => styles.deleteCustomCharacterStyle(definitions, 'char-custom-base'), /used by/i);
  assert.equal(styles.deleteCustomCharacterStyle(definitions, 'char-custom-child').length, 1);
});

test('serialises only approved character formatting into safe inline CSS', () => {
  assert.equal(
    styles.toSafeInlineStyle({
      fontFamily: 'Georgia',
      fontSize: 16,
      color: '#123456',
      backgroundColor: '#ffffff',
      bold: true,
      italic: true,
      underline: true
    }),
    'font-family:Georgia, serif;font-size:16pt;color:#123456;background-color:#ffffff;font-weight:bold;font-style:italic;text-decoration:underline'
  );
  assert.equal(
    styles.toSafeInlineStyle({ fontFamily: 'url(https://example.com)', fontSize: '12px', color: 'red', bold: 'yes', position: 'fixed' }),
    ''
  );
});

// RED stage: the character-style model is intentionally not implemented yet.
