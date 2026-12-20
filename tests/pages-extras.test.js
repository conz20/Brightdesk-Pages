'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const extras = require('../src/pages-extras');
const { writeWord } = require('../src/pages-word-writer');
const { toText, toMarkdown } = require('../src/pages-formats');
const { RecoveryService } = require('../src/recovery-service');

const BOOK = {
  id: 'b1',
  kind: 'book',
  authors: 'Smith, John; Lee, Ann',
  title: 'Growing beans',
  year: '2020',
  publisher: 'Field Press'
};
const ARTICLE = {
  id: 'a1',
  kind: 'article',
  authors: 'Mary Jones',
  title: 'Soil in spring',
  year: '2019',
  within: 'Garden Journal',
  volume: '12',
  pages: '4–9'
};
const words = pieces => pieces.map(piece => piece.text).join('');

test('a style and a source keep only what Pages understands', () => {
  const kept = extras.normalizeExtras({
    styles: [
      {
        id: 'x1',
        name: ' Note ',
        size: 13,
        colour: '#c62828',
        font: 'Inter";}body{',
        bold: true,
        odd: 1
      },
      { id: 'BAD ID', name: 'No' }
    ],
    sources: [{ ...BOOK, address: 'javascript:alert(1)' }, { id: 'n1' }],
    citing: 'other'
  });
  assert.deepEqual(kept.styles, [{ id: 'x1', name: 'Note', size: 13, bold: true, colour: '#c62828' }]);
  assert.deepEqual(kept.sources, [BOOK]);
  assert.equal(kept.citing, 'apa');
  assert.equal(extras.normalizeExtras({ styles: [], sources: [] }), null);
  assert.match(extras.styleSheet(kept.styles), /\.pages-own-x1\{[^}]*font-size:13pt[^}]*\}/);
});

test('sources are cited the way each style asks', () => {
  assert.equal(extras.cite(BOOK, 'apa'), '(Smith & Lee, 2020)');
  assert.equal(extras.cite(BOOK, 'mla', '12'), '(Smith and Lee 12)');
  assert.equal(extras.cite(BOOK, 'chicago'), '(Smith and Lee 2020)');
  assert.equal(extras.cite({ id: 'c', title: 'A long title about many small things' }, 'apa'), '(“A long title about…”, n.d.)');
  assert.equal(words(extras.reference(BOOK, 'apa')), 'Smith, J., & Lee, A. (2020). Growing beans. Field Press.');
  assert.equal(words(extras.reference(ARTICLE, 'apa')), 'Jones, M. (2019). Soil in spring. Garden Journal, 12, 4–9.');
  assert.equal(words(extras.reference(BOOK, 'mla')), 'Smith, John, and Ann Lee. Growing beans. Field Press, 2020.');
  assert.equal(words(extras.reference(ARTICLE, 'mla')), 'Jones, Mary. “Soil in spring.” Garden Journal, vol. 12, 2019, pp. 4–9.');
  assert.equal(words(extras.reference(ARTICLE, 'chicago')), 'Jones, Mary. 2019. “Soil in spring.” Garden Journal 12: 4–9.');
  assert.deepEqual(
    extras.inOrder([BOOK, ARTICLE]).map(source => source.id),
    ['a1', 'b1']
  );
});

test('a tab reaches to its stop, and makes room for words on the right or in the middle', () => {
  const stops = extras.readTabs('600r. 200l 400c');
  assert.deepEqual(
    stops.map(stop => stop.at),
    [200, 400, 600]
  );
  assert.deepEqual(extras.tabWidth(stops, 50), { width: 150, leader: '' });
  assert.deepEqual(extras.tabWidth(stops, 250, { after: 60 }), {
    width: 119,
    leader: ''
  });
  assert.deepEqual(extras.tabWidth(stops, 450, { after: 50 }), {
    width: 99,
    leader: '.'
  });
  assert.deepEqual(extras.tabWidth([], 50), { width: 46, leader: '' });
  assert.equal(extras.readTabs('12q'), null);
  assert.equal(
    extras.writeTabs([
      { at: 300.4, kind: 'l' },
      { at: 100, kind: 'r', leader: '.' }
    ]),
    '100r. 300l'
  );
});

