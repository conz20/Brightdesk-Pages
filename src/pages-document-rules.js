// Rules shared by the Pages window and the desktop program: links, pictures, email and recipient lists.
(() => {
  'use strict';

  const MAX_PICTURE_LENGTH = 1_000_000;
  const MAX_EMAIL_LINK_LENGTH = 1900; // Windows mail programs cut or refuse longer links.
  const MAX_RECIPIENTS = 500;
  const MAX_FIELDS = 40;

  // Returns a web or email address that is safe to keep in a document, or null.
  function normalizeLinkAddress(value) {
    const typed = String(value ?? '').trim();
    if (!typed || typed.length > 2000 || /\s/.test(typed)) return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : /^[^@/]+@[^@/]+$/.test(typed) ? `mailto:${typed}` : `https://${typed}`;
    try {
      const url = new URL(withScheme);
      if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) return null;
      if (url.protocol !== 'mailto:' && (!url.hostname || url.username || url.password)) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  function isSafePictureSource(value) {
    return typeof value === 'string' && value.length <= MAX_PICTURE_LENGTH && /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  }

  // The message opens in the person's own mail program. Brightdesk never sends it.
  function buildEmailLink({ subject = '', body = '' } = {}) {
    const clean = (value, limit) =>
      String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .slice(0, limit)
        .toWellFormed();
    const start = `mailto:?subject=${encodeURIComponent(clean(subject, 200).replace(/\n/g, ' '))}&body=`;
    const text = clean(body, 20000);
    const encode = value => encodeURIComponent(value.toWellFormed().replace(/\n/g, '\r\n'));
    if (start.length + encode(text).length <= MAX_EMAIL_LINK_LENGTH) return { link: start + encode(text), shortened: false };
    let low = 0;
    let high = text.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (start.length + encode(`${text.slice(0, middle)}…`).length <= MAX_EMAIL_LINK_LENGTH) low = middle;
      else high = middle - 1;
    }
    return { link: start + encode(`${text.slice(0, low)}…`), shortened: true };
  }

  function splitCsv(text) {
    const rows = [[]];
    let cell = '';
    let quoted = false;
    for (let index = 0; index < text.length; index++) {
      const letter = text[index];
      if (quoted) {
        if (letter === '"' && text[index + 1] === '"') {
          cell += '"';
          index++;
        } else if (letter === '"') quoted = false;
        else cell += letter;
      } else if (letter === '"' && !cell) quoted = true;
      else if (letter === ',' || letter === '\n') {
        rows.at(-1).push(cell.trim());
        cell = '';
        if (letter === '\n') rows.push([]);
      } else cell += letter;
    }
    if (quoted) throw new Error('This list has an opening quote mark without a closing one.');
    rows.at(-1).push(cell.trim());
    return rows.filter(row => row.some(Boolean));
  }

  // The first row of the list names the fields.
  function readRecipients(text) {
    const [names = [], ...people] = splitCsv(
      String(text ?? '')
        .replace(/^\uFEFF/, '')
        .replace(/\r\n?/g, '\n')
    );
    const fields = names.map(name => name.replace(/[«»]/g, '').slice(0, 60));
    if (!fields.length || fields.some(name => !name)) throw new Error('The first row needs a name for every column.');
    if (new Set(fields).size !== fields.length) throw new Error('Two columns have the same name.');
    if (fields.length > MAX_FIELDS) throw new Error(`A list can have up to ${MAX_FIELDS} columns.`);
    if (!people.length) throw new Error('The list has no people in it.');
    if (people.length > MAX_RECIPIENTS) throw new Error(`A list can have up to ${MAX_RECIPIENTS} people.`);
    return {
      fields,
      people: people.map(row => Object.fromEntries(fields.map((name, index) => [name, row[index] ?? ''])))
    };
  }

  function fillMergeFields(text, person) {
    return String(text).replace(/«([^«»]+)»/g, (whole, name) => (Object.hasOwn(person, name) ? person[name] : whole));
  }

  const api = {
    MAX_EMAIL_LINK_LENGTH,
    MAX_PICTURE_LENGTH,
    normalizeLinkAddress,
    isSafePictureSource,
    buildEmailLink,
    readRecipients,
    fillMergeFields
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.BrightdeskPagesDocumentRules = api;
})();
