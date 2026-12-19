'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const running = require('../src/pages-running');
const { paginateBlocks } = require('../src/page-pagination');
const formats = require('../src/pages-formats');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service');
const { RecoveryService } = require('../src/recovery-service');

const plan = {
  header: { left: 'Garden plan', center: '', right: '{date}' },
  footer: { left: '{title}', center: '', right: 'Page {page} of {pages}' },
  firstDifferent: true
};

test('a header or footer keeps plain words only and an empty one is nothing', () => {
  assert.deepEqual(running.normalizeRunning(plan), plan);
  assert.equal(running.normalizeRunning({ header: { left: '  ' } }), null);
  assert.equal(running.normalizeRunning('words'), null);
  const odd = running.normalizeRunning({
    header: { left: 'a\nb\u0007c', center: 7, extra: 'x' },
    footer: []
  });
  assert.deepEqual(odd.header, { left: 'a bc', center: '', right: '' });
  assert.equal(running.normalizeRunning({ footer: { left: 'x'.repeat(900) } }).footer.left.length, 200);
});

test('page numbers chosen in an older version become a footer', () => {
  assert.equal(running.runningOf({ pageNumbers: true }).footer.center, '{page}');
  assert.deepEqual(running.runningOf({ pageNumbers: true, running: plan }), plan);
  assert.equal(running.runningOf({}), null);
});

test('the fields are filled in for each page and the first page can be left out', () => {
  const facts = { page: 2, pages: 5, date: '20/12/2026', title: 'Plan' };
  assert.equal(running.fill('Page {page} of {pages}, {title} {date} {other}', facts), 'Page 2 of 5, Plan 20/12/2026 {other}');
  assert.equal(running.partOf(plan, 'footer', facts).right, 'Page 2 of 5');
  assert.equal(running.partOf(plan, 'footer', { ...facts, page: 1 }), null);
  assert.equal(
    running.partOf({ ...plan, firstDifferent: false }, 'footer', {
      ...facts,
      page: 1
    }).right,
    'Page 1 of 5'
  );
});

test('a footnote takes its room on the page that holds its number', () => {
  const line = { height: 40 };
  assert.deepEqual(paginateBlocks([line, line], 100), [[0, 1]]);
  assert.deepEqual(paginateBlocks([line, { height: 40, notesHeight: 25 }], 100), [[0], [1]]);
  assert.deepEqual(paginateBlocks([line, { height: 40, notesHeight: 5 }], 100), [[0, 1]]);
  assert.deepEqual(
    paginateBlocks(
      [
        { height: 30, notesHeight: 5 },
        { height: 30, notesHeight: 5 },
        { height: 30, notesHeight: 5 }
      ],
      100
    ),
    [[0, 1], [2]]
  );
});

test('footnotes from a Word file become Pages footnotes', () => {
  const html =
    '<p>Bees<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup> and<sup><a href="#endnote-1" id="endnote-ref-1">[2]</a></sup></p>' +
    '<ol><li id="footnote-1"><p> Seen &amp; <b>counted</b>. <a href="#footnote-ref-1">↑</a></p></li><li id="endnote-1"><p> End. <a href="#endnote-ref-1">↑</a></p></li></ol>';
  const out = running.notesFromWord(html);
  assert.ok(out.startsWith('<p>Bees<sup class="pages-footnote" data-note="Seen &amp; counted.">1</sup> and<sup><a href="#endnote-1"'));
  assert.ok(!out.includes('id="footnote-1"'));
  assert.ok(out.includes('<li id="endnote-1">'));
  const only = running.notesFromWord(
    '<p>A<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p><ol><li id="footnote-1"><p> B <a href="#footnote-ref-1">↑</a></p></li></ol>'
  );
  assert.equal(only, '<p>A<sup class="pages-footnote" data-note="B">1</sup></p>');
});

const rich = [
  {
    type: 'p',
    runs: [{ text: 'Bees' }, { footnote: 'Seen in May' }, { text: ' came.' }]
  }
];

