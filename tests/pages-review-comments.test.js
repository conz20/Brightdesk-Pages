'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { getDocxExportWarning } = require('../src/docx-export-policy');
const {
  normaliseReviewComments,
  createTextAnchor,
  resolveTextAnchor,
  appendReviewReply,
  setReviewThreadResolved,
  refreshReviewCommentAnchors,
  ensureReviewBlockId,
  createSelectionTextAnchor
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

test('Review comments retain Word comment source ids and message authors', () => {
  const result = normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      sourceCommentId: '7',
      messages: [{
        id: 'pages-message-first',
        text: 'Imported Word review note.',
        createdAt,
        author: 'Alex'
      }]
    })]
  });
  assert.equal(result.threads[0].sourceCommentId, '7');
  assert.equal(result.threads[0].messages[0].author, 'Alex');
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({ sourceCommentId: '../outside' })]
  }), null);
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [
      sampleThread({ sourceCommentId: '7' }),
      sampleThread({
        id: 'pages-thread-second',
        anchor: { ...sampleThread().anchor, blockId: 'pages-block-second' },
        sourceCommentId: '7',
        messages: [{ id: 'pages-message-second', text: 'Second comment.', createdAt }]
      })
    ]
  }), null);
  assert.equal(normaliseReviewComments({
    schemaVersion: 1,
    threads: [sampleThread({
      messages: [{ id: 'pages-message-first', text: 'Note', createdAt, author: 'x'.repeat(201) }]
    })]
  }), null);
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


function fakeTextBlock(text, blockId = null) {
  const attrs = new Map();
  if (blockId) attrs.set('data-bd-review-block-id', blockId);
  return {
    nodeType: 1,
    tagName: 'P',
    textContent: text,
    parentElement: null,
    getAttribute(name) { return attrs.get(name) ?? null; },
    setAttribute(name, value) { attrs.set(name, value); },
    contains(node) { return node === this; }
  };
}

function fakeSelection(block, selectedText, prefixText) {
  const startNode = { nodeType: 3, parentElement: block };
  const endNode = { nodeType: 3, parentElement: block };
  const range = {
    collapsed: false,
    startContainer: startNode,
    startOffset: prefixText.length,
    endContainer: endNode,
    endOffset: prefixText.length + selectedText.length,
    toString() { return selectedText; },
    cloneRange() {
      return {
        setStart() {},
        setEnd() {},
        toString() { return prefixText; }
      };
    }
  };
  return { rangeCount: 1, isCollapsed: false, getRangeAt() { return range; } };
}

test('review block IDs are retained when valid and repaired when duplicated', () => {
  const existing = fakeTextBlock('Existing', 'pages-block-original');
  const editor = { contains: node => node === existing, querySelectorAll: () => [] };
  assert.equal(ensureReviewBlockId(existing, editor, () => 'pages-block-generated'), 'pages-block-original');

  const duplicate = fakeTextBlock('Duplicate', 'pages-block-original');
  editor.contains = node => node === existing || node === duplicate;
  editor.querySelectorAll = () => [existing, duplicate];
  assert.equal(ensureReviewBlockId(duplicate, editor, () => 'pages-block-repaired'), 'pages-block-repaired');
  assert.equal(duplicate.getAttribute('data-bd-review-block-id'), 'pages-block-repaired');
});

test('selected text creates a text-range anchor with a stable block ID', () => {
  const block = fakeTextBlock('The quarterly report is ready for review.');
  const editor = {
    contains: node => node === block,
    querySelectorAll: () => [block]
  };
  const selection = fakeSelection(block, 'report', 'The quarterly ');
  const anchor = createSelectionTextAnchor(selection, editor, () => 'pages-block-quarterly');

  assert.deepEqual(anchor, {
    kind: 'text-range',
    blockId: 'pages-block-quarterly',
    startOffset: 14,
    endOffset: 20,
    quote: 'report',
    prefix: 'The quarterly ',
    suffix: ' is ready for review.'
  });
  assert.equal(block.getAttribute('data-bd-review-block-id'), 'pages-block-quarterly');
});

