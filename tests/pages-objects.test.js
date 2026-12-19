'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const library = require('../src/shape-library');
const objects = require('../src/pages-objects');
const { writeWord } = require('../src/pages-word-writer');

test('there are at least 150 shapes, each with its own name, and all stay inside their box', () => {
  const names = library.names();
  assert.ok(names.length >= 150, `${names.length} shapes`);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) {
    const { d, more = '' } = library.get(name);
    assert.match(d, /^M/, name);
    assert.doesNotMatch(d + more, /NaN|undefined|Infinity/, name);
    // Corner points only: the handles of a curve may lie outside.
    const ends = [...(d + more).matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].flatMap(found => [Number(found[1]), Number(found[2])]);
    const outside = ends.filter(value => value < -0.5 || value > 100.5);
    assert.deepEqual(outside, [], name);
  }
});

test('a shape is stretched to its size with the line inside the picture', () => {
  const { d } = library.pathsOf('Rectangle', 200, 100, 4);
  assert.equal(d, 'M2 2L198 2L198 98L2 98Z');
  assert.match(
    library.draw('Cube', {
      width: 50,
      height: 50,
      fill: '#ffffff',
      line: '#000000',
      weight: 1
    }),
    /^<svg[^>]+width="50"/
  );
});

test('only objects that Pages can draw are kept in a document', () => {
  const heart = {
    kind: 'shape',
    shape: 'Heart',
    fill: '#ff0000',
    line: 'none',
    weight: 1,
    words: 'Hi',
    width: 90,
    height: 80
  };
  const written = JSON.stringify(objects.normalize(heart));
  assert.ok(objects.isObjectAttribute('IMG', 'data-pages-object', written));
  assert.ok(!objects.isObjectAttribute('P', 'data-pages-object', written));
  assert.equal(objects.read('{"kind":"script"}'), null);
  assert.equal(objects.read('not json'), null);
  assert.equal(objects.normalize({ kind: 'shape', shape: 'Nothing' }), null);
  assert.equal(objects.normalize({ kind: 'shape', shape: 'Heart', fill: 'url(x)' }).fill, '#dfe7fb');
});

test('an equation is read the way it is written by hand', () => {
  const math = objects.toMathml('x = (-b +- sqrt(b^2 - 4ac))/(2a)');
  assert.match(math, /<mfrac><mrow><mo>−<\/mo><mi>b<\/mi><mo>±<\/mo><msqrt>/);
  assert.match(math, /<msup><mi>b<\/mi><mn>2<\/mn><\/msup>/);
  assert.match(math, /<mrow><mn>2<\/mn><mi>a<\/mi><\/mrow><\/mfrac>/);
  assert.match(objects.toMathml('sum_(i=1)^n x_i'), /<munderover><mo>∑<\/mo>.*<msub><mi>x<\/mi><mi>i<\/mi><\/msub>/);
  assert.match(objects.toMathml('int_0^1 x dx'), /<msubsup><mo>∫<\/mo>/);
  assert.match(objects.toMathml('x^-1'), /<msup><mi>x<\/mi><mrow><mo>−<\/mo><mn>1<\/mn><\/mrow><\/msup>/);
  assert.match(objects.toMathml('root(3, x+1)'), /<mroot>/);
  assert.match(objects.toMathml('\\alpha + beta'), /α.*β/);
  assert.match(objects.toMathml('sin(theta)'), /mathvariant="normal">sin/);
  assert.match(objects.toMathml('"speed" = a<b'), /<mtext>speed<\/mtext>.*<mo>&lt;<\/mo>/);
});

test('an unfinished equation says what is missing', () => {
  assert.throws(() => objects.readEquation(''), /Write an equation first/);
  assert.throws(() => objects.readEquation('1/'), /missing after “\/”/);
  assert.throws(() => objects.readEquation('(a+b'), /has no “\)”/);
  assert.throws(() => objects.readEquation('a+b)'), /no opening one/);
  assert.throws(() => objects.readEquation('^2'), /in front of it/);
  assert.throws(() => objects.readEquation('root(x)'), /root\(3, x\)/);
});

test('Word gets a real equation, not a picture of one', async () => {
  const equation = words => ({
    type: 'p',
    runs: [
      {
        picture: {
          data: '',
          alt: 'Equation',
          width: 100,
          height: 40,
          equation: words
        }
      }
    ]
  });
  const rich = [equation('x = (-b +- sqrt(b^2-4ac))/(2a)'), equation('sum_(i=1)^n x_i + prod_(k=1)^3 k + int_0^1 f(x) dx + root(3, y)')];
  const zip = await JSZip.loadAsync(await writeWord({ rich, page: {}, title: 'Maths' }));
  const xml = await zip.file('word/document.xml').async('string');
  for (const tag of ['m:oMath', 'm:f', 'm:rad', 'm:sSup', 'm:nary', 'm:d']) assert.ok(xml.includes(`<${tag}>`), tag);
  assert.ok(!xml.includes('<w:drawing>'));
});

test('a drawing keeps its strokes and can be drawn again', () => {
  const strokes = [{ colour: '#c62828', size: 4, points: [1.4, 2, 30, 40] }, { points: 'no' }];
  const drawing = objects.normalize({
    kind: 'drawing',
    width: 300,
    height: 100,
    strokes
  });
  assert.equal(drawing.strokes.length, 1);
  assert.match(objects.drawStrokes(drawing), /d="M1 2L30 40"[^>]+stroke="#c62828"/);
  assert.equal(objects.describe(drawing), 'Drawing');
});

test('a line in a Word file grows with the picture in it', async () => {
  const zip = await JSZip.loadAsync(await writeWord({ rich: [{ type: 'p', runs: [{ text: 'One' }] }], page: {}, title: 'Lines' }));
  assert.match(await zip.file('word/styles.xml').async('string'), /<w:spacing [^>]*w:lineRule="auto"/);
});
