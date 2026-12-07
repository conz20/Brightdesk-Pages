'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeExternalOpenPath,
  extractExternalOpenPaths,
  createOpenFileRequestQueue
} = require('../src/open-file-requests');

const slash = String.fromCharCode(92);
const windowsPath = ['C:', 'Users', 'Conz', 'Documents', 'letter.docx'].join(slash);
const windowsReportPath = ['C:', 'Users', 'Conz', 'Documents', 'report.docx'].join(slash);
const windowsBookPath = ['C:', 'Users', 'Conz', 'Documents', 'book.xlsx'].join(slash);
const windowsExePath = ['C:', 'Program Files', 'Brightdesk', 'Brightdesk-Pages.exe'].join(slash);
const uncPath = slash + slash + ['server', 'share', 'letter.docx'].join(slash);

test('Pages external-open paths must be absolute filesystem paths with supported extensions', () => {
  assert.equal(normalizeExternalOpenPath('/Users/conz/Documents/letter.docx', 'pages', 'darwin'), '/Users/conz/Documents/letter.docx');
  assert.equal(normalizeExternalOpenPath('/home/conz/Documents/letter.TXT', 'pages', 'linux'), '/home/conz/Documents/letter.TXT');
  assert.equal(normalizeExternalOpenPath(windowsPath, 'pages', 'win32'), windowsPath);
  assert.equal(normalizeExternalOpenPath(uncPath, 'pages', 'win32'), null);

  const invalidPaths = [
    null, '', '  ', 'letter.docx', '--open=letter.docx',
    'https://example.test/letter.docx', 'file:///Users/conz/letter.docx',
    '/Users/conz/letter.pdf', '/Users/conz/table.xlsx',
    '/Users/conz/letter.docx' + String.fromCharCode(0) + 'bad',
    slash + slash + '?/' + 'C:/letter.docx',
    slash + slash + './PhysicalDrive0'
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
    windowsExePath,
    '--brightdesk-app=pages',
    windowsReportPath,
    windowsBookPath
  ], { productId: 'pages', platform: 'win32' });

  assert.deepEqual(values, [windowsReportPath]);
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