test('selection anchoring refuses collapsed, cross-block and out-of-editor selections', () => {
  const first = fakeTextBlock('First paragraph');
  const second = fakeTextBlock('Second paragraph');
  const editor = { contains: node => node === first || node === second, querySelectorAll: () => [first, second] };
  const collapsed = { rangeCount: 1, isCollapsed: true, getRangeAt: () => ({ collapsed: true }) };
  assert.equal(createSelectionTextAnchor(collapsed, editor, () => 'pages-block-one'), null);

  const crossRange = {
    collapsed: false,
    startContainer: { nodeType: 3, parentElement: first },
    endContainer: { nodeType: 3, parentElement: second },
    toString: () => 'paragraph',
    cloneRange: () => ({ setStart() {}, setEnd() {}, toString: () => '' })
  };
  assert.equal(createSelectionTextAnchor({ rangeCount: 1, getRangeAt: () => crossRange }, editor, () => 'pages-block-two'), null);

  const outside = fakeTextBlock('Outside paragraph');
  const outsideRange = fakeSelection(outside, 'Outside', '');
  assert.equal(createSelectionTextAnchor(outsideRange, editor, () => 'pages-block-three'), null);
});

test('Pages Review ribbon exposes the comment composer and stores block IDs in sanitised document HTML', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src', 'main.js'), 'utf8');

  assert.match(app, /pagesReviewComments\.createSelectionTextAnchor\(\s*window\.getSelection\(\),\s*editor/);
  assert.doesNotThrow(() => new vm.Script(app, { filename: 'src/app.js' }));
  assert.match(app, /data-bd-review-block-id/);
  assert.match(app, /function importPagesDocxReviewComments\(/);
  assert.match(app, /importPagesDocxReviewComments\(data\.docxImportedComments\)/);
  assert.match(app, /docxReviewComments: reviewExport\.comments/);
  assert.match(app, /attribute\.name === 'data-bd-review-block-id'.*normalizeReviewBlockId/);
  assert.match(app, /addPagesCommentFromSelection/);
  assert.match(app, /sourceCommentId: String\(item\.sourceCommentId\)/);
  assert.match(main, /docxReviewCommentsUnavailable/);
  assert.match(main, /Review comments were left out/);
  assert.match(html, /id="pages-review-comments-panel"/);
  assert.match(html, /id="pages-review-comment-text"/);
  assert.match(html, /id="pages-review-comment-post"/);
  assert.match(html, /id="pages-review-comment-cancel"/);
});


test('DOCX export warns and strict mode blocks when a Word comment cannot be safely anchored', () => {
  const importWarning = 'Some Word comments could not be anchored safely in the Pages preview. The original comments remain in the retained Word package.';
  const normal = getDocxExportWarning({
    kind: 'pages',
    importWarnings: [importWarning],
    strictDocxExport: false
  }, '.docx');
  assert.equal(normal.blocked, false);
  assert.match(normal.detail, /comments could not be anchored safely/i);
  assert.deepEqual(normal.buttons, ['Cancel export', 'Export anyway']);

  const strict = getDocxExportWarning({
    kind: 'pages',
    importWarnings: [importWarning],
    strictDocxExport: true
  }, '.docx');
  assert.equal(strict.blocked, true);
  assert.deepEqual(strict.buttons, ['Cancel export']);
});


test('Review comment replies append to an open thread and preserve message order', () => {
  const base = { schemaVersion: 1, threads: [sampleThread()] };
  const result = appendReviewReply(base, {
    threadId: 'pages-thread-first',
    messageId: 'pages-message-reply-one',
    text: 'I have checked this paragraph.',
    createdAt: '2026-12-08T08:06:00.000Z'
  });
  assert.equal(result.threads[0].messages.length, 2);
  assert.equal(result.threads[0].messages[1].text, 'I have checked this paragraph.');
  assert.equal(result.threads[0].updatedAt, '2026-12-08T08:06:00.000Z');
});

test('Review comment replies reject resolved, unknown and over-limit threads', () => {
  const resolved = { schemaVersion: 1, threads: [sampleThread({ resolved: true })] };
  const input = {
    threadId: 'pages-thread-first',
    messageId: 'pages-message-reply-one',
    text: 'A reply',
    createdAt: '2026-12-08T08:06:00.000Z'
  };
  assert.equal(appendReviewReply(resolved, input), null);
  assert.equal(appendReviewReply({ schemaVersion: 1, threads: [] }, input), null);
  const full = { schemaVersion: 1, threads: [sampleThread({
    messages: Array.from({ length: 50 }, (_, index) => ({
      id: 'pages-message-existing-' + index,
      text: 'Existing message',
      createdAt: index === 0 ? createdAt : updatedAt
    })),
    updatedAt
  })] };
  assert.equal(appendReviewReply(full, {
    ...input,
    createdAt: '2026-12-08T08:06:00.000Z'
  }), null);
});

test('Review comment threads can be resolved and reopened without changing messages', () => {
  const base = { schemaVersion: 1, threads: [sampleThread()] };
  const resolved = setReviewThreadResolved(base, {
    threadId: 'pages-thread-first',
    resolved: true,
    updatedAt: '2026-12-08T08:06:00.000Z'
  });
  assert.equal(resolved.threads[0].resolved, true);
  assert.deepEqual(resolved.threads[0].messages, base.threads[0].messages);
  const reopened = setReviewThreadResolved(resolved, {
    threadId: 'pages-thread-first',
    resolved: false,
    updatedAt: '2026-12-08T08:07:00.000Z'
  });
  assert.equal(reopened.threads[0].resolved, false);
  assert.equal(reopened.threads[0].updatedAt, '2026-12-08T08:07:00.000Z');
});

test('Review comment anchor refresh relocates only a unique contextual match', () => {
  const originalText = 'A report is ready.';
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text: originalText,
    startOffset: 2,
    endOffset: 8
  });
  const base = { schemaVersion: 1, threads: [sampleThread({ anchor })] };
  const refreshed = refreshReviewCommentAnchors(base, [{
    blockId: 'pages-block-introduction',
    text: 'Note added. A report is ready.'
  }], '2026-12-08T08:06:00.000Z');
  assert.equal(refreshed.statuses[0].status, 'relocated');
  assert.equal(refreshed.comments.threads[0].anchor.startOffset, 14);
  assert.equal(refreshed.comments.threads[0].anchor.quote, 'report');
  assert.equal(refreshed.comments.threads[0].updatedAt, '2026-12-08T08:06:00.000Z');
});

