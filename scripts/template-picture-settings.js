// What to photograph for the New page of Brightdesk Pages: the sheets of paper, one by one.
"use strict";

module.exports = {
  items: require("../src/pages-templates").items,
  // A light and a dark picture of every template; the window follows the computer's mode for each.
  themes: ["light", "dark"],
  theme: () => "setPagesTheme('system'); 1",
  height: 1700,
  sharp: 1.25,
  // The ruler and the small page number of the window do not belong to the document.
  prepare: `(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.pages-ruler-wrap, #pages-side-ruler { visibility: hidden !important; } .pages-document-page::after { display: none !important; } [data-placeholder]::before { color: transparent !important; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
    document.activeElement?.blur();
  })(); 1`,
  shots: `number => {
    const page = document.querySelectorAll('.pages-document-page')[number - 1];
    if (!page) return null;
    page.scrollIntoView({ block: 'start' });
    const { x, y, width, height } = page.getBoundingClientRect();
    return { x: x + 1, y: y + 1, width: width - 2, height: height - 2 };
  }`,
};
