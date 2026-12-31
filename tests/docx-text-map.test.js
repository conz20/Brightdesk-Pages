"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const docx = require("docx");
const JSZip = require("jszip");
const { buildDocxTextEdits } = require("../src/docx-text-map");
const { applyDocxTextTransaction } = require("../src/docx-text-transaction");

// A real Word file whose document part is replaced by the given paragraphs.
async function wordFile(body) {
  const made = await docx.Packer.toBuffer(
    new docx.Document({ sections: [{ children: [new docx.Paragraph("x")] }] }),
  );
  const zip = await JSZip.loadAsync(made);
  const xml = await zip.file("word/document.xml").async("string");
  zip.file(
    "word/document.xml",
    xml.replace(
      /<w:body>[\s\S]*<\/w:body>/,
      `<w:body>${body}<w:sectPr/></w:body>`,
    ),
  );
  return zip.generateAsync({ type: "nodebuffer" });
}
const run = (text, look = "") =>
  `<w:r>${look && `<w:rPr>${look}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (...runs) => `<w:p>${runs.join("")}</w:p>`;
const cell = (...inside) => `<w:tc><w:tcPr/>${inside.join("")}</w:tc>`;
const table = (...cells) =>
  `<w:tbl><w:tblPr/><w:tblGrid/><w:tr>${cells.join("")}</w:tr></w:tbl>`;
const documentOf = async (bytes) =>
  (await JSZip.loadAsync(bytes)).file("word/document.xml").async("string");

// A paragraph on the page is written as its pieces, split at "|" where the look changes.
const blocksOf = texts => texts.map(text => text.split('|'));
async function save(file, texts, before) {
  const { supported, edits, originals, reason } = await buildDocxTextEdits(file, blocksOf(texts));
  assert.equal(supported, true, reason);
  if (before) assert.deepEqual(originals, blocksOf(before));
  return documentOf((await applyDocxTextTransaction(file, { edits })).buffer);
}
const refuses = async (body, texts) => assert.equal((await buildDocxTextEdits(await wordFile(body), blocksOf(texts))).supported, false);
const letter = p(run('Dear '), run('Sam', '<w:b/>'), run(', hello')) + table(cell(p(run('Paper'))), cell(p()), cell(p(run('12')))) + p() + p(run('End'));

test('only the changed words of the file are written, also in a table', async () => {
  const file = await wordFile(letter);
  const xml = await documentOf(file);
  const before = ['Dear |Sam|, hello', 'Paper', '', '12', 'End'];
  assert.equal(await save(file, ['Dear |Sam|, hello there', 'Paper', '', '15', 'End'], before), xml.replace(', hello', ', hello there').replace('>12<', '>15<'));
  assert.equal(await save(file, ['Dear |Alexandra|, hello', 'Paper', '', '12', 'End'], before), xml.replace('>Sam<', '>Alexandra<'));
});

test('new words next to bold words take the look they have on the page', async () => {
  const file = await wordFile(letter);
  const xml = await documentOf(file);
  const rest = ['Paper', '12', 'End'];
  const before = ['Dear |Sam|, hello', ...rest];
  assert.equal(await save(file, ['Dear |Sammy|, hello', ...rest], before), xml.replace('>Sam<', '>Sammy<'));
  assert.equal(await save(file, ['Dear |Sam|my, hello', ...rest], before), xml.replace('>, hello<', '>my, hello<'));
  assert.equal(await save(file, ['Dear |Sa|, hello', ...rest], before), xml.replace('>Sam<', '>Sa<'));
  assert.equal(await save(file, ['Dear |Sam| hello', ...rest], before), xml.replace('>, hello<', '> hello<'));
  // The same letter on both sides of the place where the look changes.
  const same = await wordFile(p(run('foo', '<w:b/>'), run('o bar')));
  const sameXml = await documentOf(same);
  assert.equal(await save(same, ['fooo|o bar'], ['foo|o bar']), sameXml.replace('>foo<', '>fooo<'));
  assert.equal(await save(same, ['foo|oo bar'], ['foo|o bar']), sameXml.replace('>o bar<', '>oo bar<'));
  assert.equal(await save(same, ['fo|o bar'], ['foo|o bar']), sameXml.replace('>foo<', '>fo<'));
});

