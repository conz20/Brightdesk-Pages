// What a document can hold besides its text: the person's own styles and the sources it cites.
// Also tab stops, numbering on several levels, and links to another place in the document.
((root, factory) => {
  const api = factory(typeof module === 'object' && module.exports ? require('./pages-parts') : root.BrightdeskPagesParts);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesExtras = api;
})(typeof window === 'undefined' ? globalThis : window, parts => {
  'use strict';

  const ID = /^[a-z0-9]{1,12}$/;
  const FONT = /^[\p{L}\p{N}][\p{L}\p{N} .&+_-]{0,79}$/u;
  const line = (value, most) =>
    typeof value === 'string'
      ? value
          .replace(/[\p{Cc}]+/gu, ' ')
          .trim()
          .slice(0, most)
      : '';
  const among = (value, choices, other) => (choices.includes(value) ? value : other);
  const limit = (value, low, high) => (Number.isFinite(value) && value >= low && value <= high ? value : undefined);
  const defined = object => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined && value !== '' && value !== false));

  /* ---------- the person's own styles ---------- */
  function readStyle(value) {
    if (value === null || typeof value !== 'object' || !ID.test(value.id) || !line(value.name, 40)) return null;
    return {
      id: value.id,
      name: line(value.name, 40),
      ...defined({
        font: FONT.test(value.font) ? value.font : undefined,
        size: limit(value.size, 1, 400),
        bold: value.bold === true,
        italic: value.italic === true,
        underline: value.underline === true,
        colour: /^#[0-9a-f]{6}$/.test(value.colour) ? value.colour : undefined,
        align: among(value.align, ['left', 'center', 'right', 'justify'], undefined),
        spacing: among(value.spacing, [1, 1.15, 1.5, 2], undefined),
        before: limit(value.before, 0, 96),
        after: limit(value.after, 0, 96)
      })
    };
  }
  // The rules for the screen and for paper. Everything in them was checked above.
  function styleSheet(styles) {
    return styles
      .map(style => {
        const name = `.pages-own-${style.id}`;
        const rules = defined({
          'font-family': style.font && `"${style.font}"`,
          'font-size': style.size && `${style.size}pt`,
          'font-weight': style.bold ? '700' : '400',
          'font-style': style.italic ? 'italic' : 'normal',
          'text-decoration': style.underline ? 'underline' : 'none',
          color: style.colour,
          'text-align': style.align,
          'line-height': style.spacing && String(style.spacing),
          'margin-top': style.before === undefined ? undefined : `${style.before}px`,
          'margin-bottom': style.after === undefined ? undefined : `${style.after}px`
        });
        const inside = Object.entries(rules).map(([rule, value]) => `${rule}:${value}`);
        return `:is(#editor,.editor) ${name.repeat(3)}{${inside.join(';')}}`;
      })
      .join('\n');
  }

  /* ---------- sources ---------- */
  const KINDS = ['book', 'article', 'web', 'report'];
  const CITING = ['apa', 'mla', 'chicago'];
  function readSource(value) {
    if (value === null || typeof value !== 'object' || !ID.test(value.id) || !line(value.title, 300)) return null;
    return {
      id: value.id,
      kind: among(value.kind, KINDS, 'book'),
      title: line(value.title, 300),
      ...defined({
        authors: line(value.authors, 300),
        year: line(value.year, 20),
        within: line(value.within, 200),
        publisher: line(value.publisher, 200),
        volume: line(value.volume, 30),
        pages: line(value.pages, 30),
        address: /^https?:\/\/\S+$/i.test(value.address || '') ? value.address.slice(0, 500) : undefined
      })
    };
  }
  // "Smith, John; Lee, Ann" or "John Smith; Ann Lee" becomes a list of people.
  function people(source) {
    return (source.authors || '')
      .split(';')
      .map(name => name.trim())
      .filter(Boolean)
      .map(name => {
        if (name.includes(',')) {
          const [last, ...first] = name.split(',').map(part => part.trim());
          return { last, first: first.join(' ') };
        }
        const words = name.split(/\s+/);
        // One word, or a name in quotes such as "World Health Organization", stays whole.
        if (words.length === 1 || /^".*"$/.test(name)) return { last: name.replaceAll('"', ''), first: '' };
        return { last: words.at(-1), first: words.slice(0, -1).join(' ') };
      });
  }
  const initials = first =>
    first
      .split(/[\s-]+/)
      .filter(Boolean)
      .map(word => `${word[0].toUpperCase()}.`)
      .join(' ');
  const shortTitle = title => (title.split(/\s+/).length > 4 ? `${title.split(/\s+/).slice(0, 4).join(' ')}…` : title);

  // The short note in the text.
  function cite(source, citing = 'apa', page = '') {
    const names = people(source).map(person => person.last);
    const and = citing === 'apa' ? '&' : 'and';
    const who = !names.length ? `“${shortTitle(source.title)}”` : names.length > 2 ? `${names[0]} et al.` : names.join(` ${and} `);
    const year = source.year || 'n.d.';
    if (citing === 'mla') return `(${[who, page].filter(Boolean).join(' ')})`;
    if (citing === 'chicago') return `(${who} ${year}${page ? `, ${page}` : ''})`;
    return `(${who}, ${year}${page ? `, p. ${page}` : ''})`;
  }
  const full = (words, end = '.') => (words ? (/[.?!…]$/.test(words) ? words : words + end) : '');

  // The whole entry for the list at the end, in pieces, so titles can lean.
  function reference(source, citing = 'apa') {
    const list = people(source);
    const alone = ['book', 'report', 'web'].includes(source.kind);
    const title = alone ? { text: source.title, italic: true } : { text: source.title };
    const within = source.within && { text: source.within, italic: true };
    const pieces = [];
    const add = (...more) => pieces.push(...more.filter(piece => piece && (typeof piece === 'string' ? piece : piece.text)));
    const year = source.year || 'n.d.';
    if (citing === 'apa') {
      const names = list.map(({ last, first }) => (first ? `${last}, ${initials(first)}` : last));
      const who = names.length > 1 ? `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}` : names[0] || '';
      if (who) add(`${who} (${year}). `, title, '. ');
      else add(title, ` (${year}). `);
      if (within) add(within, source.volume && `, ${source.volume}`, source.pages && `, ${source.pages}`, '. ');
      add(source.publisher && `${full(source.publisher)} `, source.address);
    } else {
      const names = list.map(({ last, first }, at) => (at ? [first, last].filter(Boolean).join(' ') : [last, first].filter(Boolean).join(', ')));
      const who = names.length > 3 ? `${names[0]}, et al` : names.length > 1 ? `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}` : names[0] || '';
      add(who && `${full(who)} `, citing === 'chicago' && `${year}. `);
      add(...(alone ? [title, '. '] : [`“${full(source.title)}” `]));
      if (within) add(within, source.volume && (citing === 'mla' ? `, vol. ${source.volume}` : ` ${source.volume}`));
      if (within && citing === 'mla') add(source.year && `, ${source.year}`, source.pages && `, pp. ${source.pages}`);
      else if (within) add(source.pages && `: ${source.pages}`);
      if (within) add('. ');
      if (citing === 'mla' && !within)
        add([source.publisher, source.year].filter(Boolean).join(', ') && `${full([source.publisher, source.year].filter(Boolean).join(', '))} `);
      else add(source.publisher && `${full(source.publisher)} `);
      add(source.address && full(source.address));
    }
    const joined = pieces.map(piece => (typeof piece === 'string' ? { text: piece } : piece));
    const last = joined.at(-1);
    last.text = last.text.trimEnd();
    return joined;
  }
  const sortName = source => `${people(source)[0]?.last || source.title} ${source.year || ''}`.toLocaleLowerCase();
  const inOrder = sources => [...sources].sort((one, two) => sortName(one).localeCompare(sortName(two)));

  /* ---------- everything together ---------- */
  const unique = list => list.filter((item, at) => list.findIndex(other => other.id === item.id) === at);
  function normalizeExtras(value) {
    if (value === null || typeof value !== 'object') return null;
    const styles = unique((Array.isArray(value.styles) ? value.styles : []).slice(0, 60).map(readStyle).filter(Boolean));
    const sources = unique((Array.isArray(value.sources) ? value.sources : []).slice(0, 500).map(readSource).filter(Boolean));
    const facts = parts.readFacts(value.facts ?? null);
    const guard = parts.readGuard(value.guard ?? null);
    if (!styles.length && !sources.length && !facts && !guard) return null;
    return { styles, sources, citing: among(value.citing, CITING, 'apa'), ...(facts ? { facts } : {}), ...(guard ? { guard } : {}) };
  }

  /* ---------- tab stops ---------- */
  const TAB_KINDS = { l: 'Left', c: 'Centre', r: 'Right', d: 'Decimal' };
  const LEADERS = { '': 'None', '.': 'Dots', '-': 'Dashes', _: 'Line' };
  const STOP = /^(\d{1,4})([lcrd])([.\-_]?)$/;
  const DEFAULT_TAB = 48;
  // "120l 600r." is a stop on the left at 120 and one on the right at 600 with dots in front of it.
  function readTabs(written) {
    const stops = String(written || '')
      .split(' ')
      .filter(Boolean)
      .map(word => STOP.exec(word));
    if (stops.length > 20 || stops.some(stop => !stop)) return null;
    return stops.map(([, at, kind, leader]) => ({ at: Number(at), kind, leader })).sort((one, two) => one.at - two.at);
  }
  const writeTabs = stops =>
    [...new Map(stops.map(stop => [Math.round(stop.at), stop])).values()]
      .filter(stop => stop.at > 0 && stop.at < 2000)
      .sort((one, two) => one.at - two.at)
      .slice(0, 20)
      .map(stop => `${Math.round(stop.at)}${stop.kind}${stop.leader || ''}`)
      .join(' ');
  // How wide a tab has to be. `after` and `beforePoint` are the widths of the words that follow it.
  function tabWidth(stops, from, { after = 0, beforePoint = after } = {}) {
    const stop = stops.find(item => item.at > from + 1);
    if (!stop) {
      const next = (Math.floor((from + 1) / DEFAULT_TAB) + 1) * DEFAULT_TAB;
      return { width: next - from, leader: '' };
    }
    // One dot less, so words that end at the edge of the page stay on their line.
    const taken = { l: 0, c: after / 2 + 1, r: after + 1, d: beforePoint + 1 }[stop.kind];
    return { width: Math.max(2, stop.at - from - taken), leader: stop.leader };
  }

  /* ---------- numbering on several levels ---------- */
  const roman = number => {
    let left = number;
    return [
      ['x', 10],
      ['ix', 9],
      ['v', 5],
      ['iv', 4],
      ['i', 1]
    ].reduce((out, [sign, value]) => {
      const times = Math.floor(left / value);
      left -= times * value;
      return out + sign.repeat(times);
    }, '');
  };
  const letters = number => {
    let out = '';
    for (let left = number; left > 0; left = Math.floor((left - 1) / 26)) out = String.fromCharCode(97 + ((left - 1) % 26)) + out;
    return out;
  };
  const SIGN = {
    1: String,
    a: letters,
    A: n => letters(n).toUpperCase(),
    i: roman,
    I: n => roman(n).toUpperCase()
  };
  const LEVELS = {
    decimal: null,
    outline: ['1', 'a', 'i'],
    chapters: ['I', 'A', '1', 'a', 'i']
  };
  // The number in front of a line, where `path` holds the count on every level above it and its own.
  function levelLabel(scheme, path) {
    if (scheme === 'decimal') return path.length === 1 ? `${path[0]}.` : path.join('.');
    const signs = LEVELS[scheme] || LEVELS.outline;
    return `${SIGN[signs[(path.length - 1) % signs.length]](path.at(-1))}.`;
  }

  /* ---------- what may stay in the text ---------- */
  const PLACE = /^pages-(?:heading|caption)-[a-z0-9][a-z0-9-]{0,63}$/;
  const BLOCKS = ['P', 'H1', 'H2', 'H3', 'LI', 'BLOCKQUOTE'];
  const CHECKS = {
    class(tag, value) {
      if (tag === 'P') return /^pages-own-[a-z0-9]{1,12}$/.test(value);
      return (
        {
          SPAN: ['pages-tab', 'pages-cite'],
          A: ['pages-ref'],
          DIV: ['pages-bibliography']
        }[tag]?.includes(value) || false
      );
    },
    id: (tag, value) => tag === 'P' && /^pages-caption-/.test(value) && PLACE.test(value),
    href: (tag, value) => tag === 'A' && value.startsWith('#') && PLACE.test(value.slice(1)),
    style: (tag, value) => tag === 'SPAN' && /^width:\s*\d{1,4}(?:\.\d{1,4})?px;?$/.test(value),
    'data-pages-tabs': (tag, value) => BLOCKS.includes(tag) && Boolean(value) && readTabs(value) !== null,
    'data-pages-leader': (tag, value) => tag === 'SPAN' && ['.', '-', '_'].includes(value),
    'data-pages-source': (tag, value) => tag === 'SPAN' && ID.test(value),
    'data-pages-at': (tag, value) => tag === 'SPAN' && value.length <= 20 && /^[\p{L}\p{N} ,.–-]+$/u.test(value),
    'data-pages-ref': (tag, value) => tag === 'A' && ['text', 'number', 'page'].includes(value),
    'data-pages-levels': (tag, value) => tag === 'OL' && Object.hasOwn(LEVELS, value)
  };
  const isExtraAttribute = (tag, name, value) => (Object.hasOwn(CHECKS, name) && CHECKS[name](tag, value)) || parts.isPartAttribute(tag, name, value);

  return Object.freeze({
    KINDS,
    CITING,
    TAB_KINDS,
    LEADERS,
    LEVELS,
    DEFAULT_TAB,
    readStyle,
    styleSheet,
    readSource,
    people,
    cite,
    reference,
    inOrder,
    normalizeExtras,
    readTabs,
    writeTabs,
    tabWidth,
    levelLabel,
    isExtraAttribute
  });
});
