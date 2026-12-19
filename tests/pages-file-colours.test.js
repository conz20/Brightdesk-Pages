const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');

test('shared parts of the window take their background from the Pages colours, which change in dark mode', () => {
  // styles.css gives --bd-ribbon one light colour for every mode, and the File page and the bottom bar menu both use that name.
  assert.match(read('styles.css'), /--bd-ribbon:#/);
  assert.match(read('pages-file.js'), /setProperty\('--bd-ribbon', 'var\(--pl-ribbon\)'\)/);
  assert.equal(read('pages-look.css').match(/--pl-ribbon: #[0-9a-f]{6}/g).length, 2);
});
