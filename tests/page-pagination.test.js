'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pagination = require('../src/page-pagination');

test('packs document blocks into pages without exceeding the available height', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 200 }, { height: 300 }, { height: 400 }], 500),
    [[0, 1], [2]]
  );
});

test('starts a new page when a block would overflow the current page', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 240 }, { height: 280 }, { height: 180 }], 500),
    [[0], [1, 2]]
  );
});

test('respects explicit page breaks before a block', () => {
  assert.deepEqual(
    pagination.paginateBlocks([
      { height: 100 },
      { height: 100, pageBreakBefore: true },
      { height: 100 }
    ], 500),
    [[0], [1, 2]]
  );
});

test('keeps a single block that is taller than a page on its own page', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 720 }, { height: 120 }], 500),
    [[0], [1]]
  );
});

test('does not create an empty page for a leading explicit break', () => {
  assert.deepEqual(
    pagination.paginateBlocks([
      { height: 10, pageBreakBefore: true },
      { height: 10, pageBreakBefore: true }
    ], 500),
    [[0], [1]]
  );
});

test('a page break after a block starts the next block without a trailing blank page', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 10, pageBreakAfter: true }, { height: 10 }], 500),
    [[0], [1]]
  );
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 10, pageBreakAfter: true }], 500),
    [[0]]
  );
});

test('headings go to the next page with the text under them', () => {
  const heading = { height: 40, keepWithNext: true };
  const pages = blocks => pagination.paginateBlocks(blocks, 500);
  assert.deepEqual(pages([{ height: 440 }, heading, { height: 100 }]), [[0], [1, 2]]);
  assert.deepEqual(pages([{ height: 400 }, heading, heading, { height: 100 }]), [[0], [1, 2, 3]]);
  // It stays when the text fits under it, when nothing follows, and before a page break that was asked for.
  assert.deepEqual(pages([{ height: 400 }, heading, { height: 60 }]), [[0, 1, 2]]);
  assert.deepEqual(pages([{ height: 440 }, heading]), [[0, 1]]);
  assert.deepEqual(pages([{ height: 440 }, heading, { height: 100, pageBreakBefore: true }]), [[0, 1], [2]]);
  // Moving would not help: the text needs a page of its own.
  assert.deepEqual(pages([{ height: 440 }, heading, { height: 480 }, { height: 10 }]), [[0, 1], [2, 3]]);
  assert.deepEqual(pages([heading, { height: 480 }]), [[0], [1]]);
  // Room is counted again on the new page, with spaces and notes.
  assert.deepEqual(pages([{ height: 440 }, { ...heading, gapAfter: 20 }, { height: 200, gapBefore: 10, notesHeight: 100 }, { height: 150 }]), [[0], [1, 2], [3]]);
});

test('every block is on one page, in order, whatever the sizes are', () => {
  let seed = 7;
  const next = most => (seed = (seed * 48271) % 2147483647) % most;
  for (let round = 0; round < 500; round += 1) {
    const blocks = Array.from({ length: 1 + next(30) }, () => ({ height: next(620), keepWithNext: next(3) === 0, gapAfter: next(30), notesHeight: next(5) ? 0 : next(80), pageBreakBefore: next(12) === 0 }));
    const pages = pagination.paginateBlocks(blocks, 500);
    assert.deepEqual(pages.flat(), blocks.map((_, index) => index));
    assert.ok(pages.every(page => page.length));
  }
});

test('treats invalid and negative block heights as zero', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: Number.NaN }, { height: -10 }, { height: 20 }], 20),
    [[0, 1, 2]]
  );
});

test('only the larger space between two paragraphs is counted', () => {
  const paragraph = { height: 40, gapBefore: 20, gapAfter: 20 };
  // 20 + 40 + 20 + 40 + 20 + 40 = 180, and the space after the last one may hang over the edge.
  assert.deepEqual(
    pagination.paginateBlocks([paragraph, paragraph, paragraph, paragraph], 180),
    [[0, 1, 2], [3]]
  );
  assert.deepEqual(
    pagination.paginateBlocks([{ height: 40, gapAfter: 10 }, { height: 40, gapBefore: 30 }], 109),
    [[0], [1]]
  );
});

test('rejects invalid page content heights', () => {
  assert.throws(() => pagination.paginateBlocks([], 0), RangeError);
  assert.throws(() => pagination.paginateBlocks([], Number.POSITIVE_INFINITY), RangeError);
});
