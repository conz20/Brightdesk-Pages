'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const JSZip = require('jszip');
const parts = require('../src/pages-parts.js');
const extras = require('../src/pages-extras.js');
const objects = require('../src/pages-objects.js');
const { writeWord } = require('../src/pages-word-writer.js');
const { factsFromWord } = require('../src/word-facts.js');

test('the index puts words in order, with their pages and the words below them', () => {
  const made = parts.indexOf([
    { entry: 'pears', page: 3 },
    { entry: 'Apples:green', page: 2 },
    { entry: 'Apples', page: 4 },
    { entry: 'Apples', page: 1 },
    { entry: 'Apples', page: 1 },
    { entry: 'Apples', page: 2 },
    { entry: 'Éclairs', page: 9 },
    { entry: '7 days', page: 5 }
  ]);
  assert.deepEqual(made, [
    { letter: '#', entries: [{ text: '7 days', pages: '5', below: [] }] },
    {
      letter: 'A',
      entries: [
        {
          text: 'Apples',
          pages: '1, 2, 4',
          below: [{ text: 'green', pages: '2' }]
        }
      ]
    },
    { letter: 'E', entries: [{ text: 'Éclairs', pages: '9', below: [] }] },
    { letter: 'P', entries: [{ text: 'pears', pages: '3', below: [] }] }
  ]);
  assert.equal(parts.pagesText([1, 2, 3, 5, 8, 9]), '1–3, 5, 8, 9');
});

test('names of places follow the rules of Word', () => {
  assert.equal(parts.bookmarkName('  My place 2 '), 'My_place_2');
  assert.equal(parts.bookmarkName('2 fast'), '');
  assert.equal(parts.bookmarkName('a-b'), '');
  assert.equal(parts.bookmarkName('x'.repeat(41)), '');
});

test('only known marks stay in the text', () => {
  const stays = (tag, name, value) => extras.isExtraAttribute(tag, name, value);
  assert.ok(stays('SPAN', 'class', 'pages-index-mark'));
  assert.ok(stays('SPAN', 'data-pages-entry', 'Apples:green'));
  assert.ok(stays('SPAN', 'id', 'pages-bookmark-My_place'));
  assert.ok(stays('A', 'href', '#pages-bookmark-My_place'));
  assert.ok(stays('SPAN', 'data-pages-field', 'list'));
  assert.ok(stays('SPAN', 'data-pages-choices', 'Yes|No'));
  assert.ok(stays('P', 'class', 'pages-index-below'));
  assert.ok(stays('DIV', 'class', 'pages-figures'));
  for (const [tag, name, value] of [
    ['DIV', 'id', 'pages-bookmark-x'],
    ['SPAN', 'id', 'pages-bookmark-a b'],
    ['SPAN', 'data-pages-field', 'script'],
    ['SPAN', 'data-pages-entry', 'x'.repeat(201)],
    ['SPAN', 'onclick', 'x']
  ])
    assert.equal(stays(tag, name, value), false, `${name}=${value}`);
});

test('facts about a document and its protection are kept, and nothing else', () => {
  const [salt, hash] = [16, 32].map(size => Buffer.alloc(size, 7).toString('base64'));
  const kept = extras.normalizeExtras({
    facts: { author: ' Ann\n', subject: 'Trees', evil: 'x', keywords: '' },
    guard: { mode: 'forms', salt, hash, more: 1 }
  });
  assert.deepEqual(kept.facts, { author: 'Ann', subject: 'Trees' });
  assert.deepEqual(kept.guard, { mode: 'forms', salt, hash });
  assert.equal(extras.normalizeExtras({ facts: {}, guard: { mode: 'all' } }), null);
  assert.deepEqual(extras.normalizeExtras({ guard: { mode: 'read', hash: 'short' } }).guard, { mode: 'read' });
});

