// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

function paginateBlocks(blocks, availableHeight) {
  const limit = Number(availableHeight);
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new RangeError('Available page height must be a positive finite number.');
  }
  if (!Array.isArray(blocks)) return [];

  const pages = [];
  let currentPage = [];
  let usedHeight = 0;
  let usedNotes = 0;
  let gapAfter = 0;

  const finishPage = () => {
    if (!currentPage.length) return;
    pages.push(currentPage);
    currentPage = [];
    usedHeight = 0;
    usedNotes = 0;
  };

  const sizesOf = block => {
    const rawHeight = Number(block?.height);
    const height = Number.isFinite(rawHeight) ? Math.max(0, rawHeight) : 0;
    // The space after one paragraph and before the next overlap on the page, so only the larger one counts.
    const gapBefore = Math.max(0, Number(block?.gapBefore) || 0);
    // Footnotes sit at the bottom of the page that holds their numbers, so they take room from its text.
    const notes = Math.max(0, Number(block?.notesHeight) || 0);
    // A table that goes on here shows its heading again, which takes room too.
    const again = Math.max(0, Number(block?.againHeight) || 0);
    return { height, gapBefore, notes, again };
  };
  const goesOver = ({ height, gapBefore, notes }) =>
    currentPage.length > 0 && height > 0 && usedHeight + Math.max(gapAfter, gapBefore) + height + usedNotes + notes > limit;
  const place = index => {
    const { height, gapBefore, notes, again } = sizesOf(blocks[index]);
    usedHeight = Math.min(limit, usedHeight + (currentPage.length ? Math.max(gapAfter, gapBefore) : gapBefore + again) + height);
    gapAfter = Math.max(0, Number(blocks[index]?.gapAfter) || 0);
    usedNotes += notes;
    currentPage.push(index);
  };
  // Headings go to the next page together with the text under them, unless they do not fit on a page together.
  const finishFullPage = sizes => {
    const last = currentPage.findLastIndex(index => !blocks[index]?.keepWithNext);
    const headings = last < 0 ? [] : currentPage.splice(last + 1);
    finishPage();
    headings.forEach(place);
    if (headings.length && goesOver(sizes)) {
      pages.at(-1).push(...headings);
      currentPage = [];
      usedHeight = 0;
      usedNotes = 0;
    }
  };

  blocks.forEach((block, index) => {
    if (block?.pageBreakBefore) finishPage();
    const sizes = sizesOf(block);
    if (goesOver(sizes)) finishFullPage(sizes);
    place(index);

    if (block?.pageBreakAfter && index < blocks.length - 1) finishPage();
  });

  finishPage();
  return pages;
}

const api = { paginateBlocks };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagePagination = api;
})();
