'use strict';

const JSZip = require('jszip');

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

const paragraph = text => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;

// A small, valid Word file with more tables inside each other than the JavaScript readers accept (12).
async function makeNestedTableDocx({ depth = 14, prolog = '' } = {}) {
  let body = paragraph('Innermost text');
  for (let level = depth; level > 0; level -= 1) {
    body = `<w:tbl><w:tr><w:tc>${body}${paragraph(`Table ${level}`)}</w:tc></w:tr></w:tbl>`;
  }
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  );
  zip.file(
    '_rels/.rels',
    `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>${prolog}<w:document xmlns:w="${WORD}"><w:body>${body}<w:p/><w:sectPr/></w:body></w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { makeNestedTableDocx };
