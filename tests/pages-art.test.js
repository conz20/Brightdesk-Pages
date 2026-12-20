'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const art = require('../src/pages-art.js');
const objects = require('../src/pages-objects.js');
const looks = require('../src/pages-looks.js');
const library = require('../src/vendor/tabler-icons/icons.js');
const { writeWord } = require('../src/pages-word-writer.js');

const isSound = object => JSON.stringify(objects.read(JSON.stringify(object))) === JSON.stringify(object);

test('WordArt keeps its words and look, and draws every bend without loose signs', () => {
  for (const [bend] of art.BENDS) {
    for (let style = 0; style < art.STYLES.length; style += 1) {
      const made = objects.normalize({
        kind: 'wordart',
        words: '<Big> & "bold"',
        style,
        bend,
        size: 40,
        evil: 1
      });
      assert.deepEqual(made, {
        kind: 'wordart',
        words: '<Big> & "bold"',
        style,
        bend,
        size: 40
      });
      assert.ok(isSound(made));
      const { svg, width, height } = art.drawWords(made, 260);
      assert.ok(width > 0 && height > 0 && width < 1200 && height < 1200);
      assert.match(svg, /&lt;Big&gt; &amp;/);
      assert.equal(svg.includes('<Big>'), false);
      assert.doesNotMatch(svg, /NaN|undefined|null/);
    }
  }
  assert.equal(objects.normalize({ kind: 'wordart', words: '   ' }), null);
  assert.equal(
    objects.normalize({
      kind: 'wordart',
      words: 'x',
      style: 99,
      bend: 'evil',
      size: 9999
    }).bend,
    'none'
  );
});

test('every icon of the library can be put in a document', () => {
  const all = Object.values(library).flat();
  assert.ok(all.length > 5000);
  for (const [name, , way, filled] of all) {
    for (const [shape, solid] of [[way, false], ...(filled ? [[filled, true]] : [])]) {
      const made = objects.normalize({
        kind: 'icon',
        name,
        way: shape,
        solid,
        colour: '#112233',
        size: 96
      });
      assert.ok(made && made.way === shape, name);
    }
  }
  assert.ok(fs.existsSync(path.join(__dirname, '../src/vendor/tabler-icons/LICENSE')));
});

test('an icon cannot carry anything but lines', () => {
  for (const way of ['M0 0"/><script>', 'url(x)', '', 'M'.repeat(60_000)])
    assert.equal(objects.normalize({ kind: 'icon', name: 'x', way, solid: false }), null);
  const { svg } = art.drawIcon(
    objects.normalize({
      kind: 'icon',
      name: 'x',
      way: 'M0 0L9 9',
      solid: false,
      colour: 'red',
      size: 1
    })
  );
  assert.match(svg, /stroke="#1f1f24"/);
});

test('diagrams keep their words and draw all their kinds', () => {
  for (const [type] of art.DIAGRAMS) {
    const made = objects.normalize({
      kind: 'diagram',
      type,
      words: 'One <b>\n\tunder & it\nTwo\nThree',
      colour: '#2b52c0',
      many: true,
      width: 520,
      height: 300
    });
    assert.ok(isSound(made), type);
    const { svg } = art.drawDiagram(made);
    assert.match(svg, /One &lt;b&gt;/);
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
  assert.equal(objects.normalize({ kind: 'diagram', type: 'evil', words: 'x' }), null);
  assert.equal(objects.normalize({ kind: 'diagram', type: 'process', words: '\n \n' }), null);
});

test('each new object says what it is', () => {
  assert.equal(objects.describe({ kind: 'wordart', words: 'Hi' }), 'WordArt: Hi');
  assert.equal(objects.describe({ kind: 'icon', name: 'arrow-left' }), 'Icon: arrow left');
  assert.equal(objects.describe({ kind: 'diagram', type: 'process', words: 'A\nB' }), 'Diagram: A, B');
});

test('effects on letters stay in the text and go into Word', async () => {
  for (const effect of Object.keys(art.EFFECTS)) assert.ok(looks.isLookAttribute('SPAN', 'data-pages-effect', effect));
  assert.equal(looks.isLookAttribute('SPAN', 'data-pages-effect', 'evil'), false);
  assert.equal(looks.isLookAttribute('P', 'data-pages-effect', 'glow'), false);
  const rich = [
    {
      type: 'p',
      runs: Object.keys(art.EFFECTS).map(effect => ({
        text: effect,
        effect
      }))
    }
  ];
  const zip = await JSZip.loadAsync(await writeWord({ rich, page: {}, title: 'T' }));
  const body = await zip.file('word/document.xml').async('string');
  for (const part of ['<w14:shadow ', '<w14:glow ', '<w14:textOutline ']) assert.ok(body.includes(part), part);
  assert.match(body, /<w:rPr>(?:(?!<\/w:rPr>).)*<w14:glow .*?<\/w14:glow><\/w:rPr>/);
});

test('both halves of a split window show the same looks', () => {
  const css = ['styles.css', 'pages-look.css'].map(name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8')).join('\n');
  const rules = [...css.matchAll(/([^{}]*#editor(?:\[data-style-set|\.shows-marks)[^{}]*)\{/g)].map(found => found[1].replace(/\/\*.*?\*\//gs, '').trim());
  assert.ok(rules.length > 10);
  for (const rule of rules) {
    for (const [part] of rule.matchAll(/#editor(?:\[data-style-set="\w+"\]|\.shows-marks)/g)) {
      assert.ok(rule.includes(part.replace('#editor', '.pages-split-view > .editor')), rule);
    }
  }
});