test('a signature line is an object that can be signed', () => {
  const made = objects.normalize({
    kind: 'signature',
    name: 'Ann Lee',
    role: 'Director',
    signed: 'Ann Lee',
    date: '20/12/2026',
    x: 1
  });
  assert.deepEqual(made, {
    kind: 'signature',
    name: 'Ann Lee',
    role: 'Director',
    signed: 'Ann Lee',
    date: '20/12/2026',
    strokes: []
  });
  const { svg } = objects.drawSignature({ ...made, name: '<b>' });
  assert.match(svg, /&lt;b&gt;/);
  assert.equal(svg.includes('<b>'), false);
  assert.equal(objects.describe(made), 'Signature line: Ann Lee, Director. Signed by Ann Lee, 20/12/2026');
});

async function word(given) {
  const zip = await JSZip.loadAsync(await writeWord({ page: {}, title: 'T', ...given }));
  const read = name => zip.file(name).async('string');
  return {
    body: await read('word/document.xml'),
    settings: await read('word/settings.xml'),
    core: await read('docProps/core.xml'),
    app: await read('docProps/app.xml'),
    zip
  };
}

test('Word gets index entries, bookmarks, links to them and boxes to fill in', async () => {
  const { body } = await word({
    rich: [
      {
        type: 'p',
        runs: [
          { text: 'See ' },
          { mark: { kind: 'bookmark', name: 'My_place' } },
          { text: 'here' },
          { mark: { kind: 'bookmarkEnd', name: 'My_place' } },
          { mark: { kind: 'entry', entry: 'A "b":c' } },
          { text: 'go', link: '#pages-bookmark-My_place' },
          {
            text: 'Yes',
            field: { kind: 'list', choices: ['Yes', 'No & never'] }
          },
          {
            text: 'Your name',
            field: { kind: 'text', hint: 'Your name', empty: true }
          },
          { text: '☒', field: { kind: 'tick' } },
          { text: '20/12/2026', field: { kind: 'date' } }
        ]
      }
    ]
  });
  const id = /<w:bookmarkStart[^>]*w:name="My_place"[^>]*>/.exec(body)[0].match(/w:id="(\d+)"/)[1];
  assert.match(body, new RegExp(`<w:bookmarkEnd w:id="${id}"/>`));
  assert.match(body, /<w:instrText[^>]*> XE (?:"|&quot;)A (?:'|&apos;)b(?:'|&apos;):c(?:"|&quot;) <\/w:instrText>/);
  assert.match(body, /<w:hyperlink[^>]*w:anchor="My_place"/);
  assert.match(body, /<w:dropDownList>.*w:displayText="No &amp; never".*<\/w:dropDownList>/);
  assert.match(body, /<w:showingPlcHdr\/>/);
  assert.match(body, /<w14:checkbox><w14:checked w14:val="1"\/>/);
  assert.match(body, /<w:date(?: |>)/);
  assert.equal((body.match(/<w:sdt>/g) || []).length, 4);
});

test('Word gets the facts and the protection, and Pages reads them again', async () => {
  const facts = {
    author: 'Ann & Bo',
    subject: 'Trees',
    keywords: 'oak, elm',
    comments: 'First',
    category: 'Garden',
    company: 'Green',
    manager: 'Cy'
  };
  const { core, settings, app, zip } = await word({
    rich: [{ type: 'p', runs: [{ text: 'x' }] }],
    extras: { facts, guard: { mode: 'comments' } }
  });
  assert.match(core, /<dc:creator>Ann &amp; Bo<\/dc:creator>/);
  assert.match(core, /<cp:category>Garden<\/cp:category>/);
  assert.match(app, /<Company>Green<\/Company>/);
  // Word wants the settings in their own order: protection comes before the width of a tab.
  assert.match(settings, /<w:documentProtection w:edit="comments" w:enforcement="1"\/>.*<w:defaultTabStop/);
  const read = await factsFromWord(async name => zip.file(name)?.async('string') ?? null);
  assert.deepEqual(read, { facts, guard: { mode: 'comments' } });
});

test('a Word file without facts gives none', async () => {
  const { zip } = await word({ rich: [{ type: 'p', runs: [{ text: 'x' }] }] });
  assert.equal(await factsFromWord(async name => zip.file(name)?.async('string') ?? null), null);
});
