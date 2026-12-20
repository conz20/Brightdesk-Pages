// Small parts of a document with a meaning of their own: index entries, named places, boxes to fill in,
// the facts about a document, and how much of it may be changed. Only rules: nothing here touches the window.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesParts = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const line = (value, most) =>
    typeof value === 'string'
      ? value
          .replace(/[\p{Cc}]+/gu, ' ')
          .trim()
          .slice(0, most)
      : '';

  /* ---------- facts about the document ---------- */
  const FACTS = {
    author: 'Author',
    subject: 'Subject',
    keywords: 'Keywords',
    category: 'Category',
    company: 'Company',
    manager: 'Manager',
    comments: 'Comments'
  };
  function readFacts(value) {
    if (value === null || typeof value !== 'object') return null;
    const facts = Object.fromEntries(
      Object.keys(FACTS)
        .map(name => [name, line(value[name], name === 'comments' ? 1000 : 250)])
        .filter(([, words]) => words)
    );
    return Object.keys(facts).length ? facts : null;
  }

  /* ---------- how much may be changed ---------- */
  const GUARDS = {
    read: 'No changes',
    comments: 'Only comments',
    forms: 'Only the boxes to fill in',
    changes: 'Only tracked changes'
  };
  const BYTES = { salt: 16, hash: 32 };
  const isBytes = (value, count) => typeof value === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length === Math.ceil(count / 3) * 4;
  function readGuard(value) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(GUARDS, value.mode)) return null;
    const isLocked = isBytes(value.salt, BYTES.salt) && isBytes(value.hash, BYTES.hash);
    return {
      mode: value.mode,
      ...(isLocked ? { salt: value.salt, hash: value.hash } : {})
    };
  }

  /* ---------- named places ---------- */
  const NAME = /^\p{L}[\p{L}\p{N}_]{0,39}$/u;
  const PLACE = 'pages-bookmark-';
  function bookmarkName(written) {
    const name = line(written, 100).replace(/\s+/g, '_');
    return NAME.test(name) ? name : '';
  }
  const isPlace = id => id.startsWith(PLACE) && NAME.test(id.slice(PLACE.length));

  /* ---------- the index ---------- */
  const readEntry = written =>
    line(written, 200)
      .split(':')
      .map(part => part.trim())
      .filter(Boolean)
      .slice(0, 2);
  // 1, 2, 3 and 5 become "1–3, 5". Two pages in a row stay apart.
  function pagesText(pages) {
    const groups = [];
    [...new Set(pages)]
      .sort((one, two) => one - two)
      .forEach(page => {
        if (groups.at(-1)?.at(-1) === page - 1) groups.at(-1).push(page);
        else groups.push([page]);
      });
    return groups.flatMap(group => (group.length > 2 ? [`${group[0]}–${group.at(-1)}`] : group)).join(', ');
  }
  const inOrder = (one, two) => one.localeCompare(two, undefined, { numeric: true, sensitivity: 'base' });
  const letterOf = words => {
    const first = words[0].normalize('NFD')[0].toLocaleUpperCase();
    return /\p{L}/u.test(first) ? first : '#';
  };
  function indexOf(marks) {
    const words = new Map();
    for (const { entry, page } of marks) {
      const [main, below] = readEntry(entry);
      if (!main) continue;
      if (!words.has(main)) words.set(main, { pages: [], below: new Map() });
      const found = words.get(main);
      if (!below) found.pages.push(page);
      else found.below.set(below, [...(found.below.get(below) || []), page]);
    }
    const letters = new Map();
    for (const text of [...words.keys()].sort(inOrder)) {
      const letter = letterOf(text);
      const { pages, below } = words.get(text);
      const entry = {
        text,
        pages: pagesText(pages),
        below: [...below.keys()].sort(inOrder).map(name => ({ text: name, pages: pagesText(below.get(name)) }))
      };
      letters.set(letter, [...(letters.get(letter) || []), entry]);
    }
    return [...letters].sort(([one], [two]) => (one === '#' ? -1 : two === '#' ? 1 : inOrder(one, two))).map(([letter, entries]) => ({ letter, entries }));
  }

  /* ---------- boxes to fill in ---------- */
  const FIELDS = {
    text: 'Text',
    tick: 'Tick box',
    list: 'List to choose from',
    date: 'Date'
  };
  const TICKS = { on: '☒', off: '☐' };
  const readChoices = written =>
    [
      ...new Set(
        String(written || '')
          .split('|')
          .map(choice => line(choice, 100))
          .filter(Boolean)
      )
    ].slice(0, 100);
  const writeChoices = choices => readChoices(choices.map(choice => String(choice).replaceAll('|', '/')).join('|')).join('|');

  /* ---------- what may stay in the text ---------- */
  const CLASSES = {
    SPAN: ['pages-index-mark', 'pages-bookmark', 'pages-field'],
    DIV: ['pages-index', 'pages-figures'],
    P: ['pages-index-letter', 'pages-index-entry', 'pages-index-below', 'pages-figure-entry']
  };
  const isPlain = (value, most) => value !== '' && value.length <= most && !/[\p{Cc}]/u.test(value);
  const CHECKS = {
    class: (tag, value) => Boolean(CLASSES[tag]?.includes(value)),
    id: (tag, value) => tag === 'SPAN' && isPlace(value),
    href: (tag, value) => tag === 'A' && value.startsWith('#') && isPlace(value.slice(1)),
    'data-pages-entry': (tag, value) => tag === 'SPAN' && isPlain(value, 200),
    'data-pages-field': (tag, value) => tag === 'SPAN' && Object.hasOwn(FIELDS, value),
    'data-pages-choices': (tag, value) => tag === 'SPAN' && isPlain(value, 10_100),
    'data-pages-hint': (tag, value) => tag === 'SPAN' && isPlain(value, 100),
    'data-pages-empty': (tag, value) => tag === 'SPAN' && value === 'true'
  };
  const isPartAttribute = (tag, name, value) => Object.hasOwn(CHECKS, name) && CHECKS[name](tag, value);

  /* ---------- the same parts in a Word file ---------- */
  const escape = words => String(words).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);
  const run = inside => `<w:r>${inside}</w:r>`;
  const fieldSign = kind => run(`<w:fldChar w:fldCharType="${kind}"/>`);
  const WORD_FIELDS = {
    text: () => '<w:text/>',
    tick: ({ text }) =>
      `<w14:checkbox><w14:checked w14:val="${text === TICKS.on ? 1 : 0}"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox>`,
    list: ({ field }) =>
      `<w:dropDownList>${readChoices((field.choices || []).join('|'))
        .map(choice => `<w:listItem w:displayText="${escape(choice)}" w:value="${escape(choice)}"/>`)
        .join('')}</w:dropDownList>`,
    date: () => '<w:date><w:dateFormat w:val="d/MM/yyyy"/><w:storeMappedDataAs w:val="dateTime"/><w:calendar w:val="gregorian"/></w:date>'
  };
  function wordField({ text, field }, id) {
    const kind = Object.hasOwn(WORD_FIELDS, field.kind) ? field.kind : 'text';
    const look =
      kind === 'tick'
        ? '<w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/></w:rPr>'
        : field.empty
          ? '<w:rPr><w:color w:val="767676"/></w:rPr>'
          : '';
    return `<w:sdt><w:sdtPr>${field.hint ? `<w:alias w:val="${escape(field.hint)}"/>` : ''}<w:id w:val="${id}"/>${field.empty ? '<w:showingPlcHdr/>' : ''}${WORD_FIELDS[kind]({ text, field })}</w:sdtPr><w:sdtContent>${run(`${look}<w:t xml:space="preserve">${escape(text)}</w:t>`)}</w:sdtContent></w:sdt>`;
  }
  // Word looks for a place by its number, so the beginning and the end need the same one.
  function wordMark(mark, numberOf) {
    if (mark.kind === 'entry')
      return [
        fieldSign('begin'),
        run(`<w:instrText xml:space="preserve"> XE "${escape(readEntry(mark.entry).join(':').replaceAll('"', "'"))}" </w:instrText>`),
        fieldSign('end')
      ];
    if (!NAME.test(mark.name || '')) return [];
    if (mark.kind === 'bookmark') return [`<w:bookmarkStart w:id="${numberOf(mark.name)}" w:name="${mark.name}"/>`];
    return mark.kind === 'bookmarkEnd' ? [`<w:bookmarkEnd w:id="${numberOf(mark.name)}"/>`] : [];
  }

  return Object.freeze({
    FACTS,
    GUARDS,
    FIELDS,
    TICKS,
    PLACE,
    readFacts,
    readGuard,
    bookmarkName,
    isPlace,
    readEntry,
    pagesText,
    indexOf,
    readChoices,
    writeChoices,
    isPartAttribute,
    wordField,
    wordMark
  });
});
