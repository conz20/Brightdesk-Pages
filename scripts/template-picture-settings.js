// What to photograph for the New page of Brightdesk Pages: the sheets of paper, one by one.
"use strict";

module.exports = {
  items: require("../src/pages-templates").items,
  height: 1700,
  sharp: 1.25,
  // Each template is photographed as it opens in light mode and in dark mode. The gallery shows the light
  // pictures in both modes; the -dark pictures show how the template looks once opened in dark mode.
  themes: ['light', 'dark'],
  // Chooses the mode the way the View or Options switch does: it is kept under brightdesk-pages-theme and
  // marks <html> with pages-dark-mode.
  theme: theme => `setPagesTheme(${JSON.stringify(theme)}); document.documentElement.classList.contains('pages-dark-mode') === (${JSON.stringify(theme)} === 'dark') && localStorage.getItem('brightdesk-pages-theme') === ${JSON.stringify(theme)}`,
  // The ruler and the small page number of the window do not belong to the document.
  prepare: `(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.pages-ruler-wrap, #pages-side-ruler { visibility: hidden !important; } .pages-document-page::after { display: none !important; } [data-placeholder]::before, .pages-document-page.is-blank > p::before { color: transparent !important; }');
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
