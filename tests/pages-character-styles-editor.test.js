'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
const characterModel = fs.readFileSync(path.join(__dirname, '../src/pages-character-styles.js'), 'utf8');

test('loads the character-style model before the Pages application', () => {
  assert.ok(html.indexOf('src="pages-character-styles.js"') >= 0);
  assert.ok(html.indexOf('src="pages-character-styles.js"') < html.indexOf('src="app.js"'));
});

test('provides create, edit, apply and delete controls in the Styles pane', () => {
  for (const id of [
    'pages-character-styles-list', 'pages-character-style-form', 'pages-character-style-name',
    'pages-character-style-base', 'pages-character-style-font', 'pages-character-style-size',
    'pages-character-style-color', 'pages-character-style-highlight', 'pages-character-style-bold',
    'pages-character-style-italic', 'pages-character-style-underline', 'pages-character-style-status'
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(app, /function applyPagesCustomCharacterStyle/);
  assert.match(app, /function savePagesCustomCharacterStyle/);
  assert.match(app, /function deletePagesCustomCharacterStyle/);
});

test('keeps character-style markup and definitions local and sanitised', () => {
  assert.match(app, /data-pages-custom-character-style/);
  assert.match(app, /customCharacterStyles: pagesCustomCharacterStyles\.normaliseCustomCharacterStyles\(doc\.customCharacterStyles\)/);
  assert.match(app, /state\.docs\.pages\.customCharacterStyles = pagesCustomCharacterStyles\.normaliseCustomCharacterStyles/);
  assert.match(app, /customCharacterStyles:pagesCustomCharacterStyles\.normaliseCustomCharacterStyles\(record\.customCharacterStyles\)/);
  assert.match(characterModel, /character styles are not yet mapped to Word styles/i);
});