test('plain text, Markdown and Rich Text keep the footnotes', () => {
  assert.equal(formats.toText(rich), 'Bees[1] came.\n\n[1] Seen in May\n');
  assert.equal(formats.toMarkdown(rich), 'Bees[^1] came.\n\n[^1]: Seen in May\n');
  const rtf = formats.toRtf(rich, { size: 'A4' }, plan, 'Plan');
  assert.match(rtf, /\\chftn\}\{\\footnote[^}]*\{\\super\\chftn\} Seen in May\}/);
  assert.ok(rtf.includes('\\titlepg'));
  assert.match(rtf, /\{\\header[^\n]*Garden plan/);
  assert.match(rtf, /\{\\footer[^\n]*Plan[^\n]*\\chpgn[^\n]*NUMPAGES/);
});

test('OpenDocument keeps the footnotes, the header and the footer', async () => {
  const zip = await JSZip.loadAsync(await formats.toOdt(rich, { size: 'A4' }, 'Plan', plan));
  const content = await zip.file('content.xml').async('string');
  assert.match(
    content,
    /<text:note text:id="ftn1" text:note-class="footnote"><text:note-citation>1<\/text:note-citation><text:note-body><text:p[^>]*>Seen in May<\/text:p>/
  );
  const styles = await zip.file('styles.xml').async('string');
  assert.match(styles, /<style:header><text:p[^>]*>Garden plan<text:tab\/><text:tab\/><text:date/);
  assert.match(styles, /<style:footer>.*<text:page-number[^>]*>.*<text:page-count/);
  assert.ok(styles.includes('<style:header-first>'));
});

test('a Word file carries the paper, header, footer and footnotes out and back in', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-notes-'));
  const file = path.join(folder, 'plan.docx');
  try {
    const runs = [
      { text: 'Bees', comments: [] },
      { text: '', footnote: 'Seen in May', comments: [] },
      { text: ' came.', comments: [] }
    ];
    await exportOfficeFile(
      {
        kind: 'pages',
        title: 'Plan',
        html: '',
        blocks: [{ type: 'paragraph', text: 'Bees came.', runs }],
        page: { size: 'Letter', orientation: 'landscape', margin: 'narrow' },
        running: plan
      },
      file
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const main = await zip.file('word/document.xml').async('string');
    assert.ok(main.includes('<w:footnoteReference w:id="1"/>'));
    assert.match(main, /<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/);
    assert.ok(main.includes('<w:titlePg/>'));
    assert.ok((await zip.file('word/footnotes.xml').async('string')).includes('Seen in May'));
    const back = await openOfficeFile(file);
    assert.ok(back.html.includes('<sup class="pages-footnote" data-note="Seen in May">1</sup>'), back.html);
    assert.deepEqual(back.running, plan);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('a web page lists its footnotes at the end', () => {
  const html = running.notesForWeb('<p>Bees<sup class="pages-footnote" data-note="Seen &lt;in&gt; May">1</sup></p>');
  assert.equal(
    html,
    '<p>Bees<sup id="note-ref-1"><a href="#note-1">1</a></sup></p><hr><ol><li id="note-1">Seen &lt;in&gt; May <a href="#note-ref-1">Back</a></li></ol>'
  );
  assert.equal(running.notesForWeb('<p>None</p>'), '<p>None</p>');
});

test('a recovery copy keeps the header and footer', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-running-'));
  try {
    const service = new RecoveryService(folder);
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Plan',
      html: '<p>x</p>',
      importWarnings: [],
      running: plan
    });
    assert.deepEqual(saved.running, plan);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('only a sound footnote mark is kept when a document is opened', () => {
  assert.equal(running.isNoteAttribute('SUP', 'class', 'pages-footnote'), true);
  assert.equal(running.isNoteAttribute('SUP', 'data-note', 'Seen in May'), true);
  assert.equal(running.isNoteAttribute('SUP', 'data-note', 'x'.repeat(5001)), false);
  assert.equal(running.isNoteAttribute('P', 'data-note', 'Seen'), false);
  assert.equal(running.isNoteAttribute('SUP', 'class', 'pages-doc-note'), true);
  assert.equal(running.isNoteAttribute('OL', 'class', 'pages-doc-notes'), true);
  assert.equal(running.isNoteAttribute('SUP', 'onclick', 'x'), false);
});
