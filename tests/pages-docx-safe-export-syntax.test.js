'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('DOCX text-only export integration source files parse without syntax errors', () => {
  for (const file of ['app.js', 'main.js', 'preload.js', 'file-service.js', 'recovery-service.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
    assert.doesNotThrow(() => new vm.Script(source, { filename: file }), file + ' must parse');
  }
});
