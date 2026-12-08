'use strict';

(function attachPagesMailMerge(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskPagesMailMerge = api;
})(typeof globalThis === 'object' ? globalThis : this, function createPagesMailMerge() {
  const LIMITS = Object.freeze({
    maxSourceCharacters: 8 * 1024 * 1024,
    maxRecords: 10000,
    maxColumns: 200,
    maxCellCharacters: 32768
  });
  const SUPPORTED_DELIMITERS = new Set([',', '\t', ';', '|']);

  function normaliseFieldName(value) {
    return String(value).normalize('NFC').trim().toLowerCase();
  }

  function detectDelimiter(source) {
    const counts = new Map([...SUPPORTED_DELIMITERS].map(delimiter => [delimiter, 0]));
    let quoted = false;
    for (let index = 0; index < source.length; index++) {
      const character = source[index];
      if (character === '"') {
        if (quoted && source[index + 1] === '"') {
          index++;
        } else {
          quoted = !quoted;
        }
        continue;
      }
      if (!quoted && (character === '\n' || character === '\r')) break;
      if (!quoted && counts.has(character)) counts.set(character, counts.get(character) + 1);
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1])[0][0];
  }

  function parseRows(source, delimiter) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    let afterQuote = false;

    function append(character) {
      field += character;
      if (field.length > LIMITS.maxCellCharacters) {
        throw new RangeError('A recipient data cell is too large.');
      }
    }

    function finishField() {
      row.push(field);
      field = '';
      afterQuote = false;
      if (row.length > LIMITS.maxColumns) {
        throw new RangeError('The recipient source has too many columns.');
      }
    }

    function finishRow() {
      finishField();
      rows.push(row);
      row = [];
      if (rows.length > LIMITS.maxRecords + 1) {
        throw new RangeError('The recipient source has too many recipient records.');
      }
    }

    for (let index = 0; index < source.length; index++) {
      const character = source[index];

      if (quoted) {
        if (character === '"') {
          if (source[index + 1] === '"') {
            append('"');
            index++;
          } else {
            quoted = false;
            afterQuote = true;
          }
        } else {
          append(character);
        }
        continue;
      }

      if (afterQuote) {
        if (character === delimiter) {
          finishField();
        } else if (character === '\r' || character === '\n') {
          finishRow();
          if (character === '\r' && source[index + 1] === '\n') index++;
        } else if (character !== ' ' && character !== '\t') {
          throw new SyntaxError('Unexpected text after a closing CSV quote.');
        }
        continue;
      }

      if (character === '"') {
        if (field.length !== 0) throw new SyntaxError('Unexpected quote in an unquoted CSV field.');
        quoted = true;
      } else if (character === delimiter) {
        finishField();
      } else if (character === '\r' || character === '\n') {
        finishRow();
        if (character === '\r' && source[index + 1] === '\n') index++;
      } else {
        append(character);
      }
    }

    if (quoted) throw new SyntaxError('The recipient source has an unterminated quoted field.');
    if (field.length > 0 || row.length > 0 || afterQuote) finishRow();
    return rows.filter(cells => cells.some(value => String(value).trim() !== ''));
  }

  function parseDelimitedText(input, options = {}) {
    if (typeof input !== 'string') throw new TypeError('The recipient source must be text.');
    if (input.length > LIMITS.maxSourceCharacters) {
      throw new RangeError('The recipient source is too large to import safely.');
    }

    const source = input.replace(/^\uFEFF/, '');
    const delimiter = options.delimiter === undefined ? detectDelimiter(source) : options.delimiter;
    if (typeof delimiter !== 'string' || delimiter.length !== 1 || !SUPPORTED_DELIMITERS.has(delimiter)) {
      throw new TypeError('Choose a supported CSV or text-file delimiter.');
    }

    const rows = parseRows(source, delimiter);
    if (!rows.length) throw new SyntaxError('The recipient source does not contain a header row.');

    const headers = rows.shift().map(header => String(header).normalize('NFC').trim());
    if (!headers.length || headers.length > LIMITS.maxColumns) {
      throw new RangeError('The recipient source has too many columns.');
    }

    const seenHeaders = new Set();
    for (const header of headers) {
      if (!header) throw new SyntaxError('The recipient source contains an empty header.');
      const normalised = normaliseFieldName(header);
      if (seenHeaders.has(normalised)) {
        throw new SyntaxError(`The recipient source contains a duplicate header: ${header}.`);
      }
      seenHeaders.add(normalised);
    }

    const records = rows.map((cells, index) => {
      if (cells.length > headers.length) {
        throw new SyntaxError(`Recipient row ${index + 2} has more fields than headers.`);
      }
      if (cells.length < headers.length) {
        throw new SyntaxError(`Recipient row ${index + 2} has fewer fields than headers.`);
      }
      const record = Object.create(null);
      headers.forEach((header, column) => {
        Object.defineProperty(record, header, {
          value: cells[column],
          enumerable: true,
          configurable: false,
          writable: false
        });
      });
      return record;
    });

    if (records.length > LIMITS.maxRecords) {
      throw new RangeError('The recipient source has too many recipient records.');
    }

    return Object.freeze({
      headers: Object.freeze(headers),
      records: Object.freeze(records),
      delimiter
    });
  }

  function isValidEmailAddress(value) {
    if (typeof value !== 'string') return false;
    const email = value.trim();
    if (!email || email.length > 254 || /\s/.test(email)) return false;
    const at = email.lastIndexOf('@');
    if (at <= 0 || at !== email.indexOf('@') || at === email.length - 1) return false;
    const local = email.slice(0, at);
    const domain = email.slice(at + 1);
    if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
    if (/[<>(),;:"\[\]\\]/.test(local) || /[<>(),;:"\[\]\\]/.test(domain)) return false;
    if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
    const labels = domain.split('.');
    if (labels.some(label => !label || label.startsWith('-') || label.endsWith('-'))) return false;
    return true;
  }

  function validateRecipients(records, emailField) {
    if (!Array.isArray(records)) throw new TypeError('Recipient records must be an array.');
    if (typeof emailField !== 'string' || !emailField.trim()) {
      throw new TypeError('An email column is required.');
    }

    const requestedField = normaliseFieldName(emailField);
    const firstRecord = records.find(record => record && typeof record === 'object' && !Array.isArray(record));
    const headers = firstRecord ? Object.keys(firstRecord) : [];
    const matchingField = headers.find(header => normaliseFieldName(header) === requestedField);
    if (!matchingField) throw new RangeError('The selected email column was not found in the recipient source.');

    const seen = new Set();
    const valid = [];
    const invalid = [];

    records.forEach((record, index) => {
      const sourceRow = index + 2;
      const rawEmail = record && typeof record === 'object' ? record[matchingField] : '';
      const email = typeof rawEmail === 'string' ? rawEmail.trim() : '';
      if (!email) {
        invalid.push({ sourceRow, email, reason: 'The recipient email address is missing.', record });
        return;
      }
      if (!isValidEmailAddress(email)) {
        invalid.push({ sourceRow, email, reason: 'The recipient email address is not valid.', record });
        return;
      }
      const key = email.toLowerCase();
      const duplicate = seen.has(key);
      seen.add(key);
      valid.push({ sourceRow, email, duplicate, record });
    });

    return Object.freeze({
      total: records.length,
      valid: Object.freeze(valid),
      invalid: Object.freeze(invalid),
      duplicateCount: valid.filter(item => item.duplicate).length
    });
  }

  function mergeTemplate(template, recipient) {
    if (typeof template !== 'string') throw new TypeError('The merge template must be text.');
    if (!recipient || typeof recipient !== 'object' || Array.isArray(recipient)) {
      throw new TypeError('The recipient must be an object.');
    }

    const fields = new Map();
    for (const key of Object.keys(recipient)) {
      fields.set(normaliseFieldName(key), recipient[key]);
    }

    const unresolved = new Set();
    const text = template.replace(/\{\{\s*([^{}]+?)\s*\}\}|«([^«»]+)»/g, (token, braceField, wordField) => {
      const fieldName = String(braceField || wordField || '').normalize('NFC').trim();
      const key = normaliseFieldName(fieldName);
      if (!key || !fields.has(key) || fields.get(key) === undefined) {
        if (fieldName) unresolved.add(fieldName);
        return token;
      }
      const value = fields.get(key);
      return value === null ? '' : String(value);
    });

    return Object.freeze({ text, unresolvedFields: Object.freeze([...unresolved]) });
  }

  return Object.freeze({
    LIMITS,
    parseDelimitedText,
    validateRecipients,
    mergeTemplate,
    isValidEmailAddress
  });
});
