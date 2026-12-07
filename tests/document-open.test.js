'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  PAGES_OPEN_FILE_EXTENSIONS,
  MAX_OPEN_FILE_PATH_LENGTH,
  MAX_OPEN_FILE_REQUESTS,
  normalisePagesOpenPath,
  extractPagesOpenPaths
} = require('../src/document-open');

test('Pages accepts only supported local document extensions', () => {
  assert.equal(normalisePagesOpenPath('/tmp/report.docx'), path.resolve('/tmp/report.docx'));
  assert.equal(normalisePagesOpenPath('/tmp/letter.TXT'), path.resolve('/tmp/letter.TXT'));
  assert.equal(normalisePagesOpenPath('/tmp/notes.md'), path.resolve('/tmp/notes.md'));
  assert.equal(normalisePagesOpenPath('/tmp/page.html'), path.resolve('/tmp/page.html'));
  assert.equal(normalisePagesOpenPath('/tmp/project.bdesk'), path.resolve('/tmp/project.bdesk'));
  assert.equal(normalisePagesOpenPath('/tmp/book.xlsx'), null);
  assert.equal(normalisePagesOpenPath('/tmp/deck.pptx'), null);
  assert.equal(normalisePagesOpenPath('/tmp/document.pdf'), null);
  assert.deepEqual([...PAGES_OPEN_FILE_EXTENSIONS], ['.docx', '.txt', '.md', '.html', '.bdesk']);
});

test('Pages open paths are normalized against the supplied working directory', () => {
  assert.equal(
    normalisePagesOpenPath('Letters/hello.docx', '/home/tester'),
    path.resolve('/home/tester', 'Letters/hello.docx')
  );
});

test('Pages decodes local file URLs and rejects remote URLs', () => {
  const filePath = path.resolve('/tmp/My Documents/letter.docx');
  assert.equal(normalisePagesOpenPath(pathToFileURL(filePath).href), filePath);
  assert.equal(normalisePagesOpenPath('https://example.invalid/letter.docx'), null);
});

test('Pages ignores command-line flags, empty paths, invalid values and oversized paths', () => {
  assert.equal(normalisePagesOpenPath('--disable-gpu'), null);
  assert.equal(normalisePagesOpenPath('', '/tmp'), null);
  assert.equal(normalisePagesOpenPath(null, '/tmp'), null);
  assert.equal(normalisePagesOpenPath('bad\0name.docx', '/tmp'), null);
  assert.equal(normalisePagesOpenPath('x'.repeat(MAX_OPEN_FILE_PATH_LENGTH + 1) + '.docx', '/tmp'), null);
});

test('Pages extracts supported document paths from noisy Electron command-line arguments', () => {
  const paths = extractPagesOpenPaths([
    '/Applications/Brightdesk Pages.app/Contents/MacOS/Brightdesk Pages',
    '--original-process-start-time=123',
    '/Users/tester/Documents/Letter.docx',
    '--no-sandbox',
    '/Users/tester/Documents/ignored.xlsx',
    '/Users/tester/Documents/Notes.md',
    '/Users/tester/Documents/Project.bdesk'
  ], '/Users/tester');
  assert.deepEqual(paths, [
    path.resolve('/Users/tester/Documents/Letter.docx'),
    path.resolve('/Users/tester/Documents/Notes.md'),
    path.resolve('/Users/tester/Documents/Project.bdesk')
  ]);
});

test('Pages removes duplicate paths while preserving their first-seen order', () => {
  const file = path.resolve('/tmp/letter.docx');
  assert.deepEqual(
    extractPagesOpenPaths([file, file, '/tmp/other.txt', '/tmp/other.txt'], '/tmp'),
    [file, path.resolve('/tmp/other.txt')]
  );
});

test('Pages bounds the number of queued operating-system file-open requests', () => {
  const args = Array.from({ length: MAX_OPEN_FILE_REQUESTS + 5 }, (_, index) => `/tmp/file-${index}.docx`);
  assert.equal(extractPagesOpenPaths(args, '/tmp').length, MAX_OPEN_FILE_REQUESTS);
});
