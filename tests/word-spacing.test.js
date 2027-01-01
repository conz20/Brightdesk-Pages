'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const docx = require('docx');
const { openOfficeFile } = require('../src/file-service');
const { spacingForWord } = require('../src/word-spacing');
const { createDocxSourceParagraphBindings, buildDocxTextEditsFromProjection } = require('../src/docx-edit-map');

const words = (text, more = {}) => new docx.Paragraph({ children: [new docx.TextRun(text)], ...more });
const plain = { default: { document: { run: { font: 'Times New Roman', size: 24 } } } };

async function open(children, styles = plain, options = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-word-spacing-'));
  try {
    const file = path.join(folder, 'file.docx');
    fs.writeFileSync(file, await docx.Packer.toBuffer(new docx.Document({ styles, sections: [{ children }] })));
    return (await openOfficeFile(file, options)).html;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const styleOf = (html, text) => {
  const before = html.slice(0, html.indexOf(text));
  return /<(?:p|h\d|li) style="([^"]*)">(?:<(?!p|h\d|li)[^>]*>)*$/.exec(before)?.[1];
};

test('a plain Word paragraph has single lines and no gaps', async () => {
  assert.equal(styleOf(await open([words('One')]), 'One'), `font-family: &quot;Times New Roman&quot;; font-size: 12pt; line-height: 1.149; margin-top: 0px; margin-bottom: 0px`);
});

test('line spacing and gaps come from the paragraph', async () => {
  const html = await open([
    words('Loose', { spacing: { before: 120, after: 240, line: 360 } }),
    words('Exact', { spacing: { line: 400, lineRule: docx.LineRuleType.EXACT } }),
    words('Low', { spacing: { line: 100, lineRule: docx.LineRuleType.AT_LEAST } }),
    words('High', { spacing: { line: 600, lineRule: docx.LineRuleType.AT_LEAST } })
  ]);
  assert.match(styleOf(html, 'Loose'), /line-height: 1\.724; margin-top: 8px; margin-bottom: 16px/);
  assert.match(styleOf(html, 'Exact'), /line-height: 26\.67px/);
  assert.match(styleOf(html, 'Low'), /line-height: 1\.149;/);
  assert.match(styleOf(html, 'High'), /line-height: 40px/);
});

test('the font and size of the words decide how high a line is', async () => {
  const html = await open([new docx.Paragraph({ children: [new docx.TextRun({ text: 'Small', font: 'Calibri', size: 18 })] })]);
  assert.match(styleOf(html, 'Small'), /^font-family: &quot;Calibri&quot;; font-size: 9pt; line-height: 1\.221;/);
});

test('spacing comes from the document, then the style, then the paragraph', async () => {
  const styles = {
    default: { document: { run: { font: 'Calibri', size: 22 }, paragraph: { spacing: { after: 160, line: 259 } } } },
    paragraphStyles: [{ id: 'Tight', name: 'Tight', basedOn: 'Normal', paragraph: { spacing: { after: 0 } } }]
  };
  const html = await open([words('One'), words('Two', { style: 'Tight' }), words('Three', { style: 'Tight', spacing: { after: 75 } })], styles);
  assert.equal(styleOf(html, 'One'), 'font-family: &quot;Calibri&quot;; font-size: 11pt; line-height: 1.318; margin-top: 0px; margin-bottom: 10.67px');
  assert.match(styleOf(html, 'Two'), /line-height: 1\.318; margin-top: 0px; margin-bottom: 0px/);
  assert.match(styleOf(html, 'Three'), /margin-bottom: 5px/);
});

test('paragraphs of one style can stand together without a gap', async () => {
  const together = { spacing: { after: 240 }, contextualSpacing: true };
  const html = await open([words('One', together), words('Two', together), words('Three', { heading: docx.HeadingLevel.HEADING_1 })]);
  assert.match(styleOf(html, 'One'), /margin-bottom: 0px/);
  assert.match(styleOf(html, 'Two'), /margin-bottom: 16px/);
});

test('lists and table cells have their own spacing', async () => {
  const cell = new docx.TableCell({ children: [words('Inside', { spacing: { after: 30 } })] });
  const html = await open([words('Point', { bullet: { level: 0 }, spacing: { after: 60 } }), new docx.Table({ rows: [new docx.TableRow({ children: [cell] })] })]);
  assert.match(html, /<li style="[^"]*margin-bottom: 4px"/);
  assert.match(styleOf(html, 'Inside'), /margin-bottom: 2px/);
});

test('the marks used on the way never reach the document', async () => {
  const html = await open([words('<a id="brightdesk-word-spacing-0"></a>'), new docx.Paragraph(''), words('Two')]);
  assert.doesNotMatch(html, /<a id=/);
  assert.match(html, /&lt;a id=/);
});

test('spacing goes back to Word as it came', () => {
  assert.deepEqual(spacingForWord({ before: 8, after: 16, line: '1.724' }, 'Times New Roman'), { before: 120, after: 240, line: 360, lineRule: 'auto' });
  assert.deepEqual(spacingForWord({ after: 10.67, line: '1.318' }, 'Calibri'), { after: 160, line: 259, lineRule: 'auto' });
  assert.deepEqual(spacingForWord({ line: '26.67px' }), { line: 400, lineRule: 'exact' });
  assert.deepEqual(spacingForWord({ line: '1.5' }, 'Calibri'), { line: 360, lineRule: 'auto' });
  assert.equal(spacingForWord({ before: NaN, line: '' }), undefined);
  assert.equal(spacingForWord(), undefined);
});

test('a simple letter is still matched to its Word file, until its spacing is changed', async () => {
  let model;
  const styles = { default: { document: { ...plain.default.document, paragraph: { spacing: { after: 240 } } } } };
  const html = await open([words('One'), words('Two')], styles, {
    retainDocxPackage: async () => 'a'.repeat(64),
    retainDocxModel: async (_, source) => {
      model = source;
    }
  });
  const shown = ['One', 'Two'].map((text, sourceParagraphIndex) => ({
    tagName: 'p',
    text,
    simpleText: true,
    paragraphStyle: styleOf(html, text).replaceAll('&quot;', '"'),
    sourceParagraphIndex
  }));
  assert.equal(createDocxSourceParagraphBindings(model, shown).supported, true);
  const typed = [shown[0], { ...shown[1], text: 'Three' }];
  assert.deepEqual(buildDocxTextEditsFromProjection(model, typed).edits, [{ paragraphIndex: 1, runIndex: 0, expectedText: 'Two', text: 'Three' }]);
  for (const paragraphStyle of ['', shown[0].paragraphStyle.replace('16px', '24px')])
    assert.equal(buildDocxTextEditsFromProjection(model, [{ ...shown[0], paragraphStyle }, shown[1]]).supported, false);
});
