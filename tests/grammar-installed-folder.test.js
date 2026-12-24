'use strict';

// An installed Pages lives in a folder with a space in its name ("Brightdesk Pages" on Windows, macOS and Linux).
// The installed offline acceptance check found grammar failing there: harper.js looked for its WebAssembly file at
// ".../Brightdesk%20Pages/...". This copies the grammar checker into such a folder and checks it still works.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');

function place(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

test('grammar is checked when Pages is installed in a folder whose name has a space', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'grammar-'));
  const installed = path.join(folder, 'Brightdesk Pages');
  try {
    for (const name of ['words-service.js', 'grammar-rules.js']) place(path.join(root, 'src', name), path.join(installed, 'src', name));
    const harper = path.join(root, 'node_modules', 'harper.js');
    const copy = path.join(installed, 'node_modules', 'harper.js');
    place(path.join(harper, 'package.json'), path.join(copy, 'package.json'));
    fs.mkdirSync(path.join(copy, 'dist'), { recursive: true });
    for (const name of fs.readdirSync(path.join(harper, 'dist'))) {
      const from = path.join(harper, 'dist', name);
      const to = path.join(copy, 'dist', name);
      // The large WebAssembly files are linked rather than copied; the small program files are copied, so their
      // own address is the one with the space.
      if (name.endsWith('.wasm')) fs.symlinkSync(from, to);
      else if (name.endsWith('.js') && !/Inlined/.test(name)) place(from, to);
    }

    const { checkGrammar } = require(path.join(installed, 'src', 'words-service.js'));
    const problems = await checkGrammar(['This are a sentence.'], 'en-AU');
    assert.ok(problems.length > 0, 'The grammar checker found nothing to say about "This are a sentence."');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