test('Review comment anchor refresh does not guess between duplicate document block IDs', () => {
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text: 'A report is ready.',
    startOffset: 2,
    endOffset: 8
  });
  const base = { schemaVersion: 1, threads: [sampleThread({ anchor })] };
  const refreshed = refreshReviewCommentAnchors(base, [
    { blockId: 'pages-block-introduction', text: 'A report is ready.' },
    { blockId: 'pages-block-introduction', text: 'A report is ready.' }
  ], '2026-12-08T08:06:00.000Z');
  assert.equal(refreshed.statuses[0].status, 'ambiguous-block');
  assert.deepEqual(refreshed.comments.threads[0].anchor, anchor);
});

test('Review comment anchor refresh reports orphaned and missing blocks without moving the anchor', () => {
  const anchor = createTextAnchor({
    blockId: 'pages-block-introduction',
    text: 'A report is ready.',
    startOffset: 2,
    endOffset: 8
  });
  const base = { schemaVersion: 1, threads: [sampleThread({ anchor })] };
  const orphaned = refreshReviewCommentAnchors(base, [{
    blockId: 'pages-block-introduction',
    text: 'The paragraph has been replaced.'
  }], '2026-12-08T08:06:00.000Z');
  assert.equal(orphaned.statuses[0].status, 'orphaned');
  assert.deepEqual(orphaned.comments.threads[0].anchor, anchor);
  const missing = refreshReviewCommentAnchors(base, [], '2026-12-08T08:06:00.000Z');
  assert.equal(missing.statuses[0].status, 'missing-block');
});


test('Pages shows full review threads with in-document balloons and safe thread controls', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');

  assert.match(html, /id="pages-review-balloons"/);
  assert.match(app, /function renderPagesReviewBalloons\(/);
  assert.match(app, /function replyToPagesReviewThread\(/);
  assert.match(app, /function setPagesReviewThreadResolved\(/);
  assert.match(app, /function showPagesReviewComment\(/);
  assert.match(app, /for\s*\(const message of thread\.messages\)/);
  assert.match(css, /\.pages-review-balloon/);
  assert.match(css, /\.pages-review-comment-reply/);
});
