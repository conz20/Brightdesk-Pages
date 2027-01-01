'use strict';

// Phrases the window shows that once stayed in English in every other language.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, '..', 'src', 'window-words');
const PHRASES = [
  "First column",
  "Not saved",
  "Write here",
  "Delete the picture",
  "Change the equation",
  "Change the WordArt",
  "Change the diagram",
  "Web address",
  "No colour",
  "The picture without its background. Rub over it to keep or remove parts",
  "How much to remove",
  "Start again",
  "It works best when the background has other colours than the rest. Rub over a part to keep it or remove it.",
  "Remove it",
  "Go to",
  "Choose one",
  "Customise status bar",
  "View shortcuts",
  "Zoom slider",
  "Write a comment",
  "No template matches this search. Try another word, or start with an empty one above.",
  "Getting ready…",
  "Dictation could not start.",
  "Dictation stopped",
  "Open a file",
  "Search for a command",
  "Show or hide the ribbon",
  "Move to the next part of the window",
  "Move to the previous part of the window",
  "Save as, or export",
  "Close the window",
  "Start or stop dictation",
  "Find a shortcut",
  "Open a tab",
  "The time now",
];

test('every language has the phrases for saving, shortcuts, dictation and the rest of the shared window', () => {
  const files = fs.readdirSync(folder).filter(file => file.endsWith('.json'));
  assert.ok(files.length > 50);
  for (const file of files) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    assert.deepEqual(PHRASES.filter(phrase => !words[phrase]?.trim()), [], file);
  }
});
