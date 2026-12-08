'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages maps Ctrl/Cmd+B, Ctrl/Cmd+I and Ctrl/Cmd+U to native editor formatting commands', () => {
  const app = read('app.js');
  assert.match(app, /const formattingShortcuts\s*=\s*\{\s*b:\s*'bold',\s*i:\s*'italic',\s*u:\s*'underline'/);
  assert.match(app, /document\.execCommand\(formattingCommand\)/);
});

test('Pages formatting shortcuts only run inside the Pages document editor', () => {
  const app = read('app.js');
  assert.match(app, /const inEditor = event\.target === editor \|\| editor\.contains\(event\.target\)/);
  assert.match(app, /if \(formattingCommand && inEditor\)/);
  assert.match(app, /event\.preventDefault\(\)/);
});

test('Pages formatting shortcuts persist the edited document after applying formatting', () => {
  const app = read('app.js');
  assert.match(app, /document\.execCommand\(formattingCommand\);\s*persist\(\)/);
});

test('Pages retains its existing Ctrl+F, Ctrl+H and Ctrl+Enter shortcuts', () => {
  const app = read('app.js');
  assert.match(app, /openPagesFindPanel\(key === 'h'\)/);
  assert.match(app, /insertPagesPageBreak\(\)/);
  assert.match(app, /key === 'h' && \(!event\.ctrlKey \|\| event\.metaKey\)/);
});
