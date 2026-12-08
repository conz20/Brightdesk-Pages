'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const {
  readDocxReviewComments,
  applyDocxReviewComments
} = require('../src/docx-comments');
const { inspectDocxOpcPackage } = require('../src/docx-opc-inventory');
const { readWordprocessingDocument } = require('../src/docx-wordprocessing-model');

const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const commentsContentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml';

async function makeDocx({ documentXml, commentsXml = null } = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      (commentsXml ? '<Override PartName="/word/comments.xml" ContentType="' + commentsContentType + '"/>' : '') +
    '</Types>');
  zip.file('_rels/.rels',
    '<Relationships xmlns="' + packageRelationships + '"><Relationship Id="rIdOffice" Type="' + officeRelationships + '/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', documentXml ||
    '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p><w:sectPr/></w:body></w:document>');
  zip.file('word/_rels/document.xml.rels',
    '<Relationships xmlns="' + packageRelationships + '">' +
      (commentsXml ? '<Relationship Id="rIdComments" Type="' + officeRelationships + '/comments" Target="comments.xml"/>' : '') +
    '</Relationships>');
  if (commentsXml) zip.file('word/comments.xml', commentsXml);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

async function inspect(zip) {
  const inventory = await inspectDocxOpcPackage(zip);
  const model = await readWordprocessingDocument(zip, inventory);
  return { inventory, model };
}

function commentXml(text = 'Review note') {
  return '<w:comments xmlns:w="' + wordNamespace + '"><w:comment w:id="7" w:author="Alex" w:initials="AL" w:date="2026-12-08T02:30:00Z"><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p></w:comment></w:comments>';
}

test('imports a Word comment and its single-paragraph text-range anchor', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p><w:r><w:t>H</w:t></w:r><w:commentRangeStart w:id="7"/><w:r><w:t>ello</w:t></w:r><w:commentRangeEnd w:id="7"/><w:r><w:commentReference w:id="7"/></w:r></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml, commentsXml: commentXml() });
  const { inventory, model } = await inspect(zip);

  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.comments.length, 1);
  assert.deepEqual(result.unsupported, []);
  assert.deepEqual(result.comments[0], {
    sourceCommentId: '7',
    author: 'Alex',
    initials: 'AL',
    text: 'Review note',
    createdAt: '2026-12-08T02:30:00.000Z',
    paragraphIndex: 0,
    startOffset: 1,
    endOffset: 5,
    quote: 'ello',
    prefix: 'H',
    suffix: ''
  });
});

test('imports ordinary Word comments with paragraph styles and annotation references', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="11"/><w:r><w:t>Review this</w:t></w:r>' +
    '<w:commentRangeEnd w:id="11"/></w:p><w:sectPr/></w:body></w:document>';
  const commentsXml = '<w:comments xmlns:w="' + wordNamespace + '">' +
    '<w:comment w:id="11" w:author="Alex"><w:p><w:pPr><w:pStyle w:val="CommentText"/></w:pPr>' +
    '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>' +
    '<w:r><w:rPr><w:rStyle w:val="CommentText"/></w:rPr><w:t>Please review.</w:t></w:r>' +
    '</w:p></w:comment></w:comments>';
  const zip = await makeDocx({ documentXml, commentsXml });
  const { inventory, model } = await inspect(zip);
  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.complete, true);
  assert.equal(result.comments.length, 1);
  assert.equal(result.comments[0].text, 'Please review.');
  assert.equal(result.comments[0].author, 'Alex');
});

test('does not flatten unsupported Word comment markup into plain text', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="7"/><w:r><w:t>Hello</w:t></w:r>' +
    '<w:commentRangeEnd w:id="7"/></w:p><w:sectPr/></w:body></w:document>';
  const commentsXml = '<w:comments xmlns:w="' + wordNamespace + '">' +
    '<w:comment w:id="7"><w:p><w:hyperlink><w:r><w:t>Review note</w:t></w:r></w:hyperlink></w:p></w:comment>' +
    '</w:comments>';
  const zip = await makeDocx({ documentXml, commentsXml });
  const { inventory, model } = await inspect(zip);
  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.comments.length, 0);
  assert.deepEqual(result.unsupported, [{ id: '7', reason: 'unsupported-comment-content' }]);
  assert.equal(result.complete, false);
});

