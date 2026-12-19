// Headers, footers and footnotes: what they may hold, and how they are read from Word. Used by the window and the file service.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesRunning = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const PLACES = ['left', 'center', 'right'];
  const FIELDS = ['page', 'pages', 'date', 'title'];
  const LONGEST = 200;
  const LONGEST_NOTE = 5000;
  const FIELD = /\{(page|pages|date|title)\}/g;

  const clean = value =>
    typeof value === 'string'
      ? value
          .replace(/\s+/g, ' ')
          .replace(/\p{Cc}/gu, '')
          .trim()
          .slice(0, LONGEST)
      : '';
  const row = value => Object.fromEntries(PLACES.map(place => [place, clean(value?.[place])]));
  const hasWords = value => Boolean(value && PLACES.some(place => value[place]));

  function normalizeRunning(value) {
    if (value === null || typeof value !== 'object') return null;
    const running = {
      header: row(value.header),
      footer: row(value.footer),
      firstDifferent: value.firstDifferent === true
    };
    return hasWords(running.header) || hasWords(running.footer) ? running : null;
  }
  // Earlier versions only had a switch for a number at the bottom of every page.
  const runningOf = doc => normalizeRunning(doc?.running) || (doc?.pageNumbers === true ? normalizeRunning({ footer: { center: '{page}' } }) : null);

  const fill = (text, facts) => text.replace(FIELD, (_, name) => String(facts[name] ?? ''));
  // What one page shows at its top or bottom. Nothing when the page has none.
  function partOf(running, part, facts) {
    if (!running || !hasWords(running[part]) || (running.firstDifferent && facts.page === 1)) return null;
    return Object.fromEntries(PLACES.map(place => [place, fill(running[part][place], facts)]));
  }
  // Cuts "Page {page}" into words and fields, for files that have real page number fields.
  const pieces = text =>
    text
      .split(/(\{(?:page|pages|date|title)\})/)
      .filter(Boolean)
      .map(piece => (FIELDS.includes(piece.slice(1, -1)) && piece.startsWith('{') ? { field: piece.slice(1, -1) } : { text: piece }));

  /* ---------- footnotes ---------- */
  const isNote = value => typeof value === 'string' && value.length <= LONGEST_NOTE;
  function isNoteAttribute(tagName, name, value) {
    if (tagName === 'SUP') return (name === 'class' && ['pages-footnote', 'pages-doc-note'].includes(value)) || (name === 'data-note' && isNote(value));
    return tagName === 'OL' && name === 'class' && value === 'pages-doc-notes';
  }
  const escape = text => text.replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

  function notesFromWord(html) {
    const notes = new Map();
    const rest = html.replace(/<li id="footnote-([\w-]+)">([\s\S]*?)<\/li>/g, (_, id, inside) => {
      const text = inside
        .replace(/<a href="#footnote-ref-[\w-]+">[^<]*<\/a>/g, '')
        .replace(/<\/p>\s*<p>/g, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      notes.set(id, escape(text).slice(0, LONGEST_NOTE));
      return '';
    });
    if (!notes.size) return html;
    let number = 0;
    return rest.replace(/<ol>\s*<\/ol>/g, '').replace(/<sup><a href="#footnote-([\w-]+)"[^>]*>[^<]*<\/a><\/sup>/g, (mark, id) => {
      if (!notes.has(id)) return mark;
      number += 1;
      return `<sup class="pages-footnote" data-note="${notes.get(id)}">${number}</sup>`;
    });
  }

  function notesForWeb(html) {
    const notes = [];
    const body = html.replace(/<sup class="pages-footnote" data-note="([^"]*)">[^<]*<\/sup>/g, (_, note) => {
      notes.push(note.replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
      return `<sup id="note-ref-${notes.length}"><a href="#note-${notes.length}">${notes.length}</a></sup>`;
    });
    if (!notes.length) return html;
    return `${body}<hr><ol>${notes.map((note, at) => `<li id="note-${at + 1}">${note} <a href="#note-ref-${at + 1}">Back</a></li>`).join('')}</ol>`;
  }

  /* ---------- reading a Word header or footer ---------- */
  const unescape = text => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
  const WORD_FIELDS = {
    PAGE: '{page}',
    NUMPAGES: '{pages}',
    SECTIONPAGES: '{pages}',
    DATE: '{date}',
    TIME: '{date}',
    TITLE: '{title}',
    FILENAME: '{title}'
  };

  function rowFromWord(xml) {
    const found = { left: [], center: [], right: [] };
    for (const [paragraph] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
      let place = { center: 1, right: 2, end: 2 }[/<w:jc w:val="(\w+)"/.exec(paragraph)?.[1]] || 0;
      const words = ['', '', ''];
      let code = null;
      let hidden = false;
      const field = text => {
        words[place] += WORD_FIELDS[text.trim().split(/\s+/)[0]?.toUpperCase()] || '';
        return Boolean(WORD_FIELDS[text.trim().split(/\s+/)[0]?.toUpperCase()]);
      };
      const parts =
        /<w:fldSimple[^>]*w:instr="([^"]*)"[\s\S]*?<\/w:fldSimple>|<w:fldChar[^>]*w:fldCharType="(\w+)"[^>]*\/?>|<w:instrText[^>]*>([^<]*)<\/w:instrText>|<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g;
      for (const [whole, simple, step, instruction, text] of paragraph.matchAll(parts)) {
        if (simple !== undefined) field(unescape(simple));
        else if (step === 'begin') code = '';
        else if (step === 'separate') hidden = field(code || '');
        else if (step === 'end') {
          if (!hidden && code) field(code);
          code = null;
          hidden = false;
        } else if (instruction !== undefined) code = (code || '') + unescape(instruction);
        else if (text !== undefined) {
          if (!hidden) words[place] += unescape(text);
        } else if (whole === '<w:tab/>') place = Math.min(2, place + 1);
      }
      PLACES.forEach((name, at) => words[at].trim() && found[name].push(words[at].trim()));
    }
    return Object.fromEntries(PLACES.map(name => [name, found[name].join(' ')]));
  }

  // Takes the parts of a Word file as text: read(name) gives the part or null.
  async function runningFromWord(read) {
    const main = await read('word/document.xml');
    const links = await read('word/_rels/document.xml.rels');
    const section = [...(main || '').matchAll(/<w:sectPr[\s\S]*?<\/w:sectPr>/g)].at(-1)?.[0];
    if (!section || !links) return null;
    const running = {
      firstDifferent: /<w:titlePg(?:\/>| w:val="(?:1|true|on)")/.test(section)
    };
    for (const part of ['header', 'footer']) {
      const mark = [...section.matchAll(new RegExp(`<w:${part}Reference [^>]*>`, 'g'))].map(([tag]) => tag).find(tag => tag.includes('w:type="default"'));
      const id = /r:id="([^"]+)"/.exec(mark || '')?.[1];
      const link = id && [...links.matchAll(/<Relationship [^>]*>/g)].map(([tag]) => tag).find(tag => tag.includes(`Id="${id}"`));
      const target = /Target="\/?(?:word\/)?([\w.-]+\.xml)"/.exec(link || '')?.[1];
      const xml = target && (await read(`word/${target}`));
      if (xml) running[part] = rowFromWord(xml);
    }
    return normalizeRunning(running);
  }

  return Object.freeze({
    PLACES,
    LONGEST_NOTE,
    normalizeRunning,
    runningOf,
    fill,
    partOf,
    pieces,
    isNoteAttribute,
    notesFromWord,
    notesForWeb,
    runningFromWord
  });
});
