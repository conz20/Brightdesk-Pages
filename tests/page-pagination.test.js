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

test('treats invalid and negative block heights as zero', () => {
  assert.deepEqual(
    pagination.paginateBlocks([{ height: Number.NaN }, { height: -10 }, { height: 20 }], 20),
    [[0, 1, 2]]
  );
});

test('rejects invalid page content heights', () => {
  assert.throws(() => pagination.paginateBlocks([], 0), RangeError);
  assert.throws(() => pagination.paginateBlocks([], Number.POSITIVE_INFINITY), RangeError);
});

test('keeps a heading with its following paragraph instead of leaving an orphan heading', () => {
  assert.deepEqual(
    pagination.paginateBlocks([
      { height: 100 },
      { height: 350, keepWithNext: true },
      { height: 100 },
      { height: 100 }
    ], 500),
    [[0], [1, 2], [3]]
  );
});

test('keeps a chain of linked blocks together and respects explicit breaks', () => {
  assert.deepEqual(
    pagination.paginateBlocks([
      { height: 100 },
      { height: 200, keepWithNext: true },
      { height: 100 },
      { height: 80, pageBreakBefore: true }
    ], 350),
    [[0], [1, 2], [3]]
  );
});
