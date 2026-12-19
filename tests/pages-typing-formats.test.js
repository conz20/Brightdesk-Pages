'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const JSZip = require('jszip');
const { correct } = require('../src/pages-typing-rules.js');
const formats = require('../src/pages-formats.js');
const { exportOfficeFile } = require('../src/file-service.js');

const ALL = { quotes: true, words: true, capitals: true, blocks: true };
// Types the text one key at a time and puts every correction in place, as the window does.
function typed(text, on = ALL) {
  let now = '';
  for (const key of text) {
    now += key;
    const fix = correct(now, on);
    if (!fix || fix.block) continue;
    const end = now.length - fix.after;
    now = now.slice(0, end - fix.length) + fix.text + now.slice(end);
  }
  return now;
}

test('straight quotes become curly, the right way round', () => {
  assert.equal(typed("She said \"yes\" ('no') and it's fine."), 'She said “yes” (‘no’) and it’s fine.');
  assert.equal(typed('"Yes"', { ...ALL, quotes: false }), '"Yes"');
});

test('common slips are put right when the word is finished, with its capitals', () => {
  assert.equal(typed('I saw teh cat. Teh dog recieved it, '), 'I saw the cat. The dog received it, ');
  assert.equal(typed("So i think i'm right "), 'So I think I’m right ');
  assert.equal(typed('THe end '), 'The end ');
  assert.equal(typed('I saw teh'), 'I saw teh', 'an unfinished word is left alone');
  assert.equal(typed('I saw teh cat ', { ...ALL, words: false }), 'I saw teh cat ');
});

test('addresses, short forms and names with their own capitals are left alone', () => {
  for (const text of ['See example.com/teh now ', 'Mail teh@example.com now ', 'Use e.g. this one ', 'My iPhone and PCs ', 'Ask Dr. smith '])
    assert.equal(typed(text), text);
});

test('sentences start with a capital letter', () => {
  assert.equal(typed('hello there. how are you? fine '), 'Hello there. How are you? Fine ');
  assert.equal(typed('hello there ', { ...ALL, capitals: false }), 'hello there ');
});

test('dashes and signs', () => {
  assert.equal(typed('Word--word then one - two and (c) 2026... '), 'Word—word then one – two and © 2026… ');
  assert.equal(typed('Well-known '), 'Well-known ');
});

test('a mark at the start of a line makes a list or a heading', () => {
  const at = text => correct(text, ALL);
  assert.deepEqual(at('- '), { block: 'bullets', length: 2, after: 0 });
  assert.deepEqual(at('* '), { block: 'bullets', length: 2, after: 0 });
  assert.deepEqual(at('1. '), { block: 'numbers', length: 3, after: 0 });
  assert.deepEqual(at('## '), { block: 'H2', length: 3, after: 0 });
  assert.equal(at('a - '), null);
  assert.equal(correct('- ', { ...ALL, blocks: false }), null);
});

/* ---------- formats ---------- */
// A small red picture, drawn here.
function picture(width, height) {
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const size = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([200, 30, 30]))]);
  const bytes = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    part('IHDR', head),
    part('IDAT', zlib.deflateSync(Buffer.concat(Array(height).fill(row)))),
    part('IEND', Buffer.alloc(0))
  ]);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}
const PNG = picture(96, 48);
const run = (text, style = {}) => ({ text, ...style });
const cell = text => [{ type: 'p', runs: [run(text)] }];
const DOCUMENT = [
  { type: 'h1', runs: [run('Plan & <aims>')] },
  {
    type: 'p',
    align: 'center',
    runs: [run('Some '), run('bold ', { bold: true }), run('and '), run('red', { color: '#c00000', size: 18 }), run(' café 😀 *star*')]
  },
  { type: 'p', list: 'bullets', level: 0, runs: [run('One')] },
  { type: 'p', list: 'bullets', level: 1, runs: [run('Inside')] },
  { type: 'p', list: 'numbers', level: 0, runs: [run('First')] },
  { type: 'p', list: 'numbers', level: 0, runs: [run('Second')] },
  { type: 'quote', runs: [run('Well said')] },
  {
    type: 'p',
    runs: [run('the site', { link: 'https://example.com/a?b=1&c=2' })]
  },
  {
    type: 'table',
    rows: [
      [cell('Job'), cell('Who | when')],
      [cell('Gate'), cell('Sam')]
    ]
  },
  { type: 'break' },
  {
    type: 'p',
    runs: [{ picture: { data: PNG, alt: 'A dot', width: 96, height: 48 } }]
  },
  { type: 'line' }
];
const PAGE = { size: 'A4', orientation: 'portrait', margin: 'normal' };

