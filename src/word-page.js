'use strict';

// Carries the paper, margins and page breaks of a Word file into Pages. The converter only keeps the words.

const { PAGE_SIZES, PAGE_MARGINS } = require('./page-layout');

const TWIPS_PER_PIXEL = 15;
const SAME_PAPER = 8;
const LOOK_AHEAD = 200;
const MARK = 'brightdesk-word-page-break';
const PAGE_BREAK = '<hr data-pages-page-break="true">';
const MARGINS = ['narrow', 'normal', 'moderate', 'wide'];

const pixels = twips => (Number.isFinite(twips) && twips >= 0 ? twips / TWIPS_PER_PIXEL : null);

// Pages has one paper for the whole document, so the first part of the Word file decides.
function pageFromWord(model) {
  const section = model?.body?.sections?.[0];
  if (!section) return null;
  const page = {};
  const across = pixels(section.pageSize?.widthTwips);
  const down = pixels(section.pageSize?.heightTwips);
  if (across && down) {
    page.orientation = across > down ? 'landscape' : 'portrait';
    const short = Math.min(across, down);
    const long = Math.max(across, down);
    const size = Object.keys(PAGE_SIZES).find(
      name => Math.abs(PAGE_SIZES[name].width - short) <= SAME_PAPER && Math.abs(PAGE_SIZES[name].height - long) <= SAME_PAPER
    );
    if (size) page.size = size;
  }
  const sides = [pixels(section.margins?.leftTwips), pixels(section.margins?.rightTwips)];
  if (sides.every(side => side !== null)) {
    const width = (sides[0] + sides[1]) / 2;
    page.margin = MARGINS.toSorted((a, b) => Math.abs(PAGE_MARGINS[a] - width) - Math.abs(PAGE_MARGINS[b] - width))[0];
  }
  return Object.keys(page).length ? page : null;
}

const isPageBreak = item => item?.type === 'break' && item.breakType === 'page';
const lettersOf = text => String(text || '').replace(/\s+/g, '');

function wordsOf(item) {
  if (item?.type === 'text') return item.value || '';
  return (item?.children || []).map(wordsOf).join('');
}

// Whether a paragraph has a page break before and after its words, and the paragraph without them.
function takeBreaks(paragraph) {
  const found = { before: 0, after: 0 };
  let started = false;
  const take = item => {
    if (!item?.children) {
      if (item?.type === 'image' || (item?.type === 'text' && item.value.trim())) started = true;
      return item;
    }
    const kept = [];
    for (const child of item.children) {
      if (isPageBreak(child)) found[started ? 'after' : 'before']++;
      else kept.push(take(child));
    }
    return { ...item, children: kept };
  };
  const without = take(paragraph);
  return { ...found, paragraph: found.before || found.after ? without : paragraph };
}

// A heading often starts a new page because its style says so.
function startsPage(paragraph, styles) {
  const properties = paragraph.paragraphProperties || {};
  if (properties.pageBreakBefore) return true;
  const seen = new Set();
  let style = styles.get(properties.styleId);
  while (style && !seen.has(style.styleId)) {
    if (style.paragraphProperties?.pageBreakBefore) return true;
    seen.add(style.styleId);
    style = styles.get(style.basedOn);
  }
  return false;
}

// The places, by position in the converted document, where the Word file starts a new page by its settings.
function settingBreaks(children, model) {
  const before = new Set();
  const after = new Set();
  const styles = new Map((model?.styles || []).map(style => [style.styleId, style]));
  const sections = model?.body?.sections || [];
  const words = children.map(child => (child.type === 'paragraph' ? lettersOf(wordsOf(child)) : null));
  let next = 0;
  let section = 0;
  for (const block of model?.body?.blocks || []) {
    if (block.kind !== 'paragraph') continue;
    const wanted = lettersOf(block.plainText);
    let at = -1;
    for (let look = next; look < Math.min(words.length, next + LOOK_AHEAD); look++) {
      if (words[look] === null) continue;
      if (words[look] === wanted) at = look;
      if (at >= 0 || !wanted) break;
    }
    if (at >= 0) next = at + 1;
    if (at > 0 && startsPage(block, styles)) before.add(at);
    if (block.sectionAfter) {
      section++;
      // The part that follows says how it starts.
      if (!['continuous', 'nextColumn'].includes(sections[section]?.breakType)) after.add(at >= 0 ? at : next - 1);
    }
  }
  return { before, after };
}

const marker = () => ({
  type: 'paragraph',
  children: [],
  styleId: MARK,
  styleName: MARK,
  numbering: null,
  alignment: null,
  indent: { start: null, end: null, firstLine: null, hanging: null }
});

function createWordPages(model) {
  return {
    styleMap: [`p[style-name='${MARK}'] => hr.${MARK}:fresh`],
    transformDocument(document) {
      const settings = settingBreaks(document.children, model);
      const children = [];
      const add = count => {
        for (let at = 0; at < count; at++) children.push(marker());
      };
      document.children.forEach((child, at) => {
        const own = child.type === 'paragraph' ? takeBreaks(child) : { before: 0, after: 0, paragraph: child };
        add(own.before + (settings.before.has(at) ? 1 : 0));
        children.push(own.paragraph);
        add(own.after + (settings.after.has(at) ? 1 : 0));
      });
      return { ...document, children };
    },
    finish: html => html.replaceAll(new RegExp(`<hr class="${MARK}"\\s*/?>(?:</hr>)?`, 'g'), PAGE_BREAK)
  };
}

module.exports = { createWordPages, pageFromWord };
