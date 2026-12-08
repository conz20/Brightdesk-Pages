'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ribbon = require('../src/pages-ribbon-customisation');

test('default Pages ribbon keeps the familiar seven Word-style tabs in order', () => {
  const settings = ribbon.getDefaultSettings();
  assert.deepEqual(ribbon.getVisibleTabs(settings), [
    'home', 'insert', 'design', 'layout', 'references', 'review', 'view'
  ]);
  assert.equal(settings.schemaVersion, 1);
  assert.equal(ribbon.getTab(settings, 'home').builtIn, true);
  assert.equal(ribbon.getTab(settings, 'home').visible, true);
  assert.deepEqual(ribbon.getGroupsForTab(settings, 'home').map(group => group.id), [
    'text', 'styles', 'paragraph', 'editing', 'export'
  ]);
});

test('built-in tabs may be reordered and hidden while Home and File access remain protected', () => {
  let settings = ribbon.getDefaultSettings();
  settings = ribbon.moveTab(settings, 'view', -1);
  assert.equal(ribbon.getVisibleTabs(settings).at(-2), 'view');
  const hideReview = ribbon.setTabVisibility(settings, 'review', false);
  assert.equal(hideReview.ok, true);
  settings = hideReview.settings;
  assert.equal(ribbon.getVisibleTabs(settings).includes('review'), false);
  assert.equal(ribbon.setTabVisibility(settings, 'home', false).ok, false);
  assert.equal(ribbon.setTabVisibility(settings, 'file', false).ok, false);
  assert.equal(ribbon.setTabVisibility(settings, 'missing', false).ok, false);
  assert.equal(ribbon.getVisibleTabs(settings).includes('home'), true);
  assert.equal(ribbon.validateSettings(settings).ok, true);
});

test('custom tabs can be created, renamed, moved and removed without changing built-in tabs', () => {
  let settings = ribbon.getDefaultSettings();
  const created = ribbon.createCustomTab(settings, 'Research tools');
  assert.equal(created.ok, true);
  settings = created.settings;
  const tabId = created.tabId;
  assert.match(tabId, /^custom-tab-/);
  assert.equal(ribbon.getTab(settings, tabId).builtIn, false);
  assert.equal(ribbon.renameCustomTab(settings, tabId, 'Research').ok, true);
  settings = ribbon.renameCustomTab(settings, tabId, 'Research').settings;
  assert.equal(ribbon.getTab(settings, tabId).label, 'Research');
  const moved = ribbon.moveTab(settings, tabId, -1);
  assert.ok(ribbon.getVisibleTabs(moved).indexOf(tabId) < ribbon.getVisibleTabs(moved).indexOf('view'));
  assert.equal(ribbon.renameCustomTab(settings, 'home', 'Writing').ok, false);
  assert.equal(ribbon.removeCustomTab(settings, 'home').ok, false);
  settings = ribbon.removeCustomTab(settings, tabId).settings;
  assert.equal(ribbon.getTab(settings, tabId), null);
  assert.equal(ribbon.validateSettings(settings).ok, true);
});

test('custom groups support create, rename, reorder and removal only on custom tabs', () => {
  let settings = ribbon.createCustomTab(ribbon.getDefaultSettings(), 'Research').settings;
  const tabId = settings.tabs.find(tab => !tab.builtIn).id;
  const a = ribbon.createCustomGroup(settings, tabId, 'Research');
  assert.equal(a.ok, true);
  settings = a.settings;
  const groupId = a.groupId;
  const b = ribbon.createCustomGroup(settings, tabId, 'Sources');
  assert.equal(b.ok, true);
  settings = b.settings;
  assert.equal(ribbon.getGroupsForTab(settings, tabId).length, 2);
  settings = ribbon.renameCustomGroup(settings, tabId, groupId, 'Research notes').settings;
  assert.equal(ribbon.getGroupsForTab(settings, tabId)[0].label, 'Research notes');
  settings = ribbon.moveGroup(settings, tabId, groupId, 1);
  assert.equal(ribbon.getGroupsForTab(settings, tabId)[1].id, groupId);
  assert.equal(ribbon.removeCustomGroup(settings, tabId, groupId).ok, true);
  assert.equal(ribbon.createCustomGroup(settings, 'home', 'Extra').ok, false);
});

