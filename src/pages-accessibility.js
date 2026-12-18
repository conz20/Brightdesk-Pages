// Finds things that make a document hard to use with a screen reader, and holds the zoom slider's scale.
(() => {
  'use strict';

  const CAMERA_NAME = /^(?:(?:img|image|dsc|dscn|photo|picture|pic|pxl|screenshot|screen shot)(?![a-z]))?(?:[\s_\-.():\d]|at|am|pm)*$/i;
  const EMPTY_LINK_WORDS = new Set(['click here', 'here', 'link', 'this link', 'read more', 'more']);
  const ZOOM = Object.freeze({ min: 50, max: 200 });

  // items: the document's headings, pictures, tables and links in reading order.
  function checkAccessibility(items) {
    const problems = [];
    let lastLevel = 0;
    items.forEach((item, index) => {
      const add = message => problems.push({ index, kind: item.kind, message });
      const words = String(item.text || '').trim();
      if (item.kind === 'picture' && (!words || CAMERA_NAME.test(words))) add('This picture needs a description.');
      if (item.kind === 'table' && !item.hasHeader) add('This table has no heading row.');
      if (item.kind === 'link' && (!words || EMPTY_LINK_WORDS.has(words.toLowerCase()))) add('This link does not say where it goes.');
      if (item.kind === 'heading') {
        if (lastLevel && item.level > lastLevel + 1) add(`This heading jumps from level ${lastLevel} to level ${item.level}.`);
        lastLevel = item.level;
      }
    });
    return problems;
  }

  const clampZoom = zoom => Math.max(ZOOM.min, Math.min(ZOOM.max, Math.round(Number(zoom) / 5) * 5 || 100));

  // 100% sits in the middle of the slider, with smaller sizes to the left and larger sizes to the right.
  function zoomToSlider(zoom) {
    const value = clampZoom(zoom);
    return value <= 100 ? ((value - ZOOM.min) / (100 - ZOOM.min)) * 50 : 50 + ((value - 100) / (ZOOM.max - 100)) * 50;
  }

  function sliderToZoom(position) {
    const place = Math.max(0, Math.min(100, Number(position)));
    return clampZoom(place <= 50 ? ZOOM.min + (place / 50) * (100 - ZOOM.min) : 100 + ((place - 50) / 50) * (ZOOM.max - 100));
  }

  const CASES = {
    sentence: text => text.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (whole, before, letter) => before + letter.toUpperCase()),
    lower: text => text.toLowerCase(),
    upper: text => text.toUpperCase(),
    title: text => text.toLowerCase().replace(/(^|[\s\-(“"])(\p{L})/gu, (whole, before, letter) => before + letter.toUpperCase())
  };
  const changeCase = (text, kind) => CASES[kind](String(text));

  const api = {
    checkAccessibility,
    clampZoom,
    zoomToSlider,
    sliderToZoom,
    changeCase
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPagesAccessibility = api;
})();
