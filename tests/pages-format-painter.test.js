'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const painter = require('../src/pages-format-painter');

test('keeps only approved paragraph formatting in a Format Painter snapshot', () => {
  assert.deepEqual(painter.normaliseFormatSnapshot({
    tag: 'H2',
    className: 'pages-doc-title',
    customStyleId: 'custom-callout',
    blockStyle: 'font-family:Georgia;font-size:16pt;color:#123456;text-align:center;margin-top:12pt;line-height:1.5'
  }), {
    tag: 'H2',
    className: 'pages-doc-title',
    customStyleId: 'custom-callout',
    blockStyle: 'font-family:Georgia;font-size:16pt;color:#123456;text-align:center;margin-top:12pt;line-height:1.5'
  });
});

test('rejects unsafe tags, classes, style IDs and CSS declarations', () => {
  assert.deepEqual(painter.normaliseFormatSnapshot({
    tag: 'SCRIPT',
    className: 'arbitrary-class',
    customStyleId: 'custom-x; background:url(https://example.com)',
    blockStyle: 'position:fixed;background-image:url(https://example.com)'
  }), { tag: 'P', className: '', customStyleId: '', blockStyle: '' });
});

test('does not accept an arbitrary style property alongside valid declarations', () => {
  assert.equal(
    painter.normaliseFormatSnapshot({ tag: 'P', blockStyle: 'text-align:center;position:fixed' }).blockStyle,
    ''
  );
});