test('a changed look is shown by the pieces that come back, or is refused', async () => {
  // Bold was moved to another word, and "End" was changed. What comes back is not what was opened.
  const { supported, originals } = await buildDocxTextEdits(await wordFile(letter), blocksOf(['Dear Sam|, |hello', 'Paper', '12', 'Ends']));
  assert.ok(!supported || originals[0].join('|') !== 'Dear |Sam|, hello');
  // Changes on both sides of a bold word cannot be told apart from one large change.
  await refuses(letter, ['Hi |Sam|, hello there', 'Paper', '12', 'End']);
});

test('words that Word split into runs of one look are changed together', async () => {
  const file = await wordFile(p(run('Hel', '<w:i/>'), '<w:proofErr w:type="spellStart"/>', run('lo wor', '<w:i/>'), '<w:bookmarkStart w:id="1" w:name="a"/><w:bookmarkEnd w:id="1"/>', run('ld', '<w:i/>')));
  const after = await save(file, ['Hey bold'], ['Hello world']);
  assert.equal([...after.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(match => match[1]).join(''), 'Hey bold');
  assert.match(after, /proofErr/);
  assert.match(after, /bookmarkStart/);
});

test('words with a comment are changed in place, and the comment keeps its marks', async () => {
  const note = '<w:r><w:commentReference w:id="0"/></w:r>';
  const file = await wordFile(p(run('Costs '), '<w:commentRangeStart w:id="0"/>', run('rose'), '<w:commentRangeEnd w:id="0"/>', note, run(' in May')));
  const xml = await documentOf(file);
  assert.equal(await save(file, ['Costs |fell| in May'], ['Costs |rose| in May']), xml.replace('>rose<', '>fell<'));
});

test('a change between looks that Pages does not show is refused', async () => {
  const hidden = p(run('One', '<w:lang w:val="fr-FR"/>'), run(' two'));
  await refuses(hidden, ['Ones two']);
  await refuses(hidden, ['Other']);
  assert.match(await save(await wordFile(hidden), ['One two three']), /> two three</);
});

test('structure, links, tabs and lines are never changed as words', async () => {
  await refuses(p(run('One')) + p(run('Two')), ['One']);
  await refuses(p(run('One')), ['One', 'Two']);
  await refuses(p(run('One')), ['One\nTwo']);
  await refuses(p(run('One')), ['One\tTwo']);
  await refuses(p('<w:r><w:t>One</w:t><w:tab/><w:t>Two</w:t></w:r>'), ['One\tTwos']);
  const link = p(`<w:hyperlink w:anchor="a">${run('Link')}</w:hyperlink>`);
  await refuses(link, ['Links']);
  // A paragraph with a link keeps it, and the other paragraphs can still change.
  assert.match(await save(await wordFile(link + p(run('One'))), ['Link', 'One more']), /<w:hyperlink[\s\S]*Link[\s\S]*One more/);
  for (const wrong of [null, ['One'], [[1]]])
    assert.equal((await buildDocxTextEdits(await wordFile(p(run('One'))), wrong)).supported, false);
});

test('page breaks have no words, and hidden parts of the file are not read as words', async () => {
  const file = await wordFile(p('<w:r><w:br w:type="page"/></w:r>', '<w:r><w:lastRenderedPageBreak/><w:t>One</w:t></w:r>') + p('<w:r><w:instrText>PAGE</w:instrText></w:r>', run('2')));
  assert.match(await save(file, ['One more', '2'], ['One', '2']), /<w:lastRenderedPageBreak\/><w:t>One more<\/w:t>/);
});

test('special letters are written safely', async () => {
  const file = await wordFile(p(run('Fish &amp; chips')));
  assert.match(await save(file, ['Fish & <big> chips 😀']), />Fish &amp; &lt;big&gt; chips 😀</);
});

test('unchanged words need no edits', async () => {
  assert.deepEqual((await buildDocxTextEdits(await wordFile(letter), blocksOf(['Dear |Sam|, hello', 'Paper', '12', 'End']))).edits, []);
});