test('does not guess anchors when a Word comment spans paragraphs', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p><w:commentRangeStart w:id="7"/><w:r><w:t>First</w:t></w:r></w:p><w:p><w:r><w:t>Second</w:t></w:r><w:commentRangeEnd w:id="7"/></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml, commentsXml: commentXml() });
  const { inventory, model } = await inspect(zip);

  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.comments.length, 0);
  assert.deepEqual(result.unsupported, [{ id: '7', reason: 'multi-paragraph-range' }]);
  assert.equal(result.complete, false);
});

test('reports comments without a valid start/end range instead of inventing an anchor', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p><w:r><w:t>Hello</w:t></w:r><w:r><w:commentReference w:id="7"/></w:r></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml, commentsXml: commentXml() });
  const { inventory, model } = await inspect(zip);

  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.comments.length, 0);
  assert.deepEqual(result.unsupported, [{ id: '7', reason: 'missing-range' }]);
  assert.equal(result.complete, false);
});

test('reports orphaned comment range markers when the comments package part is missing', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="9"/><w:r><w:t>Unanchored note</w:t></w:r>' +
    '<w:commentRangeEnd w:id="9"/></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml });
  const { inventory, model } = await inspect(zip);
  const result = await readDocxReviewComments(zip, inventory, model);
  assert.equal(result.complete, false);
  assert.deepEqual(result.unsupported, [{ id: '9', reason: 'missing-comments-part' }]);
});

test('reports an orphaned comments.xml part without a document relationship', async () => {
  const zip = await makeDocx();
  const contentTypes = await zip.file('[Content_Types].xml').async('string');
  zip.file('[Content_Types].xml', contentTypes.replace(
    '</Types>',
    '<Override PartName="/word/comments.xml" ContentType="' + commentsContentType + '"/></Types>'
  ));
  zip.file('word/comments.xml', commentXml('Orphaned Word comment'));
  const rebuilt = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
  const { inventory, model } = await inspect(rebuilt);
  const result = await readDocxReviewComments(rebuilt, inventory, model);

  assert.equal(result.complete, false);
  assert.deepEqual(result.unsupported, [{
    id: 'package-part',
    reason: 'comments-part-without-document-relationship'
  }]);
});

test('exports a new Word comment with valid package relationship, content type and range markers', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p><w:r><w:t>Hello world</w:t></w:r></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml });
  const input = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await applyDocxReviewComments(input, {
    comments: [{
      paragraphIndex: 0,
      startOffset: 1,
      endOffset: 5,
      quote: 'ello',
      author: 'Alex',
      text: 'Please review this wording.',
      createdAt: '2026-12-08T03:00:00.000Z'
    }]
  });

  const output = await JSZip.loadAsync(result.buffer);
  const updatedDocument = await output.file('word/document.xml').async('string');
  const updatedComments = await output.file('word/comments.xml').async('string');
  const contentTypes = await output.file('[Content_Types].xml').async('string');
  const relationships = await output.file('word/_rels/document.xml.rels').async('string');

  assert.equal(result.addedCount, 1);
  assert.equal(XMLValidator.validate(updatedDocument), true);
  assert.match(updatedDocument, /<w:commentRangeStart w:id="0"\s*\/>/);
  assert.match(updatedDocument, /<w:commentRangeEnd w:id="0"\s*\/>/);
  assert.match(updatedDocument, /<w:commentReference w:id="0"\s*\/>/);
  assert.match(updatedComments, /Please review this wording\./);
  assert.match(updatedComments, /w:author="Alex"/);
  assert.ok(contentTypes.includes(commentsContentType));
  assert.match(relationships, new RegExp(officeRelationships + '/comments'));
});

test('rejects an export anchor when its quote no longer matches the paragraph text', async () => {
  const zip = await makeDocx();
  const input = await zip.generateAsync({ type: 'nodebuffer' });

  await assert.rejects(() => applyDocxReviewComments(input, {
    comments: [{
      paragraphIndex: 0,
      startOffset: 0,
      endOffset: 5,
      quote: 'wrong',
      author: 'Alex',
      text: 'Review note',
      createdAt: '2026-12-08T03:00:00.000Z'
    }]
  }), /quote does not match/i);
});

