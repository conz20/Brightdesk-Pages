// Sheets of labels and envelopes: their real sizes, in millimetres.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesLabels = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Across, down, width and height of one label, then the edge at the top and left, and the gap between two labels.
  const sheet = (paper, across, down, width, height, top, left, gap = 0) => Object.freeze({ paper, across, down, width, height, top, left, gap });
  const SHEETS = Object.freeze({
    'a4-21': sheet('A4', 3, 7, 63.5, 38.1, 15.15, 7.2, 2.55),
    'a4-24': sheet('A4', 3, 8, 70, 37, 0.5, 0),
    'a4-14': sheet('A4', 2, 7, 99.1, 38.1, 15.15, 4.65, 2.5),
    'a4-8': sheet('A4', 2, 4, 99.1, 67.7, 13.1, 4.65, 2.5),
    'a4-65': sheet('A4', 5, 13, 38.1, 21.2, 10.7, 4.75, 2.5),
    'letter-30': sheet('Letter', 3, 10, 66.68, 25.4, 12.7, 4.76, 3.18),
    'letter-10': sheet('Letter', 2, 5, 101.6, 50.8, 12.7, 3.97, 4.76)
  });
  const captionOf = id => {
    const { paper, across, down, width, height } = SHEETS[id];
    return `${across * down} on a page (${paper === 'A4' ? 'A4' : 'US Letter'}, ${width} × ${height} mm)`;
  };
  const ENVELOPES = Object.freeze({
    DL: 'DL (110 × 220 mm)',
    C6: 'C6 (114 × 162 mm)',
    C5: 'C5 (162 × 229 mm)',
    Com10: 'US No. 10 (4.1 × 9.5 in)'
  });
  const isLabelAttribute = (tag, name, value) => tag === 'TABLE' && name === 'data-pages-labels' && Object.hasOwn(SHEETS, value);

  // The measures of every sheet as rules for the screen and for paper.
  const styleSheet = () =>
    Object.entries(SHEETS)
      .map(([id, { across, down, width, height, top, left, gap }]) => {
        const table = `.editor table[data-pages-labels="${id}"]`;
        return `${table}{table-layout:fixed;border-collapse:separate;border-spacing:0;width:${width * across + gap * (across - 1)}mm;height:${height * down}mm;margin:${top}mm 0 0 ${left}mm}${table} tr{height:${height}mm}${table} td{box-sizing:border-box;width:${width}mm;height:${height}mm;padding:1mm 4mm;border:0;vertical-align:middle;line-height:1.25}${table} td+td{width:${width + gap}mm;padding-left:${4 + gap}mm}`;
      })
      .join('\n');

  const safe = text =>
    String(text).replace(
      /[&<>"']/g,
      sign =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[sign]
    );
  const lines = text =>
    String(text)
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean);
  // One table for every sheet of paper, with one address in each box.
  function labelsHtml(id, texts) {
    const { across, down } = SHEETS[id];
    const perPage = across * down;
    const pages = Math.max(1, Math.ceil(texts.length / perPage));
    return Array.from({ length: pages }, (_, page) => {
      const rows = Array.from({ length: down }, (_, row) => {
        const cells = Array.from({ length: across }, (_, column) => {
          const words = lines(texts[page * perPage + row * across + column] || '').map(safe);
          return `<td>${words.join('<br>') || '<br>'}</td>`;
        });
        return `<tr>${cells.join('')}</tr>`;
      });
      return `<table data-pages-labels="${id}"><tbody>${rows.join('')}</tbody></table>`;
    }).join('<hr data-pages-page-break="true">');
  }
  // The sender in the corner, and the receiver in the middle of the right half.
  function envelopeHtml(size, to, from) {
    const down = { DL: 3, C6: 4, C5: 7, Com10: 3 }[size] ?? 3;
    const across = { DL: 324, C6: 216, C5: 360, Com10: 360 }[size] ?? 324;
    const line = (text, look = '') => `<p class="pages-doc-no-spacing"${look}>${safe(text) || '<br>'}</p>`;
    const sender = lines(from);
    const gap = Math.max(1, down + 1 - Math.max(0, sender.length - 3));
    return [
      ...sender.map(text => line(text)),
      ...Array.from({ length: gap }, () => line('')),
      ...lines(to).map(text => line(text, ` style="margin-left: ${across}px;"`))
    ].join('');
  }

  return Object.freeze({
    SHEETS,
    ENVELOPES,
    captionOf,
    isLabelAttribute,
    styleSheet,
    labelsHtml,
    envelopeHtml
  });
});
