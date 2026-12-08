'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');

test('File Options exposes an accessible two-pane Customise Ribbon workspace', () => {
  const html = read('index.html');
  assert.match(html, /data-pages-options-view="ribbon"/);
  assert.match(html, /id="pages-ribbon-options-view"[^>]*hidden/);
  assert.match(html, /id="pages-ribbon-preview"[^>]*aria-label="Live ribbon preview"/);
  assert.match(html, /id="pages-ribbon-command-picker-title"/);
  assert.match(html, /id="pages-ribbon-command-search"[^>]*type="search"/);
  assert.match(html, /id="pages-ribbon-command-catalogue"[^>]*aria-describedby="pages-ribbon-command-description"/);
  assert.match(html, /id="pages-ribbon-tree"[^>]*aria-label="Ribbon tabs and groups"/);
  assert.match(html, /id="pages-ribbon-group-commands"[^>]*aria-label="Commands in selected group"/);
  assert.match(html, /id="pages-ribbon-settings-status"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('Customise Ribbon provides tab, group and command editing plus Apply and Cancel', () => {
  const html = read('index.html');
  for (const id of [
    'pages-ribbon-tab-select','pages-ribbon-tab-name','pages-ribbon-tab-visible',
    'pages-ribbon-create-tab','pages-ribbon-rename-tab','pages-ribbon-remove-tab',
    'pages-ribbon-tab-up','pages-ribbon-tab-down','pages-ribbon-group-select',
    'pages-ribbon-group-name','pages-ribbon-create-group','pages-ribbon-rename-group',
    'pages-ribbon-remove-group','pages-ribbon-group-up','pages-ribbon-group-down',
    'pages-ribbon-add-command','pages-ribbon-apply','pages-ribbon-cancel',
    'pages-ribbon-reset','pages-ribbon-export','pages-ribbon-import-file'
  ]) assert.ok(html.includes('id="' + id + '"'), 'missing ribbon editor control: ' + id);
  assert.match(html, /id="pages-ribbon-apply"[^>]*>Apply changes<\/button>/);
  assert.match(html, /id="pages-ribbon-cancel"[^>]*>Cancel<\/button>/);
});

test('the ribbon customisation model is loaded before the Pages application controller', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('pages-ribbon-customisation.js') >= 0);
  assert.ok(html.indexOf('pages-ribbon-customisation.js') < html.indexOf('app.js'));
});

test('File Options switches between keyboard and ribbon settings without editing the document', () => {
  const app = read('app.js');
  assert.match(app, /function showPagesOptionsView\(view\)/);
  assert.match(app, /\$\('pages-shortcut-options-view'\)\.hidden = isRibbon/);
  assert.match(app, /\$\('pages-ribbon-options-view'\)\.hidden = !isRibbon/);
  assert.match(app, /function openPagesOptionsBackstage\(view = 'keyboard'\)/);
  assert.match(app, /case 'options':\s+openPagesOptionsBackstage\(\)/);
  assert.match(app, /function beginPagesRibbonEditing\(\)/);
});

test('ribbon edits are staged and only persisted after validation and explicit Apply', () => {
  const app = read('app.js');
  assert.match(app, /function beginPagesRibbonEditing\(\)[\s\S]*?clonePagesRibbonSettings\(pagesRibbonSettings\)/);
  assert.match(app, /function applyPagesRibbonChanges\(\)[\s\S]*?pagesRibbonCustomisation\.validateSettings\(pagesRibbonPendingSettings\)/);
  assert.match(app, /if \(!persistPagesRibbonSettings\(validation\.settings\)\) return false/);
  assert.match(app, /localStorage\.setItem\(PAGES_RIBBON_SETTINGS_KEY, JSON\.stringify\(validation\.settings\)\)/);
  assert.match(app, /function cancelPagesRibbonChanges\(\)[\s\S]*?Discard your unapplied ribbon changes\?/);
  assert.match(app, /function resetPagesRibbonChanges\(\)[\s\S]*?getDefaultSettings\(\)/);
});

test('custom ribbon tabs render only registered commands through the existing command executor', () => {
  const app = read('app.js');
  assert.match(app, /function renderCustomPagesRibbonTab\(toolbar, tab, addButton\)/);
  assert.match(app, /PAGES_LOCAL_COMMANDS\.find\(command => command\.id === commandId\)/);
  assert.match(app, /executePagesCommand\(commandId,\s*\{/);
  assert.match(app, /function renderRibbonTabs\(\)[\s\S]*?pagesRibbonCustomisation\.getVisibleTabs\(pagesRibbonSettings\)/);
  assert.match(app, /if \(selectedRibbonTab && !selectedRibbonTab\.builtIn\)\s*\{\s*renderCustomPagesRibbonTab/);
  assert.doesNotMatch(app, /eval\s*\(|new Function\s*\(/);
});

test('the command catalogue and safe customisation model expose the same stable command IDs', () => {
  const model = read('pages-ribbon-customisation.js');
  const app = read('app.js');
  const modelIds = [...model.matchAll(/\['([^']+)','[^']+','[^']+','[^']+'\]/g)].map(match => match[1]);
  const commandBlock = app.match(/const PAGES_LOCAL_COMMANDS = Object\.freeze\(\[([\s\S]*?)\n\]\);/);
  assert.ok(commandBlock, 'Pages local command catalogue must exist');
  const appIds = [...commandBlock[1].matchAll(/\{ id: '([^']+)'/g)].map(match => match[1]);
  assert.equal(new Set(modelIds).size, modelIds.length, 'model command IDs must be unique');
  assert.deepEqual([...modelIds].sort(), [...appIds].sort(), 'customisation and execution catalogues must stay aligned');
});

test('ribbon settings import is size-bounded, validated and staged for preview before Apply', () => {
  const app = read('app.js');
  assert.match(app, /async function importPagesRibbonSettings\(file\)/);
  assert.match(app, /file\.size > 65536/);
  assert.match(app, /JSON\.parse\(await file\.text\(\)\)/);
  assert.match(app, /pagesRibbonCustomisation\.validateSettings\(candidate\)/);
  assert.match(app, /Preview the imported ribbon settings\?/);
  assert.match(app, /Imported ribbon settings are staged for preview/);
  assert.match(app, /Brightdesk-Pages-Ribbon-Settings\.json/);
  assert.doesNotMatch(app, /fetch\([^\n]*ribbon/i);
});

test('ribbon editor uses a live status announcement and preserves the built-in Home and File access', () => {
  const app = read('app.js');
  const model = read('pages-ribbon-customisation.js');
  assert.match(app, /setPagesRibbonStatus\(dirty \?/);
  assert.match(model, /tab\.id === 'home' && tab\.visible/);
  assert.match(model, /The Home tab must remain visible/);
  assert.match(model, /BUILTIN_IDS/);
  assert.match(read('index.html'), /data-pages-file-action="options"/);
});