test('rejects malformed comments XML and oversized comment collections', async () => {
  const zip = await makeDocx({
    commentsXml: '<w:comments xmlns:w="' + wordNamespace + '"><w:comment w:id="7"></w:comments>'
  });
  const { inventory, model } = await inspect(zip);
  await assert.rejects(() => readDocxReviewComments(zip, inventory, model), /malformed|XML/i);

  const clean = await makeDocx();
  const input = await clean.generateAsync({ type: 'nodebuffer' });
  const tooMany = Array.from({ length: 501 }, (_, index) => ({
    paragraphIndex: 0,
    startOffset: 0,
    endOffset: 1,
    quote: 'H',
    author: 'Alex',
    text: 'Comment ' + index,
    createdAt: '2026-12-08T03:00:00.000Z'
  }));
  await assert.rejects(() => applyDocxReviewComments(input, { comments: tooMany }), /more than 500/i);
});


test('export comments across differently formatted text runs without flattening their styles', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t>Hello</w:t></w:r>' +
    '<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve"> world</w:t></w:r>' +
    '</w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml });
  const input = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await applyDocxReviewComments(input, {
    comments: [{
      paragraphIndex: 0,
      startOffset: 3,
      endOffset: 8,
      quote: 'lo wo',
      author: 'Alex',
      text: 'Please review this passage.',
      createdAt: '2026-12-08T03:15:00.000Z'
    }]
  });
  const output = await JSZip.loadAsync(result.buffer);
  const updatedDocument = await output.file('word/document.xml').async('string');

  assert.match(updatedDocument, /<w:rPr><w:b\s*\/>?<\/w:rPr>/);
  assert.match(updatedDocument, /<w:rPr><w:i\s*\/>?<\/w:rPr>/);
  assert.match(updatedDocument, /<w:commentRangeStart w:id="0"\s*\/>/);
  assert.match(updatedDocument, /<w:commentRangeEnd w:id="0"\s*\/>/);
  assert.equal(XMLValidator.validate(updatedDocument), true);
});

test('updates an existing Word comment and replaces only its own range markers', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="7"/><w:r><w:t>Hello</w:t></w:r>' +
    '<w:commentRangeEnd w:id="7"/><w:r><w:commentReference w:id="7"/></w:r>' +
    '</w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml, commentsXml: commentXml('Original note') });
  const input = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await applyDocxReviewComments(input, {
    changedParagraphIndices: [0],
    comments: [{
      sourceCommentId: '7',
      paragraphIndex: 0,
      startOffset: 0,
      endOffset: 5,
      quote: 'Hello',
      author: 'Alex',
      text: 'Updated note\n\nBrightdesk: A reply',
      createdAt: '2026-12-08T03:20:00.000Z'
    }]
  });
  const output = await JSZip.loadAsync(result.buffer);
  const updatedDocument = await output.file('word/document.xml').async('string');
  const updatedComments = await output.file('word/comments.xml').async('string');

  assert.equal(result.updatedCount, 1);
  assert.equal((updatedDocument.match(/commentRangeStart/g) || []).length, 1);
  assert.equal((updatedDocument.match(/commentRangeEnd/g) || []).length, 1);
  assert.equal((updatedDocument.match(/commentReference/g) || []).length, 1);
  assert.match(updatedComments, /Updated note/);
  assert.match(updatedComments, /Brightdesk: A reply/);
  assert.equal(XMLValidator.validate(updatedDocument), true);
});


test('rejects text edits in paragraphs containing unimported Word comment ranges', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '"><w:body><w:p>' +
    '<w:commentRangeStart w:id="7"/><w:r><w:t>Hello</w:t></w:r>' +
    '<w:commentRangeEnd w:id="7"/></w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml });
  const input = await zip.generateAsync({ type: 'nodebuffer' });

  await assert.rejects(() => applyDocxReviewComments(input, {
    comments: [],
    changedParagraphIndices: [0]
  }), /cannot be safely re-anchored/i);
});

test('does not import comment ranges nested inside hyperlinks that Pages cannot round-trip', async () => {
  const documentXml = '<w:document xmlns:w="' + wordNamespace + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<w:body><w:p><w:commentRangeStart w:id="7"/><w:hyperlink r:id="rIdLink">' +
    '<w:r><w:t>Linked words</w:t></w:r></w:hyperlink><w:commentRangeEnd w:id="7"/>' +
    '</w:p><w:sectPr/></w:body></w:document>';
  const zip = await makeDocx({ documentXml, commentsXml: commentXml() });
  const { inventory, model } = await inspect(zip);
  const result = await readDocxReviewComments(zip, inventory, model);

  assert.equal(result.comments.length, 0);
  assert.deepEqual(result.unsupported, [{ id: '7', reason: 'unsupported-inline-content' }]);
});
