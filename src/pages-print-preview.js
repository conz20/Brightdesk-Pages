'use strict';

function getPageNavigation(index, pageCount) {
  const total = Number.isSafeInteger(pageCount) && pageCount > 0 ? pageCount : 1;
  const requested = Number.isSafeInteger(index) ? index : 0;
  const pageIndex = Math.min(total - 1, Math.max(0, requested));
  return {
    pageIndex,
    pageNumber: pageIndex + 1,
    pageCount: total,
    previousDisabled: pageIndex === 0,
    nextDisabled: pageIndex === total - 1
  };
}

const api = Object.freeze({ getPageNavigation });

if (typeof module === 'object' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagesPrintPreview = api;
