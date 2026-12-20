'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { openOfficeFile, exportOfficeFile } = require('../src/file-service.js');

const rich = [{ type: 'h1', runs: [{ text: 'Secret plan' }] }];
// New for every run.
const password = randomUUID();
async function inFolder(use) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'pages-files-'));
  try {
    await use(name => path.join(folder, name), folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

test('old Word files and LaTeX files open as documents', () =>
  inFolder(async at => {
    const old = await openOfficeFile(path.join(__dirname, 'fixtures', 'old-word.doc'));
    assert.equal(old.kind, 'pages');
    assert.equal(old.title, 'old-word');
    assert.match(old.html, /<h1>Old letter<\/h1>/);
    assert.equal(old.docxSourceId, undefined);
    await fs.writeFile(at('a.tex'), '\\title{Mine}\\begin{document}Hi $x^2$\\end{document}');
    const tex = await openOfficeFile(at('a.tex'));
    assert.equal(tex.title, 'Mine');
    assert.deepEqual(tex.equations, ['x^(2)']);
  }));

test('a document is saved as a LaTeX file', () =>
  inFolder(async at => {
    await exportOfficeFile({ kind: 'pages', title: 'T', rich, page: {} }, at('a.tex'));
    assert.match(await fs.readFile(at('a.tex'), 'utf8'), /\\section\{Secret plan\}/);
  }));

test('Word and Brightdesk files with a password open only with that password', () =>
  inFolder(async (at, folder) => {
    await exportOfficeFile({ kind: 'pages', title: 'T', rich, page: {} }, at('a.docx'), { password });
    await exportOfficeFile({ project: { docs: { pages: { title: 'T', html: '<p>Secret</p>' } } } }, at('a.bdesk'), { password });
    for (const name of ['a.docx', 'a.bdesk']) {
      assert.equal((await fs.readFile(at(name))).includes('Secret'), false);
      await assert.rejects(openOfficeFile(at(name)), {
        code: 'NEEDS_PASSWORD'
      });
      await assert.rejects(openOfficeFile(at(name), { password: password.toUpperCase() }), {
        code: 'WRONG_PASSWORD'
      });
    }
    assert.match((await openOfficeFile(at('a.docx'), { password })).html, /Secret plan/);
    assert.equal((await openOfficeFile(at('a.bdesk'), { password })).docs.pages.html, '<p>Secret</p>');
    // Nothing without the password is left behind.
    assert.deepEqual((await fs.readdir(folder)).sort(), ['a.bdesk', 'a.docx']);
  }));

test('a format that cannot hold a password is never written with one', () =>
  inFolder(async (at, folder) => {
    await assert.rejects(exportOfficeFile({ kind: 'pages', title: 'T', rich, page: {} }, at('a.txt'), { password }), /password/);
    assert.deepEqual(await fs.readdir(folder), []);
  }));

test('a retained Word original is not kept on this computer when the file had a password', () =>
  inFolder(async at => {
    await exportOfficeFile({ kind: 'pages', title: 'T', rich, page: {} }, at('a.docx'), { password });
    let kept = 0;
    const opened = await openOfficeFile(at('a.docx'), {
      password,
      retainDocxPackage: async () => ((kept += 1), 'a'.repeat(64))
    });
    assert.equal(kept, 0);
    assert.equal(opened.docxSourceId, undefined);
  }));

test('the author and the protection of a Word file come along when it is opened', () =>
  inFolder(async at => {
    const extras = { facts: { author: 'Ann', company: 'Green' }, guard: { mode: 'forms' } };
    await exportOfficeFile({ kind: 'pages', title: 'T', rich, page: {}, extras }, at('a.docx'));
    assert.deepEqual((await openOfficeFile(at('a.docx'))).extras, extras);
  }));
