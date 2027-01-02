'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const review = require('../src/pages-review.js');
const { exportOfficeFile } = require('../src/file-service.js');

const exportToFile = (file, payload) => exportOfficeFile(payload, file);

const at = '2026-12-19T02:00:00.000Z';
const comment = {
  id: 'c1',
  by: 'Amara',
  at,
  text: 'Is this the right day?',
  done: false,
  replies: [{ by: 'Bruno', at, text: 'Yes' }]
};
const text = value => ({ nodeType: 3, textContent: value });
const element = (tagName, attributes, ...childNodes) => ({
  nodeType: 1,
  tagName: tagName.toUpperCase(),
  childNodes,
  getAttribute: name => attributes[name] ?? null
});

test('a comment is read back exactly as it was written', () => {
  assert.deepEqual(review.readComment(review.writeComment(comment)), comment);
});

test('a comment that is damaged, too long or carries something extra is refused', () => {
  assert.equal(review.readComment('{'), null);
  assert.equal(review.readComment('null'), null);
  assert.equal(review.readComment(JSON.stringify({ ...comment, text: '' })), null);
  assert.equal(review.readComment(JSON.stringify({ ...comment, text: 'x'.repeat(5001) })), null);
  assert.equal(review.readComment(JSON.stringify({ ...comment, at: 'yesterday' })), null);
  assert.equal(review.readComment(JSON.stringify({ ...comment, replies: [{ by: 'Bruno', at, text: 4 }] })), null);
  assert.equal(review.readComment(JSON.stringify({ ...comment, onclick: 'run()' })), null);
});

test('a comment can carry the initials of its writer, and one without them is as it was', () => {
  const signed = { ...comment, initials: 'AK', replies: [{ by: 'Bruno', at, text: 'Yes', initials: 'B' }] };
  assert.deepEqual(review.readComment(review.writeComment(signed)), signed);
  assert.equal(review.writeComment(comment).includes('initials'), false);
  for (const initials of ['', ' A', 'x'.repeat(10), 7, 'A\n']) assert.equal(review.readComment(JSON.stringify({ ...comment, initials })), null, String(initials));
});

test('initials come from a name when nobody wrote any', () => {
  for (const [name, initials] of [
    ['Amara', 'A'],
    ['amara okafor', 'AO'],
    ['Ana Maria de la Cruz', 'AC'],
    ['王小明', '王'],
    ['Émile Zola', 'ÉZ']
  ])
    assert.equal(review.initialsOf(name), initials);
});

test('only review marks in their own places may stay in a document', () => {
  const written = review.writeComment(comment);
  assert.equal(review.isReviewAttribute('SPAN', 'data-pages-comment', written), true);
  assert.equal(review.isReviewAttribute('P', 'data-pages-comment', written), false);
  assert.equal(review.isReviewAttribute('INS', 'data-by', 'Amara'), true);
  assert.equal(review.isReviewAttribute('DEL', 'datetime', at), true);
  assert.equal(review.isReviewAttribute('INS', 'cite', 'https://example.com'), false);
  assert.equal(review.isReviewAttribute('INS', 'onclick', 'run()'), false);
  assert.equal(review.isReviewAttribute('SPAN', 'data-by', 'Amara'), false);
  assert.equal(review.isReviewAttribute('DEL', 'datetime', 'soon'), false);
});

test('the words of a paragraph keep their look, changes and comments', () => {
  const paragraph = element(
    'p',
    {},
    text('Open on '),
    element('del', { 'data-by': 'Amara', datetime: at }, text('Friday')),
    element('ins', { 'data-by': 'Amara', datetime: at }, element('b', {}, text('Saturday'))),
    element('span', { 'data-pages-comment': review.writeComment(comment) }, text(' 6 March'))
  );
  const runs = review.readRuns(paragraph);
  assert.deepEqual(
    runs.map(run => [run.text, run.bold, run.change?.kind, run.comments.map(item => item.id)]),
    [
      ['Open on ', false, undefined, []],
      ['Friday', false, 'delete', []],
      ['Saturday', true, 'insert', []],
      [' 6 March', false, undefined, ['c1']]
    ]
  );
  assert.equal(runs[1].change.by, 'Amara');
});

test('changes that touch and are of one kind count as one change', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(id => ({
    id,
    tagName: id === 'c' ? 'INS' : 'DEL',
    by: 'Amara'
  }));
  a.next = b;
  b.next = c;
  const groups = review.groupChanges(
    [a, b, c, d],
    (one, two) => one.next === two,
    item => item.by
  );
  assert.deepEqual(
    groups.map(group => group.map(item => item.id)),
    [['a', 'b'], ['c'], ['d']]
  );
});

test('a Word file gets real tracked changes and real comments', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'pages-review-'));
  try {
    const file = path.join(folder, 'review.docx');
    await exportToFile(file, {
      kind: 'pages',
      title: 'Review',
      html: '<p>Open on Friday</p>',
      blocks: [
        {
          type: 'paragraph',
          text: 'Open on FridaySaturday 6 March',
          runs: [
            { text: 'Open on ', comments: [] },
            {
              text: 'Friday',
              comments: [],
              change: { kind: 'delete', by: 'Amara', at }
            },
            {
              text: 'Saturday',
              bold: true,
              comments: [],
              change: { kind: 'insert', by: 'Amara', at }
            },
            { text: ' 6', comments: [comment] },
            { text: ' March', comments: [comment] }
          ]
        }
      ]
    });
    const zip = await JSZip.loadAsync(await fs.readFile(file));
    const body = await zip.file('word/document.xml').async('string');
    assert.match(body, /<w:del [^>]*w:author="Amara"[^>]*>.*<w:delText[^>]*>Friday<\/w:delText>/s);
    assert.match(body, /<w:ins [^>]*w:author="Amara"[^>]*>.*Saturday/s);
    assert.doesNotMatch(body, /<w:t[^>]*>Friday/);
    assert.equal(body.match(/<w:commentRangeStart /g).length, 1 + comment.replies.length);
    const notes = await zip.file('word/comments.xml').async('string');
    assert.match(notes, /w:author="Amara"[^>]*w:initials="A"|w:initials="A"[^>]*w:author="Amara"/);
    assert.match(notes, /w:author="Amara"/);
    assert.match(notes, /Is this the right day\?/);
    assert.match(notes, /w:author="Bruno"/);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
});

test('a paragraph with one bold word keeps only that word bold in Word', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'pages-review-'));
  try {
    const file = path.join(folder, 'bold.docx');
    const runs = [
      { text: 'One ', comments: [] },
      { text: 'bold', bold: true, comments: [] }
    ];
    await exportToFile(file, {
      kind: 'pages',
      title: 'Bold',
      html: '<p>One bold</p>',
      blocks: [{ type: 'paragraph', text: 'One bold', runs }]
    });
    const body = await (await JSZip.loadAsync(await fs.readFile(file))).file('word/document.xml').async('string');
    assert.equal(body.match(/<w:b\/>/g).length, 1);
    assert.match(body, /One <\/w:t>/);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
});