test('Markdown keeps headings, lists, links, tables and emphasis, and escapes the rest', () => {
  const text = formats.toMarkdown(DOCUMENT);
  for (const part of [
    '# Plan & \\<aims\\>',
    'Some **bold** and red café 😀 \\*star\\*',
    '- One\n  - Inside',
    '1. First\n2. Second',
    '> Well said',
    '[the site](https://example.com/a?b=1&c=2)',
    '| Job | Who \\| when |\n| --- | --- |\n| Gate | Sam |',
    `![A dot](${PNG})`
  ])
    assert.ok(text.includes(part), `${part}\n\n${text}`);
});

test('plain text reads like the page', () => {
  const text = formats.toText(DOCUMENT);
  assert.ok(text.includes('• One\n    • Inside\n1. First\n2. Second'), text);
  assert.ok(text.includes('Job\tWho | when'));
});

test('RTF is plain ASCII with balanced brackets, and any letter survives', () => {
  const text = formats.toRtf(DOCUMENT, PAGE);
  assert.ok(text.startsWith('{\\rtf1'));
  assert.ok([...text].every(sign => sign.codePointAt(0) < 128));
  const bare = text.replace(/\\[\\{}]/g, '');
  assert.equal(bare.split('{').length, bare.split('}').length);
  assert.ok(text.includes('caf\\u233?'));
  assert.ok(text.includes('\\u-10179?\\u-8704?'), 'an emoji is written as its two halves');
  assert.ok(text.includes('\\pngblip') && text.includes('\\trowd') && text.includes('HYPERLINK "https://example.com/a?b=1&c=2"'));
});

test('ODT is a real OpenDocument package', async () => {
  const bytes = await formats.toOdt(DOCUMENT, PAGE, 'Plan & aims');
  assert.equal(bytes.subarray(30, 38).toString(), 'mimetype', 'the type comes first');
  assert.equal(bytes.readUInt16LE(8), 0, 'and is not compressed');
  const zip = await JSZip.loadAsync(bytes);
  assert.equal(await zip.file('mimetype').async('string'), 'application/vnd.oasis.opendocument.text');
  const content = await zip.file('content.xml').async('string');
  for (const part of ['Plan &amp; &lt;aims&gt;', 'café 😀', 'text:outline-level="1"', 'xlink:href="https://example.com/a?b=1&amp;c=2"', 'Pictures/1.png'])
    assert.ok(content.includes(part), part);
  assert.ok(zip.file('Pictures/1.png') && zip.file('styles.xml') && zip.file('META-INF/manifest.xml'));
});

test('links that could run something are written as plain words', () => {
  const bad = [{ type: 'p', runs: [run('click', { link: 'javascript:alert(1)' })] }];
  assert.equal(formats.toMarkdown(bad).trim(), 'click');
  assert.ok(!formats.toRtf(bad, PAGE).includes('javascript'));
});

test('saving goes through the file service and replaces the file only when it is complete', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'pages-formats-'));
  try {
    for (const ext of ['odt', 'rtf', 'md', 'txt']) {
      const file = path.join(folder, `plan.${ext}`);
      await fs.writeFile(file, 'old');
      await exportOfficeFile({ kind: 'pages', title: 'Plan', rich: DOCUMENT, page: PAGE }, file);
      assert.ok((await fs.stat(file)).size > 100, ext);
      await fs.writeFile(file, 'old');
      await assert.rejects(exportOfficeFile({ kind: 'pages', title: 'Plan', rich: 'nothing' }, file), /could not be read/i);
      assert.equal(await fs.readFile(file, 'utf8'), 'old');
    }
    assert.equal((await fs.readdir(folder)).length, 4, 'nothing half-written is left behind');
  } finally {
    await fs.rm(folder, { recursive: true });
  }
});
