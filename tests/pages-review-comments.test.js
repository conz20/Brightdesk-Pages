'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  normaliseReviewComments,
  createTextAnchor,
  resolveTextAnchor
} = require('../src/pages-review-comments');

const createdAt = '2026-12-08T08:00:00.000Z';
const updatedAt = '2026-12-08T08:05:00.000Z';

function sampleThread(overrides = {}) {
  return {
    id: 'pages-thread-first',
    anchor: {
      kind: 'text-range',
      blockId: 'pages-block-introduction',
      startOffset: 6,
      endOffset: 12,
      quote: 'report',
      prefix: 'A ',
      suffix: ' is ready.'
    },
    resolved: false,
    createdAt,
    updatedAt,
    messages: [{ id: 'pages-message-first', text: 'Please check this wording.', createdAt }],
    ...overrides
  };
}

test('Review comments normalizer accepts a versioned empty collection', () => {
  assert.deepEqual(normaliseReviewComments({ schemaVersion: 1, threads: [] }), {
    schemaVersion: 1,
    threads: []
  });
});

test('Review comments normalizer preserves valid anchored threads and reply order', () => {
  const result = normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      messages: [
        { id: 'pages-message-first', text: 'Please check this wording.', createdAt },
        { id: 'pages-message-second', text: 'I have updated it.', createdAt: updatedAt }
      ]
    })]
  });
  assert.equal(result.threads.length, 1);
  assert.equal(result.threads[0].anchor.quote, 'report');
  assert.deepEqual(result.threads[0].messages.map(message => message.text), [
    'Please check this wording.',
    'I have updated it.'
  ]);
});

test('Review comments normalizer rejects duplicate identifiers and invalid reply sequences', () => {
  const duplicateMessageIds = sampleThread({
    messages: [
      { id: 'pages-message-duplicate', text: 'First', createdAt },
      { id: 'pages-message-duplicate', text: 'Second', createdAt: updatedAt }
    ]
  });
  assert.equal(normaliseReviewComments({ schemaVersion: 1, threads: [duplicateMessageIds] }), null);
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({ updatedAt: '2026-12-08T07:00:00.000Z' })]
  }), null);
});

test('Review comments normalizer bounds collections, text and anchor data', () => {
  const excessive = sampleThread({
    messages: Array.from({ length: 51 }, (_, index) => ({
      id: 'pages-message-' + index,
      text: 'Reply',
      createdAt
    }))
  });
  assert.equal(normaliseReviewComments({ schemaVersion: 1, threads: [excessive] }), null);
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      messages: [{ id: 'pages-message-long', text: 'x'.repeat(5001), createdAt }]
    })]
  }), null);
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      anchor: { ...sampleThread().anchor, blockId: '../other-document' }
    })]
  }), null);
});

test('Review comment message text is trimmed and control characters are removed', () => {
  const result = normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      messages: [{ id: 'pages-message-clean', text: '  Hello\u0000 team\nPlease review.  ', createdAt }]
    })]
  });
  assert.equal(result.threads[0].messages[0].text, 'Hello team\nPlease review.');
});

test('text anchor creation captures a bounded quote and nearby context', () => {
  const text = 'The quarterly report is ready for review.';
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text,
    startOffset: 14,
    endOffset: 20
  });
  assert.deepEqual(anchor, {
    kind: 'text-range',
    blockId: 'pages-block-introduction',
    startOffset: 14,
    endOffset: 20,
    quote: 'report',
    prefix: 'The quarterly ',
    suffix: ' is ready for review.'
  });
});

test('text anchor creation refuses empty, invalid and excessively long selections', () => {
  const text = 'A short paragraph.';
  assert.equal(createTextAnchor({ blockId: 'pages-block-one', text, startOffset: 4, endOffset: 4 }), null);
  assert.equal(createTextAnchor({ blockId: 'bad-id', text, startOffset: 0, endOffset: 1 }), null);
  assert.equal(createTextAnchor({ blockId: 'pages-block-one', text, startOffset: -1, endOffset: 2 }), null);
  assert.equal(createTextAnchor({
    blockId: 'pages-block-one',
    text: 'x'.repeat(3000),
    startOffset: 0,
    endOffset: 2500
  }), null);
});

test('text anchor resolver validates the exact original range', () => {
  const text = 'The quarterly report is ready for review.';
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text,
    startOffset: 18,
    endOffset: 24
  });
  assert.deepEqual(resolveTextAnchor(anchor, {
    blockId: 'pages-block-introduction',
    text
  }), { status: 'exact', startOffset: 18, endOffset: 24 });
});

test('text anchor resolver safely relocates a unique quote after nearby text is inserted', () => {
  const original = 'A report is ready.';
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text: original,
    startOffset: 2,
    endOffset: 8
  });
  const changed = 'A new note was added. A report is ready.';
  assert.deepEqual(resolveTextAnchor(anchor, {
    blockId: 'pages-block-introduction',
    text: changed
  }), { status: 'relocated', startOffset: 24, endOffset: 30 });
});

test('text anchor resolver does not guess when a quote is ambiguous or missing', () => {
  const original = 'A draft elsewhere';
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text: original,
    startOffset: 2,
    endOffset: 7
  });
  assert.deepEqual(resolveTextAnchor(anchor, {
    blockId: 'pages-block-introduction',
    text: 'Added. A draft elsewhere; A draft elsewhere'
  }), { status: 'ambiguous' });
  assert.deepEqual(resolveTextAnchor(anchor, {
    blockId: 'pages-block-introduction',
    text: 'The paragraph has been replaced.'
  }), { status: 'orphaned' });
});

test('text anchor resolver reports when the anchored document block is missing', () => {
  const anchor = createTextAnchor({
    blockId: 'pages-block-one',
    text: 'Original text',
    startOffset: 0,
    endOffset: 8
  });
  assert.deepEqual(resolveTextAnchor(anchor, {
    blockId: 'pages-block-two',
    text: 'Original text'
  }), { status: 'missing-block' });
});


test('Pages loads the review helper and wires comment persistence into local and recovery lifecycles', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const project = fs.readFileSync(path.join(root, 'src', 'file-service.js'), 'utf8');
  const recovery = fs.readFileSync(path.join(root, 'src', 'recovery-service.js'), 'utf8');

  assert.ok(html.indexOf('pages-review-comments.js') < html.indexOf('app.js'));
  assert.match(app, /reviewComments:\s*\{\s*schemaVersion:\s*1,\s*threads:\s*\[\]\s*\}/);
  assert.match(app, /reviewComments:\s*normalisePagesReviewComments\(doc\.reviewComments\)/);
  assert.match(app, /normalisePagesReviewComments\(record\.reviewComments\)/);
  assert.match(app, /state\.docs\.pages\.reviewComments\s*=\s*normalisePagesReviewComments/);
  assert.match(project, /normaliseReviewComments\(doc\.reviewComments\)/);
  assert.match(recovery, /normaliseReviewComments\(value\.reviewComments\)/);
});