test('custom groups accept only available stable Pages command IDs and support safe reorder/removal', () => {
  let settings = ribbon.createCustomTab(ribbon.getDefaultSettings(), 'Writing tools').settings;
  const tabId = settings.tabs.find(tab => !tab.builtIn).id;
  const group = ribbon.createCustomGroup(settings, tabId, 'Text');
  settings = group.settings;
  const groupId = group.groupId;
  const addBold = ribbon.addCommandToGroup(settings, tabId, groupId, 'bold');
  assert.equal(addBold.ok, true);
  settings = addBold.settings;
  settings = ribbon.addCommandToGroup(settings, tabId, groupId, 'italic').settings;
  assert.equal(ribbon.addCommandToGroup(settings, tabId, groupId, 'not-a-command').ok, false);
  assert.equal(ribbon.addCommandToGroup(settings, tabId, groupId, 'bold').ok, false);
  settings = ribbon.moveCommandInGroup(settings, tabId, groupId, 'italic', -1);
  assert.deepEqual(ribbon.getGroupsForTab(settings, tabId)[0].commands, ['italic', 'bold']);
  settings = ribbon.removeCommandFromGroup(settings, tabId, groupId, 'italic').settings;
  assert.deepEqual(ribbon.getGroupsForTab(settings, tabId)[0].commands, ['bold']);
  assert.equal(ribbon.addCommandToGroup(settings, 'home', 'text', 'bold').ok, false);
  assert.equal(ribbon.validateSettings(settings).ok, true);
});

test('ribbon settings reject unknown versions, duplicate IDs, unsupported commands and unsafe executable data', () => {
  const defaults = ribbon.getDefaultSettings();
  assert.equal(ribbon.validateSettings({ schemaVersion: 2, tabs: defaults.tabs }).ok, false);
  assert.equal(ribbon.validateSettings({ schemaVersion: 1, tabs: [] }).ok, false);
  assert.equal(ribbon.validateSettings({
    schemaVersion: 1,
    tabs: defaults.tabs.map(tab => ({ ...tab, visible: tab.id === 'home' ? true : tab.visible })).concat([
      { id: 'home', label: 'Another Home', builtIn: true, visible: true, groups: [] }
    ])
  }).ok, false);

  let custom = ribbon.createCustomTab(defaults, 'Extra').settings;
  const id = custom.tabs.find(tab => !tab.builtIn).id;
  custom = ribbon.createCustomGroup(custom, id, 'Commands').settings;
  const groupId = ribbon.getGroupsForTab(custom, id)[0].id;
  custom = ribbon.addCommandToGroup(custom, id, groupId, 'bold').settings;
  const unsafe = JSON.parse(JSON.stringify(custom));
  unsafe.tabs.find(tab => tab.id === id).groups[0].commands.push('javascript:alert(1)');
  assert.equal(ribbon.validateSettings(unsafe).ok, false);
  const executable = JSON.parse(JSON.stringify(custom));
  executable.tabs.find(tab => tab.id === id).script = 'run arbitrary code';
  assert.equal(ribbon.validateSettings(executable).ok, false);
  const duplicatedGroup = JSON.parse(JSON.stringify(custom));
  duplicatedGroup.tabs.find(tab => tab.id === id).groups.push({ ...duplicatedGroup.tabs.find(tab => tab.id === id).groups[0] });
  assert.equal(ribbon.validateSettings(duplicatedGroup).ok, false);
});

test('ribbon settings enforce bounds and preserve the last visible Home tab', () => {
  let settings = ribbon.getDefaultSettings();
  const created = ribbon.createCustomTab(settings, 'X'.repeat(100));
  assert.equal(created.ok, false);
  settings = ribbon.setTabVisibility(settings, 'insert', false).settings;
  settings = ribbon.setTabVisibility(settings, 'design', false).settings;
  settings = ribbon.setTabVisibility(settings, 'layout', false).settings;
  settings = ribbon.setTabVisibility(settings, 'references', false).settings;
  settings = ribbon.setTabVisibility(settings, 'review', false).settings;
  settings = ribbon.setTabVisibility(settings, 'view', false).settings;
  assert.deepEqual(ribbon.getVisibleTabs(settings), ['home']);
  assert.equal(ribbon.validateSettings(settings).ok, true);
});

test('ribbon settings import returns defaults for malformed input and normalises valid input', () => {
  const defaults = ribbon.getDefaultSettings();
  assert.deepEqual(ribbon.normaliseSettings({ schemaVersion: 99, tabs: [] }), defaults);
  const encoded = JSON.stringify(defaults);
  assert.deepEqual(ribbon.validateSettings(JSON.parse(encoded)).settings, defaults);
});

test('browser script exposes the same ribbon settings API without CommonJS globals', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const browserGlobal = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/pages-ribbon-customisation.js'), 'utf8'), browserGlobal);
  assert.equal(typeof browserGlobal.BrightdeskPagesRibbonCustomisation?.createCustomTab, 'function');
  assert.deepEqual(
    Array.from(browserGlobal.BrightdeskPagesRibbonCustomisation.getVisibleTabs(
      browserGlobal.BrightdeskPagesRibbonCustomisation.getDefaultSettings()
    )),
    ['home', 'insert', 'design', 'layout', 'references', 'review', 'view']
  );
});
