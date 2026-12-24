// Grammar and synonyms, worked out on this computer. No words ever leave it.
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { promisify } = require('node:util');
const gunzip = promisify(require('node:zlib').gunzip);
const { checkOwnRules } = require('./grammar-rules');

const MAX_LETTERS = 400_000;
const KINDS = { n: 'Noun', v: 'Verb', a: 'Adjective', r: 'Adverb' };

/* ---------- synonyms ---------- */
let wordsAt = null;
async function readThesaurus(file = path.join(__dirname, 'thesaurus', 'en.txt.gz')) {
  const lines = (await gunzip(await fs.readFile(file))).toString('utf8').split('\n');
  const places = new Map();
  lines.forEach((line, at) => {
    for (const word of line.split('|')[1].split(',')) {
      if (places.has(word)) places.get(word).push(at);
      else places.set(word, [at]);
    }
  });
  return { lines, places };
}
// The plain form of a word, so "gardens", "running" and "happier" are found too.
function plainForms(word) {
  const forms = [word];
  const endings = [
    [/ies$/, 'y'],
    [/ied$/, 'y'],
    [/ier$/, 'y'],
    [/iest$/, 'y'],
    [/(?:es|ed|er|est|ing)$/, ''],
    [/(?:ed|er|est|ing)$/, 'e'],
    [/s$/, ''],
    [/(.)\1(?:ed|er|est|ing)$/, '$1']
  ];
  for (const [ending, instead] of endings) if (ending.test(word) && word.length > 4) forms.push(word.replace(ending, instead));
  return forms;
}
async function findSynonyms(typed) {
  const word = String(typed ?? '')
    .trim()
    .toLowerCase()
    .replaceAll('’', "'")
    .slice(0, 80);
  if (!word) return { word, groups: [] };
  wordsAt ||= readThesaurus().catch(error => {
    wordsAt = null;
    throw error;
  });
  const { lines, places } = await wordsAt;
  const found = plainForms(word).find(form => places.has(form));
  if (!found) return { word, groups: [] };
  const groups = places
    .get(found)
    .map(at => {
      const [kind, own, close = '', against = ''] = lines[at].split('|');
      const others = [...own.split(','), ...close.split(',')].filter(other => other && other !== found);
      return {
        kind: KINDS[kind],
        words: others,
        opposites: against.split(',').filter(Boolean)
      };
    })
    .filter(group => group.words.length || group.opposites.length)
    .slice(0, 20);
  return { word: found, groups };
}

/* ---------- grammar ---------- */
// Spelling is looked after by the dictionaries, so it is left out here.
const LEFT_OUT = new Set(['Spelling']);
const DIALECTS = {
  'en-US': 'American',
  'en-AU': 'Australian',
  'en-CA': 'Canadian',
  'en-IN': 'Indian'
};
const linters = new Map();
// harper.js reads its own WebAssembly file from its web address, where a space is written "%20". The folder of an
// installed Pages always has one ("Brightdesk Pages"), so that file was never found and grammar did not work. Pages
// reads the file from the real folder itself and hands harper.js its bytes, which never leave this computer.
let harperBinary = null;
function harperBinaryFor(harper, { binary }) {
  harperBinary ||= fs
    .readFile(fileURLToPath(binary.url))
    .then(bytes => harper.createBinaryModuleFromUrl(`data:application/wasm;base64,${bytes.toString('base64')}`, 'full'))
    .catch(error => {
      harperBinary = null;
      throw error;
    });
  return harperBinary;
}
function linterFor(locale) {
  const dialect = DIALECTS[locale] || 'British';
  if (!linters.has(dialect)) {
    const ready = (async () => {
      const [harper, bundled] = await Promise.all([import('harper.js'), import('harper.js/binary')]);
      const linter = new harper.LocalLinter({
        binary: await harperBinaryFor(harper, bundled),
        dialect: harper.Dialect[dialect]
      });
      await linter.setup();
      return linter;
    })();
    ready.catch(() => linters.delete(dialect));
    linters.set(dialect, ready);
  }
  return linters.get(dialect);
}

async function checkGrammar(paragraphs, locale = 'en-AU') {
  if (!Array.isArray(paragraphs) || !paragraphs.every(text => typeof text === 'string')) throw new Error('The text to check could not be read.');
  if (!String(locale).startsWith('en')) throw new Error('Grammar can be checked in English only.');
  if (paragraphs.reduce((sum, text) => sum + text.length, 0) > MAX_LETTERS)
    throw new Error('This document is too long to check in one go. Select a part of it first.');
  const linter = await linterFor(locale);
  const problems = [];
  for (const [block, text] of paragraphs.entries()) {
    if (!text.trim()) continue;
    const found = checkOwnRules(text);
    for (const lint of await linter.lint(text, { language: 'plaintext' })) {
      const kind = lint.lint_kind();
      if (LEFT_OUT.has(kind)) continue;
      const { start, end } = lint.span();
      // My own rules come first where both have something to say.
      if (found.some(other => start < other.end && end > other.start)) continue;
      found.push({
        start,
        end,
        kind,
        message: lint
          .message()
          .replaceAll('`', '”')
          .replace(/”([^”]*)”/g, '“$1”'),
        fixes: lint
          .suggestions()
          .slice(0, 4)
          .map(suggestion =>
            suggestion.kind() === 1
              ? ''
              : suggestion.kind() === 2
                ? text.slice(start, end) + suggestion.get_replacement_text()
                : suggestion.get_replacement_text()
          )
      });
    }
    found
      .sort((one, two) => one.start - two.start)
      .forEach(problem =>
        problems.push({
          block,
          text: text.slice(problem.start, problem.end),
          ...problem
        })
      );
  }
  return problems;
}

module.exports = { findSynonyms, checkGrammar, plainForms };
