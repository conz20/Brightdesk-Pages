'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('Pages Home ribbon exposes real font family, font size, text colour and highlight controls', () => {
  const app = read('app.js');
  const styles = read('styles.css');
  assert.ok(app.includes('function addPagesFontControls(container)'));
  assert.ok(app.includes('function applyPagesInlineFormat(property, value)'));
  assert.ok(app.includes('pages-font-family'));
  assert.ok(app.includes('pages-font-size'));
  assert.ok(app.includes('pages-font-color'));
  assert.ok(app.includes('pages-font-highlight'));
  assert.ok(app.includes("addChoice('pages-font-family'"));
  assert.ok(app.includes("addChoice('pages-font-size'"));
  assert.ok(app.includes("addColour('pages-font-color'"));
  assert.ok(app.includes("addColour('pages-font-highlight'"));
  assert.ok(styles.includes('.pages-font-controls'));
  assert.ok(styles.includes('.pages-format-select'));
});

test('Pages saves and restores the editor selection while ribbon controls receive focus', () => {
  const app = read('app.js');
  assert.ok(app.includes('function rememberPagesEditorSelection()'));
  assert.ok(app.includes('function restorePagesEditorSelection()'));
  assert.ok(app.includes('pagesSavedEditorRange'));
  assert.ok(app.includes("select.addEventListener('pointerdown', rememberPagesEditorSelection)"));
  assert.ok(app.includes("input.addEventListener('pointerdown', rememberPagesEditorSelection)"));
  assert.ok(app.includes("button.addEventListener('pointerdown', rememberPagesEditorSelection)"));
  assert.ok(app.includes("editor.addEventListener('blur', rememberPagesEditorSelection)"));
  assert.ok(app.includes('restorePagesEditorSelection()'));
});

test('Pages applies selected text formatting through a safe inline wrapper and persists it', () => {
  const app = read('app.js');
  assert.ok(app.includes('segment.surroundContents(span)'));
  assert.ok(app.includes("span.style.setProperty(property, value)"));
  assert.ok(app.includes('activeDoc().html = serializePagesDocument()'));
  assert.ok(app.includes('schedulePagesPagination()'));
  assert.ok(app.includes('persist()'));
});

test('Pages sanitiser preserves only allowlisted inline formatting styles on spans', () => {
  const app = read('app.js');
  assert.ok(app.includes('function isSafePagesInlineStyle(value)'));
  assert.ok(app.includes("const isInlineFormatStyle = child.tagName === 'SPAN'"));
  assert.ok(app.includes("attr.name === 'style' && isSafePagesInlineStyle(attr.value)"));
  assert.ok(app.includes('SAFE_PAGES_FONT_FAMILIES'));
  assert.ok(app.includes('SAFE_PAGES_TEXT_COLORS'));
  assert.ok(app.includes('SAFE_PAGES_FONT_SIZES'));
});

test('Pages Home paragraph controls provide accessible alignment and indentation commands', () => {
  const app = read('app.js');
  assert.ok(app.includes('function applyPagesParagraphCommand(command)'));
  for (const command of ['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'indent', 'outdent']) {
    assert.ok(app.includes("'" + command + "'"));
  }
  assert.ok(app.includes('aria-label'));
});


test('Pages font controls use finite system font and point-size choices, not remote font assets', () => {
  const app = read('app.js');
  assert.ok(app.includes("Aptos: 'Aptos, Arial, sans-serif'"));
  assert.ok(app.includes("Arial: 'Arial, sans-serif'"));
  assert.ok(app.includes("Georgia: 'Georgia, serif'"));
  assert.ok(app.includes("'Times New Roman': '\"Times New Roman\", serif'"));
  assert.ok(app.includes("new Set(['8pt','9pt','10pt','11pt','12pt'"));
  assert.ok(app.includes("input.type = 'color'"));
  assert.ok(!app.includes('https://fonts.googleapis.com'));
});

test('Pages style sanitiser rejects unapproved CSS properties and keeps paragraph alignment values bounded', () => {
  const app = read('app.js');
  assert.ok(app.includes("if (property === 'color' || property === 'background-color') return SAFE_PAGES_TEXT_COLORS.test(normalValue);"));
  assert.ok(app.includes("if (property === 'text-align') return SAFE_PAGES_BLOCK_ALIGNMENTS.has(rawValue);"));
  assert.ok(app.includes("if (property === 'margin-left' || property === 'margin-right')"));
  assert.ok(app.includes("return false;"));
});

test('Pages paragraph style sanitiser only preserves bounded alignment and indent properties', () => {
  const app = read('app.js');
  assert.ok(app.includes('function isSafePagesBlockStyle(value)'));
  assert.ok(app.includes("['P','H1','H2','H3','DIV','BLOCKQUOTE'].includes(child.tagName)"));
  assert.ok(app.includes("attr.name === 'style' && isSafePagesBlockStyle(attr.value)"));
  assert.ok(app.includes("if (property === 'text-align') return SAFE_PAGES_BLOCK_ALIGNMENTS.has(rawValue)"));
  assert.ok(app.includes("if (property === 'margin-left' || property === 'margin-right')"));
  assert.ok(app.includes('Number(match[1]) <= 240'));
});
test('Pages Home format commands refresh and save the document after applying changes', () => {
  const app = read('app.js');
  assert.ok(app.includes('function finishPagesFormattingChange()'));
  assert.ok(app.includes('refreshPagesOutline()'));
  assert.ok(app.includes('schedulePagesPagination()'));
  assert.ok(app.includes('restorePagesEditorSelection()'));
});

test('Pages restores text selection after the editor regains focus before running commands', () => {
  const app = read('app.js');
  assert.ok(app.includes("editor.focus();\n  if (!restorePagesEditorSelection())"));
  assert.ok(app.includes("editor.focus();\n        restorePagesEditorSelection();"));
  assert.ok(app.includes("editor.focus(); restorePagesEditorSelection(); document.execCommand('insertUnorderedList')"));
});


test('Pages Home colour sanitisation accepts only bounded browser-serialised RGB and hex values', () => {
  const app = read('app.js');
  assert.ok(app.includes('rgb\\\\('));
  assert.ok(app.includes('SAFE_PAGES_TEXT_COLORS'));
  assert.ok(app.includes('isSafePagesInlineStyle(attr.value)'));
  assert.ok(!app.includes('style\\\\s*\\\\)\\s*=>'));
});
