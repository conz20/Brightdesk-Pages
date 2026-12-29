'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { checkOwnRules } = require('../src/grammar-rules');
const { EventEmitter } = require('node:events');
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

test('grammar is checked in a process of its own, which starts when needed and starts again if it stops', async () => {
  const { createGrammarService } = require('../src/grammar-service');
  const started = [];
  const service = createGrammarService({
    fork: script => {
      const child = new EventEmitter();
      child.script = script;
      child.asked = [];
      child.postMessage = message => child.asked.push(message);
      started.push(child);
      return child;
    }
  });
  assert.equal(started.length, 0, 'nothing runs before the first check');

  const one = service.check(['We was there.'], 'en-AU');
  const two = service.check(['Hallo'], 'de-DE');
  assert.equal(started.length, 1, 'one process does all the checks');
  assert.ok(require('node:fs').existsSync(started[0].script));
  const [first, second] = started[0].asked;
  assert.deepEqual([first.paragraphs, first.locale], [['We was there.'], 'en-AU']);
  // Answers go to the question they belong to, whatever their order.
  started[0].emit('message', { id: second.id, error: 'Grammar can be checked in English only.' });
  started[0].emit('message', { id: first.id, problems: [{ start: 3 }] });
  assert.deepEqual(await one, [{ start: 3 }]);
  await assert.rejects(two, /English only/);

  const lost = service.check(['An apple'], 'en-AU');
  started[0].emit('exit', 1);
  await assert.rejects(lost, /grammar/i);
  const next = service.check(['A pear'], 'en-AU');
  assert.equal(started.length, 2, 'the next check starts it again');
  started[1].emit('message', { id: started[1].asked[0].id, problems: [] });
  assert.deepEqual(await next, []);
});

test('grammar works from a folder with a space and an accent in its name, as an installed copy can have', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const root = path.join(__dirname, '..');
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-grammar-'));
  const folder = path.join(parent, 'Brightdesk Pages é');
  try {
    for (const name of ['words-service.js', 'grammar-rules.js']) fs.cpSync(path.join(root, 'src', name), path.join(folder, 'src', name));
    // The same files as in an installed copy.
    fs.cpSync(path.join(root, 'node_modules', 'harper.js'), path.join(folder, 'node_modules', 'harper.js'), {
      recursive: true,
      filter: file => !/inlined|slim/i.test(path.basename(file))
    });
    const script = "require('./src/words-service').checkGrammar(['We was there.']).then(found => console.log(found.length))";
    const said = execFileSync(process.execPath, ['-e', script], { cwd: folder, encoding: 'utf8' });
    assert.ok(Number(said) > 0, said);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});
