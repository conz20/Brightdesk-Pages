'use strict';

// Words are longer in many languages than in English. They must not run over each other or be clipped.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const styles = fs.readFileSync(path.join(__dirname, '..', 'src', 'pages-look.css'), 'utf8');

test('the words in the bottom bar never run over each other', () => {
  // The parts keep their size. The zoom slider gives way first, then the accessibility words end in an ellipsis.
  assert.match(styles, /#pages-status-bar > \* \{ flex: none; \}/);
  assert.match(styles, /#pages-status-bar > #pages-status-accessibility \{ flex: 0 1 auto; min-width: 48px; \}/);
  assert.match(styles, /#pages-status-accessibility-word \{ min-width: 0; overflow: hidden; text-overflow: ellipsis; \}/);
  assert.match(styles, /#pages-status-bar > \.pages-status-zoom \{ flex: 0 50 auto; min-width: 120px; \}/);
});

test('a tab name on two lines fits the height of the tab', () => {
  const [, height, top, size, line] = styles.match(
    /html\.pages-window \.ribbon-tab \{ height: (\d+)px;[^}]*padding: (\d+)px 12px 0;[^}]*font-size: ([\d.]+)px;[^}]*line-height: ([\d.]+);/
  ).map(Number);
  const line3 = 3; // the line under the chosen tab
  assert.ok(2 * size * line <= height - top - line3, 'two lines are taller than the tab');
});

test('the tabs sit closer together in a narrow window, so the last tab stays in view', () => {
  assert.match(styles, /@media \(max-width: 1099px\) \{ html\.pages-window \.ribbon-tab \{ padding-right: 5px; padding-left: 5px; \} \}/);
});
