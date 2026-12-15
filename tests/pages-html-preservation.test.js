'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { haveSameStructure } = require('../src/pages-html-preservation');

const root = path.resolve(__dirname, '..');

function text(value) {
  return { nodeType: 3, nodeValue: value, childNodes: [] };
}

function element(tagName, attributes = {}, children = []) {
  return {
    nodeType: 1,
    tagName,
    attributes: Object.entries(attributes).map(([name, value]) => ({ name, value })),
    childNodes: children
  };
}

test('allows text-only edits while retaining the same element tree and attributes', () => {
  const original = element('body', {}, [
    element('p', { class: 'intro' }, [text('Original '), element('strong', { 'data-mark': 'bold' }, [text('word')])]),
    element('p', {}, [text('Second paragraph')])
  ]);
  const edited = element('body', {}, [
    element('p', { class: 'intro' }, [text('Updated '), element('strong', { 'data-mark': 'bold' }, [text('sentence')])]),
    element('p', {}, [text('Second paragraph edited')])
  ]);

  assert.equal(haveSameStructure(original, edited), true);
});

test('rejects loss or movement of inline formatting elements', () => {
  const original = element('body', {}, [element('p', {}, [text('A '), element('strong', {}, [text('bold')]), text(' value')])]);
  const formattingLost = element('body', {}, [element('p', {}, [text('A bold value')])]);
  const formattingMoved = element('body', {}, [element('p', {}, [element('strong', {}, [text('A ')]), text('bold value')])]);

  assert.equal(haveSameStructure(original, formattingLost), false);
  assert.equal(haveSameStructure(original, formattingMoved), false);
});

test('rejects changes to links, destinations and image metadata', () => {
  const original = element('body', {}, [
    element('p', {}, [element('a', { href: 'https://example.com/report', title: 'Report' }, [text('Open report')])]),
    element('img', { src: 'data:image/png;base64,AAAA', alt: 'Brightdesk mark' })
  ]);
  const changedLink = element('body', {}, [
    element('p', {}, [element('a', { href: 'https://example.invalid/', title: 'Report' }, [text('Open report')])]),
    element('img', { src: 'data:image/png;base64,AAAA', alt: 'Brightdesk mark' })
  ]);
  const changedImage = element('body', {}, [
    element('p', {}, [element('a', { href: 'https://example.com/report', title: 'Report' }, [text('Open report')])]),
    element('img', { src: 'data:image/png;base64,BBBB', alt: 'Brightdesk mark' })
  ]);

  assert.equal(haveSameStructure(original, changedLink), false);
  assert.equal(haveSameStructure(original, changedImage), false);
});

test('rejects changes to inline style and structural attributes', () => {
  const original = element('body', {}, [element('p', { style: 'text-align:center', 'data-pages-page-break': 'true' }, [text('Heading')])]);
  const changedStyle = element('body', {}, [element('p', { style: 'text-align:left', 'data-pages-page-break': 'true' }, [text('Heading')])]);
  const changedPageBreak = element('body', {}, [element('p', { style: 'text-align:center' }, [text('Heading')])]);

  assert.equal(haveSameStructure(original, changedStyle), false);
  assert.equal(haveSameStructure(original, changedPageBreak), false);
});

test('compares attributes independent of their source order', () => {
  const original = element('body', {}, [element('span', { title: 'Label', class: 'emphasis' }, [text('one')])]);
  const same = element('body', {}, [element('span', { class: 'emphasis', title: 'Label' }, [text('two')])]);

  assert.equal(haveSameStructure(original, same), true);
});

test('fails closed for missing or malformed DOM nodes', () => {
  assert.throws(() => haveSameStructure(null, text('candidate')), TypeError);
  assert.throws(() => haveSameStructure(element('p'), { nodeType: 1, attributes: [], childNodes: [] }), TypeError);
});

test('Pages loads and applies the strict HTML preservation guard before saving WordCraft edits', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const helperIndex = html.indexOf('pages-html-preservation.js');
  const appIndex = html.indexOf('app.js');

  assert.ok(helperIndex >= 0 && appIndex > helperIndex, 'the preservation helper must load before the Pages application');
  assert.match(app, /window\.BrightdeskPagesHtmlPreservation\?\.haveSameStructure\?\./);
  assert.match(app, /originalSanitized\s*=\s*safeHtml\(sourceHtmlAtOpen/);
  const applyStart = app.indexOf("applyChanges.addEventListener('click'");
  const structuralGuard = app.indexOf('BrightdeskPagesHtmlPreservation', applyStart);
  const saveOperation = app.indexOf('currentDocument.html = sanitizedHtml', applyStart);
  assert.ok(applyStart >= 0 && structuralGuard > applyStart && saveOperation > structuralGuard,
    'the structural guard must run before Pages receives the exported HTML');
});
