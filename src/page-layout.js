// Keeps this script's names out of the scope that all page scripts share.
(() => {
  'use strict';

  const PAGE_SIZES = Object.freeze({
    A4: Object.freeze({ width: 794, height: 1123, label: 'A4' }),
    Letter: Object.freeze({ width: 816, height: 1056, label: 'US Letter' }),
    Legal: Object.freeze({ width: 816, height: 1344, label: 'US Legal' }),
    DL: Object.freeze({ width: 416, height: 831, label: 'Envelope DL' }),
    C6: Object.freeze({ width: 431, height: 612, label: 'Envelope C6' }),
    C5: Object.freeze({ width: 612, height: 866, label: 'Envelope C5' }),
    Com10: Object.freeze({ width: 396, height: 912, label: 'Envelope No. 10' })
  });
  const PAGE_MARGINS = Object.freeze({
    narrow: 48,
    normal: 96,
    moderate: 72,
    wide: 144,
    none: 0
  });
  const DEFAULT_PAGE_LAYOUT = Object.freeze({ size: 'A4', orientation: 'portrait', margin: 'normal' });

  function normalizePageLayout(value = {}) {
    const size = Object.hasOwn(PAGE_SIZES, value.size) ? value.size : DEFAULT_PAGE_LAYOUT.size;
    const orientation = value.orientation === 'landscape' ? 'landscape' : 'portrait';
    const margin = Object.hasOwn(PAGE_MARGINS, value.margin) ? value.margin : DEFAULT_PAGE_LAYOUT.margin;
    return {
      size,
      orientation,
      margin,
      ...(['page', 'all'].includes(value.lineNumbers) ? { lineNumbers: value.lineNumbers } : {}),
      ...(value.hyphens === true ? { hyphens: true } : {})
    };
  }

  function getPageDimensions(value = {}) {
    const layout = normalizePageLayout(value);
    const page = PAGE_SIZES[layout.size];
    return layout.orientation === 'landscape' ? { width: page.height, height: page.width } : { width: page.width, height: page.height };
  }

  function getRulerMarks(value = {}, unit = 'cm') {
    const dimensions = getPageDimensions(value);
    const selectedUnit = unit === 'in' ? 'in' : 'cm';
    const pixelsPerUnit = selectedUnit === 'in' ? 96 : 96 / 2.54;
    const halfUnitPixels = pixelsPerUnit / 2;
    const count = Math.floor(dimensions.width / halfUnitPixels + 1e-9);
    return Array.from({ length: count + 1 }, (_, index) => {
      const measuredValue = index / 2;
      const major = index % 2 === 0;
      return {
        value: measuredValue,
        position: Math.min(dimensions.width, index * halfUnitPixels),
        major,
        label: major ? String(Math.round(measuredValue)) : ''
      };
    });
  }

  function getPageStyle(value = {}) {
    const layout = normalizePageLayout(value);
    const dimensions = getPageDimensions(layout);
    return {
      width: `${dimensions.width}px`,
      minHeight: `${dimensions.height}px`,
      padding: `${PAGE_MARGINS[layout.margin]}px`,
      margin: '24px auto',
      background: '#ffffff',
      border: '1px solid #e7e8ee',
      boxShadow: '0 3px 18px rgba(32, 35, 56, 0.08)',
      boxSizing: 'border-box'
    };
  }

  const api = { PAGE_SIZES, PAGE_MARGINS, DEFAULT_PAGE_LAYOUT, normalizePageLayout, getPageDimensions, getRulerMarks, getPageStyle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPageLayout = api;
})();
