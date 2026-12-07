'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeExternalOpenPath,
  extractExternalOpenPaths,
  createOpenFileRequestQueue
} = require('../src/open-file-requests');

test('Pages external-open paths must be absolute filesystem paths with supported extensions', () => {
  assert.equal(normalizeExternalOpenPath('/Users/conz/Documents/letter.docx', 'pages', 'darwin'), '/Users/conz/Documents/letter.docx');
  assert.equal(normalizeExternalOpenPath('/home/conz/Documents/letter.TXT', 'pages', 'linux'), '/home/conz/Documents/letter.TXT');
  assert.equal(
    normalizeExternalOpenPath(String.raw\`C:\Users\Conz\Documents\letter.docx\`, 'pages', 'win32'),
    String.raw\`C:\Users\Conz\Documents\letter.docx\`
  );
  assert.equal(
    normalizeExternalOpenPath(String.raw\`\\server\share\letter.docx\`, 'pages', 'win32'),
    String.raw\`\\server\share\letter.docx\`
  );

  const invalidPaths = [
    null,
    '',
    '  ',
    'letter.docx',
    '--open=letter.docx',
    'https://example.test/letter.docx',
    'file:///Users/conz/letter.docx',
    '/Users/conz/letter.pdf',
    '/Users/conz/table.xlsx',
    '/Users/conz/letter.docx' + String.fromCharCode(0) + 'bad'
  ];
  for (const value of invalidPaths) {
    assert.equal(normalizeExternalOpenPath(value, 'pages', 'darwin'), null, String(value));
  }
  assert.equal(normalizeExternalOpenPath('/home/conz/letter.docx', 'sheets', 'linux'), null);
});

test('external-open argument extraction ignores switches, app paths, unsupported files and duplicates', () => {
  const values = extractExternalOpenPaths([
    '/Applications/Brightdesk Pages.app/Contents/MacOS/Brightdesk Pages',
    '--brightdesk-app=pages',
    '/Users/conz/Documents/letter.docx',
    '/Users/conz/Documents/letter.docx',
    '/Users/conz/Documents/table.xlsx',
    '/Users/conz/Documents/notes.md'
  ], { productId: 'pages', platform: 'darwin' });

  assert.deepEqual(values, [
    '/Users/conz/Documents/letter.docx',
    '/Users/conz/Documents/notes.md'
  ]);
});

test('Windows command-line file paths are parsed with Windows path rules', () => {
  const values = extractExternalOpenPaths([
    String.raw\`C:\Program Files\Brightdesk\Brightdesk-Pages.exe\`,
    '--brightdesk-app=pages',
    String.raw\`C:\Users\Conz\Documents\report.docx\`,
    String.raw\`C:\Users\Conz\Documents\book.xlsx\`
  ], { productId: 'pages', platform: 'win32' });

  assert.deepEqual(values, [String.raw\`C:\Users\Conz\Documents\report.docx\`]);
});

test('external-open request queue preserves order, removes duplicates and enforces its size limit', () => {
  const queue = createOpenFileRequestQueue(2);
  assert.equal(queue.enqueue('/docs/one.docx'), true);
  assert.equal(queue.enqueue('/docs/one.docx'), false);
  assert.equal(queue.enqueue('/docs/two.docx'), true);
  assert.equal(queue.enqueue('/docs/three.docx'), false);
  assert.equal(queue.size, 2);
  assert.deepEqual(queue.drain(), ['/docs/one.docx', '/docs/two.docx']);
  assert.equal(queue.size, 0);
  assert.equal(queue.enqueue('/docs/three.docx'), true);
  assert.deepEqual(queue.drain(), ['/docs/three.docx']);
});
