'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkAccessibility, changeCase, clampZoom, sliderToZoom, zoomToSlider } = require('../src/pages-accessibility');

const kinds = items => checkAccessibility(items).map(({ index, kind }) => [index, kind]);

test('a clear document is good to go', () => {
  assert.deepEqual(
    kinds([
      { kind: 'heading', level: 1 },
      { kind: 'heading', level: 2 },
      { kind: 'picture', text: 'Two raised beds beside the gate' },
      { kind: 'picture', text: 'Map' },
      { kind: 'table', hasHeader: true },
      { kind: 'link', text: 'Garden opening times' },
      { kind: 'heading', level: 1 }
    ]),
    []
  );
});

test('pictures, tables, links and skipped headings are pointed out', () => {
  assert.deepEqual(
    kinds([
      { kind: 'picture', text: '' },
      { kind: 'picture', text: 'IMG_2041' },
      { kind: 'picture', text: 'Screenshot 2026-12-18 at 10.20.10 pm' },
      { kind: 'table', hasHeader: false },
      { kind: 'link', text: ' Click here ' },
      { kind: 'heading', level: 1 },
      { kind: 'heading', level: 3 }
    ]),
    [
      [0, 'picture'],
      [1, 'picture'],
      [2, 'picture'],
      [3, 'table'],
      [4, 'link'],
      [6, 'heading']
    ]
  );
});

test('100% is the middle of the zoom slider and every step goes there and back', () => {
  assert.equal(zoomToSlider(100), 50);
  assert.equal(sliderToZoom(0), 50);
  assert.equal(sliderToZoom(100), 200);
  for (let zoom = 50; zoom <= 200; zoom += 5) assert.equal(sliderToZoom(zoomToSlider(zoom)), zoom);
  assert.equal(clampZoom(999), 200);
  assert.equal(clampZoom('nonsense'), 100);
});

test('change case', () => {
  assert.equal(changeCase('hello THERE. how are you?', 'sentence'), 'Hello there. How are you?');
  assert.equal(changeCase("don't stop", 'title'), "Don't Stop");
  assert.equal(changeCase('Élan', 'upper'), 'ÉLAN');
  assert.equal(changeCase('ÉLAN', 'lower'), 'élan');
});