test('lines on several levels get the right numbers', () => {
  assert.equal(extras.levelLabel('decimal', [2]), '2.');
  assert.equal(extras.levelLabel('decimal', [2, 1, 3]), '2.1.3');
  assert.equal(extras.levelLabel('outline', [1, 28]), 'ab.');
  assert.equal(extras.levelLabel('outline', [1, 2, 4]), 'iv.');
  assert.equal(extras.levelLabel('chapters', [9]), 'IX.');
});

test('only the marks that Pages makes stay in the text', () => {
  const ok = extras.isExtraAttribute;
  assert.ok(ok('P', 'class', 'pages-own-x1'));
  assert.ok(!ok('P', 'class', 'topbar'));
  assert.ok(ok('SPAN', 'style', 'width: 24.5px;'));
  assert.ok(!ok('SPAN', 'style', 'width: 24px; position: fixed'));
  assert.ok(ok('A', 'href', '#pages-caption-a1'));
  assert.ok(!ok('A', 'href', '#editor'));
  assert.ok(ok('OL', 'data-pages-levels', 'decimal'));
  assert.ok(!ok('P', 'data-pages-tabs', 'x'));
});

const rich = [
  { type: 'h1', anchor: 'pages-heading-a1', runs: [{ text: 'Beans' }] },
  {
    type: 'p',
    own: 'x1',
    tabs: '200l 600r.',
    runs: [{ text: 'Name' }, { text: '\t' }, { text: 'Price' }]
  },
  {
    type: 'p',
    runs: [{ text: 'See ' }, { text: 'Beans', link: '#pages-heading-a1' }, { text: ' on page ' }, { text: '1', link: '#pages-heading-a1', page: true }]
  },
  {
    type: 'p',
    list: 'numbers',
    level: 0,
    scheme: 'decimal',
    label: '1.',
    runs: [{ text: 'Dig' }]
  },
  {
    type: 'p',
    list: 'numbers',
    level: 1,
    scheme: 'decimal',
    label: '1.1',
    runs: [{ text: 'Find a spade' }]
  }
];

test('a Word file gets the styles, tabs, levels and links as its own', async () => {
  const own = extras.normalizeExtras({
    styles: [
      {
        id: 'x1',
        name: 'Price line',
        bold: true,
        colour: '#c62828',
        after: 12
      }
    ]
  });
  const zip = await JSZip.loadAsync(await writeWord({ rich, page: {}, title: 'Beans', extras: own }));
  const [xml, styles, numbers] = await Promise.all(['document', 'styles', 'numbering'].map(name => zip.file(`word/${name}.xml`).async('string')));
  assert.match(styles, /<w:style [^>]*w:customStyle="1"|<w:style [^>]*w:styleId="Ownx1"/);
  assert.match(styles, /<w:name w:val="Price line"\/>/);
  assert.match(xml, /<w:pStyle w:val="Ownx1"\/>/);
  assert.match(xml, /<w:tab w:val="right" w:pos="9000" w:leader="dot"\/>/);
  assert.match(xml, /<w:tab\/>/);
  assert.match(xml, /<w:bookmarkStart w:name="pages-heading-a1"/);
  assert.match(xml, /<w:hyperlink [^>]*w:anchor="pages-heading-a1"/);
  assert.match(xml, /PAGEREF pages-heading-a1/);
  assert.match(numbers, /w:lvlText w:val="%1\.%2"/);
});

test('plain text and Markdown keep the numbers of every level', () => {
  assert.match(toText(rich), /1\.1 Find a spade/);
  assert.match(toMarkdown(rich), /1\.1 Find a spade/);
});

test('a recovery copy holds the styles and sources', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-extras-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const service = new RecoveryService(folder);
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  await service.saveSnapshot({ id, productId: 'pages', title: 'Beans', html: '<p>Beans</p>', extras: { styles: [], sources: [BOOK], citing: 'mla' } });
  const back = await service.readSnapshot(id);
  assert.deepEqual(back.extras, { styles: [], sources: [BOOK], citing: 'mla' });
});
