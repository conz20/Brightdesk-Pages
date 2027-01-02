'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkWords, spellingLanguageFor } = require('../src/words-service');

const wrongIn = async (words, locale) => (await checkWords(words, locale)).map(({ word }) => word);

test('wrong words are found and get corrections, and right words are left alone', async () => {
  const found = await checkWords(['The', 'sentense', 'of', 'recieve', "don't", 'footpath', 'sentense'], 'en-AU');
  assert.deepEqual(found.map(({ word }) => word), ['sentense', 'recieve', 'sentense']);
  assert.ok(found[0].fixes.includes('sentence'));
  assert.ok(found[1].fixes.includes('receive'));
  assert.ok(found.every(({ fixes }) => fixes.length <= 5));
});

test('each English has its own spelling', async () => {
  for (const locale of ['en-AU', 'en-GB', 'en-CA', 'en-IN']) assert.deepEqual(await wrongIn(['colour', 'color'], locale), ['color'], locale);
  assert.deepEqual(await wrongIn(['colour', 'color'], 'en-US'), ['colour']);
});

test('only words in a known language are checked', async () => {
  await assert.rejects(checkWords(['bonjour'], 'fr-FR'), /no word list/);
  await assert.rejects(checkWords(['two words'], 'en-AU'), /could not be read/);
  await assert.rejects(checkWords(['a'.repeat(101)], 'en-AU'), /could not be read/);
  await assert.rejects(checkWords('word', 'en-AU'), /could not be read/);
});

test('English follows the English of the computer, also for English words in a Chinese or Japanese text', () => {
  for (const code of ['ja', 'zh-CN', 'zh-TW']) assert.deepEqual([spellingLanguageFor(code, ['en-US', code]), spellingLanguageFor(code, [code])], ['en-US', 'en-AU'], code);
  assert.equal(spellingLanguageFor('en-AU', ['en-AU']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', ['en-US']), 'en-US');
  assert.equal(spellingLanguageFor('en-AU', ['fr-FR', 'en-CA']), 'en-CA');
  assert.equal(spellingLanguageFor('en-AU', ['en-NZ']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', ['en-IE']), 'en-GB');
  assert.equal(spellingLanguageFor('en-AU', ['de-DE']), 'en-AU');
  assert.equal(spellingLanguageFor('en-AU', []), 'en-AU');
  assert.equal(spellingLanguageFor('fr', ['en-US']), null);
});
