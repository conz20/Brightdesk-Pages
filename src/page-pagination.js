'use strict';

function paginateBlocks(blocks, availableHeight) {
  const limit = Number(availableHeight);
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new RangeError('Available page height must be a positive finite number.');
  }
  if (!Array.isArray(blocks)) return [];

  const units = [];
  for (let index = 0; index < blocks.length;) {
    const indices = [index];
    let last = index;
    while (blocks[last]?.keepWithNext === true
      && last + 1 < blocks.length
      && blocks[last]?.pageBreakAfter !== true
      && blocks[last + 1]?.pageBreakBefore !== true) {
      last++;
      indices.push(last);
    }
    units.push(indices);
    index = last + 1;
  }

  const pages = [];
  let currentPage = [];
  let usedHeight = 0;

  const finishPage = () => {
    if (!currentPage.length) return;
    pages.push(currentPage);
    currentPage = [];
    usedHeight = 0;
  };

  for (const unit of units) {
    const first = blocks[unit[0]];
    if (first?.pageBreakBefore) finishPage();

    const unitHeight = unit.reduce((total, index) => {
      const rawHeight = Number(blocks[index]?.height);
      return total + (Number.isFinite(rawHeight) ? Math.max(0, rawHeight) : 0);
    }, 0);

    if (currentPage.length && unitHeight > 0 && usedHeight + unitHeight > limit) finishPage();

    currentPage.push(...unit);
    usedHeight += unitHeight;

    if (unit.some(index => blocks[index]?.pageBreakAfter) && unit[unit.length - 1] < blocks.length - 1) {
      finishPage();
    }
  }

  finishPage();
  return pages;
}

const api = { paginateBlocks };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagePagination = api;
