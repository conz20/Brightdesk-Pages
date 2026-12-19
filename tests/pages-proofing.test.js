'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { checkOwnRules } = require('../src/grammar-rules');
const { findSynonyms, checkGrammar } = require('../src/words-service');
const compare = require('../src/pages-compare');
const labels = require('../src/pages-labels');
const layout = require('../src/page-layout');
const { writeWord } = require('../src/pages-word-writer');

const fixed = text => {
  let out = text;
  for (const problem of checkOwnRules(text).reverse()) out = out.slice(0, problem.start) + problem.fixes[0] + out.slice(problem.end);
  return out;
};

test('common slips are found and put right', () => {
  const slips = {
    'We was late.': 'We were late.',
    'It rained, and she dont mind.': "It rained, and she doesn't mind.",
    'Meet us their tomorrow.': 'Meet us there tomorrow.',
    'She dont like it.': "She doesn't like it.",
    'This are my plans.': 'This is my plans.',
    'I has went home.': 'I have went home.',
    'They have went home.': 'They have gone home.',
    'You should of asked.': 'You should have asked.',
    'He went their yesterday.': 'He went there yesterday.',
    'Their going to win.': "They're going to win.",
    'Your welcome!': "You're welcome!",
    'The dog wagged it’s tail.': 'The dog wagged its tail.',
    'Its a nice day , really.': "It's a nice day, really.",
    'This is better then that.': 'This is better than that.',
    'There were less people.': 'There were fewer people.'
  };
  for (const [wrong, right] of Object.entries(slips)) assert.equal(fixed(wrong), right);
});

test('good sentences are left alone', () => {
  const good = [
    'Did she have a nice time?',
    'I saw them go, and they were happy.',
    'If he were here, we would know.',
    'Their own house is over there.',
    'John and I have eaten.',
    'Let it be. Make it do the work.',
    'One of them is mine, and the dog with you is hers.',
    'It was older then. Then we left.',
    'Put it in your right hand.',
    'The price is 4:30, not 5.'
  ];
  for (const text of good) assert.deepEqual(checkOwnRules(text), [], text);
});

test('the whole grammar check works without the internet and leaves spelling to the dictionaries', async () => {
  const problems = await checkGrammar(['An apple and and a pear 🍐 and and nuts.', '', 'We was there. Brightdesq is a name.'], 'en-AU');
  assert.deepEqual(
    problems.map(problem => [problem.block, problem.text, problem.fixes[0]]),
    [
      [0, 'and and', 'and'],
      [0, 'and and', 'and'],
      [2, 'We was', 'We were']
    ]
  );
  await assert.rejects(checkGrammar(['Hallo'], 'de-DE'), /English only/);
});

test('synonyms and opposites are found, also for other forms of a word', async () => {
  const happy = await findSynonyms('Happy');
  assert.ok(happy.groups.some(group => group.words.includes('glad')));
  assert.ok(happy.groups.some(group => group.opposites.includes('unhappy')));
  assert.equal((await findSynonyms('gardens')).word, 'garden');
  assert.ok((await findSynonyms('quickly')).groups.length > 0);
  assert.deepEqual((await findSynonyms('qwxyz')).groups, []);
});

test('two documents are compared by paragraph and by word', () => {
  const block = text => ({ kind: 'P', text });
  const before = ['Title', 'The beans are red and tall.', 'This goes away.', 'End'].map(block);
  const after = ['Title', 'A new line.', 'The beans are green and tall.', 'End'].map(block);
  assert.deepEqual(
    compare.pairBlocks(before, after).map(step => step.kind),
    ['same', 'new', 'changed', 'gone', 'same']
  );
  const words = text => compare.wordsOf(text).map(one => ({ text: one }));
  const [old, now] = [words(before[1].text), words(after[2].text)];
  const steps = compare.pairWords(old, now);
  assert.equal(
    steps
      .filter(step => step.kind !== 'gone')
      .map(step => now[step.to].text)
      .join(''),
    after[2].text
  );
  assert.equal(
    steps
      .filter(step => step.kind !== 'new')
      .map(step => old[step.from].text)
      .join(''),
    before[1].text
  );
  assert.deepEqual(
    steps.filter(step => step.kind !== 'same').map(step => (step.kind === 'gone' ? old[step.from] : now[step.to]).text),
    ['red', 'green']
  );
});

test('every sheet of labels fits on its paper', () => {
  for (const [id, { paper, across, down, width, height, top, left, gap }] of Object.entries(labels.SHEETS)) {
    const [wide, high] = { A4: [210, 297], Letter: [215.9, 279.4] }[paper];
    assert.ok(left * 2 + width * across + gap * (across - 1) <= wide + 0.5, `${id} is too wide`);
    assert.ok(top + height * down <= high, `${id} is too high`);
  }
  const html = labels.labelsHtml(
    'a4-8',
    Array.from({ length: 9 }, (_, at) => `Ann <${at}>\nMain Street`)
  );
  assert.equal(html.match(/<table/g).length, 2);
  assert.match(html, /Ann &lt;8&gt;<br>Main Street/);
  assert.ok(labels.isLabelAttribute('TABLE', 'data-pages-labels', 'a4-21'));
  assert.ok(!labels.isLabelAttribute('TABLE', 'data-pages-labels', 'x'));
});

test('envelopes are real paper sizes', () => {
  for (const size of Object.keys(labels.ENVELOPES)) assert.equal(layout.normalizePageLayout({ size }).size, size);
  assert.deepEqual(layout.getPageDimensions({ size: 'DL', orientation: 'landscape' }), { width: 831, height: 416 });
  assert.equal(layout.normalizePageLayout({ margin: 'none' }).margin, 'none');
  assert.match(labels.envelopeHtml('DL', 'Ann\nMain Street', 'Me'), /margin-left: 324px;">Ann</);
});

test('labels and envelopes keep their size in a Word file', async () => {
  const cell = () => [{ type: 'p', runs: [{ text: 'Ann' }] }];
  const rich = [
    {
      type: 'table',
      labels: 'a4-8',
      rows: Array.from({ length: 4 }, () => [cell(), cell()])
    }
  ];
  const xml = async payload => (await JSZip.loadAsync(await writeWord(payload))).file('word/document.xml').async('string');
  const sheet = await xml({
    rich,
    page: { size: 'A4', margin: 'none' },
    title: 'Labels'
  });
  assert.equal(sheet.match(/>Ann</g).length, 8);
  assert.match(sheet, /<w:trHeight w:val="3838" w:hRule="exact"\/>/);
  const envelope = await xml({
    rich: [{ type: 'p', tight: true, indent: 324, runs: [{ text: 'Ann' }] }],
    page: { size: 'DL', orientation: 'landscape' },
    title: 'Envelope'
  });
  assert.match(envelope, /<w:ind w:left="4860"\/>/);
  assert.match(envelope, /<w:pgSz w:w="12472" w:h="6236" w:orient="landscape"\/>/);
});
