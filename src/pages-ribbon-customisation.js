'use strict';

(function attachPagesRibbonCustomisation(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskPagesRibbonCustomisation = api;
})(typeof globalThis === 'object' ? globalThis : this, function createPagesRibbonCustomisation() {
  const SCHEMA_VERSION = 1;
  const MAX_CUSTOM_TABS = 10;
  const MAX_GROUPS_PER_TAB = 12;
  const MAX_COMMANDS_PER_GROUP = 24;
  const MAX_LABEL_LENGTH = 40;

  const BUILTIN_TABS = Object.freeze([
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'design', label: 'Design' },
    { id: 'layout', label: 'Layout' },
    { id: 'references', label: 'References' },
    { id: 'review', label: 'Review' },
    { id: 'view', label: 'View' }
  ]);

  const BUILTIN_GROUPS = Object.freeze({
    home: Object.freeze([
      { id: 'text', label: 'Font' },
      { id: 'styles', label: 'Styles' },
      { id: 'paragraph', label: 'Paragraph' },
      { id: 'editing', label: 'Editing' },
      { id: 'export', label: 'Export' }
    ]),
    insert: Object.freeze([{ id: 'tools', label: 'Pages and objects' }]),
    design: Object.freeze([
      { id: 'style-set', label: 'Style sets' },
      { id: 'page-background', label: 'Page background' }
    ]),
    layout: Object.freeze([
      { id: 'paragraph', label: 'Paragraph' },
      { id: 'page-setup', label: 'Page setup' }
    ]),
    references: Object.freeze([{ id: 'document-references', label: 'Document references' }]),
    review: Object.freeze([
      { id: 'proofing', label: 'Proofing' },
      { id: 'read-aloud', label: 'Read Aloud' }
    ]),
    view: Object.freeze([{ id: 'zoom', label: 'View and zoom' }])
  });

  const COMMANDS = Object.freeze([
    ['save','Save','Save the current document on this device.','File'],
    ['undo','Undo','Undo the last document edit.','Editing'],
    ['redo','Redo','Redo the last undone document edit.','Editing'],
    ['bold','Bold','Apply or remove bold formatting.','Home'],
    ['italic','Italic','Apply or remove italic formatting.','Home'],
    ['underline','Underline','Apply or remove underline formatting.','Home'],
    ['font-family','Font family','Choose a font for selected text.','Home'],
    ['font-size','Font size','Choose a size for selected text.','Home'],
    ['text-colour','Text colour','Choose a colour for selected text.','Home'],
    ['highlight','Text highlight','Highlight selected text.','Home'],
    ['heading-1','Heading 1','Apply the Heading 1 paragraph style.','Styles'],
    ['heading-2','Heading 2','Apply the Heading 2 paragraph style.','Styles'],
    ['align-left','Align left','Align the current paragraph to the left.','Paragraph'],
    ['align-centre','Centre paragraph','Centre the current paragraph.','Paragraph'],
    ['align-right','Align right','Align the current paragraph to the right.','Paragraph'],
    ['justify','Justify paragraph','Justify the current paragraph.','Paragraph'],
    ['increase-indent','Increase indent','Increase the current paragraph indent.','Paragraph'],
    ['decrease-indent','Decrease indent','Decrease the current paragraph indent.','Paragraph'],
    ['bullets','Bulleted list','Create or remove a bulleted list.','Paragraph'],
    ['numbering','Numbered list','Create or remove a numbered list.','Paragraph'],
    ['quote','Quote paragraph','Format the current paragraph as a quotation.','Paragraph'],
    ['find-replace','Find and Replace','Find or replace text in the document.','Editing'],
    ['insert-table','Insert table','Insert a two-by-two table.','Insert'],
    ['insert-horizontal-rule','Insert horizontal line','Insert a horizontal divider.','Insert'],
    ['insert-date','Insert date','Insert the current date.','Insert'],
    ['page-break','Insert page break','Start a new page at the current cursor.','Insert'],
    ['reusable-content','Reusable Content','Save, preview and insert reusable text or local images.','Insert'],
    ['table-of-contents','Table of contents','Insert or update a linked table of contents.','References'],
    ['read-aloud','Read Aloud','Start or pause local reading.','Review'],
    ['stop-read-aloud','Stop Read Aloud','Stop local reading.','Review'],
    ['export-pdf','Export PDF','Export the current document to PDF.','File'],
    ['dark-mode','Switch workspace theme','Switch between the light and dark workspace themes.','View']
  ].map(([id,label,description,category]) => Object.freeze({id,label,description,category})));

  const COMMAND_IDS = new Set(COMMANDS.map(command => command.id));
  const BUILTIN_IDS = new Set(BUILTIN_TABS.map(tab => tab.id));
  const BUILTIN_LABELS = new Map(BUILTIN_TABS.map(tab => [tab.id, tab.label]));

  function cleanLabel(value) {
    if (typeof value !== 'string') return null;
    const label = value.trim().replace(/\s+/g, ' ');
    if (!label || label.length > MAX_LABEL_LENGTH || /[<>\u0000-\u001f]/.test(label)) return null;
    return label;
  }

  function clone(settings) {
    return JSON.parse(JSON.stringify(settings));
  }

  function getDefaultSettings() {
    return {
      schemaVersion: SCHEMA_VERSION,
      nextId: 1,
      tabs: BUILTIN_TABS.map(tab => ({
        id: tab.id,
        label: tab.label,
        builtIn: true,
        visible: true
      }))
    };
  }

  function labelAlreadyUsed(tabs, label, exceptId = null) {
    return tabs.some(tab => tab.id !== exceptId && tab.label.toLocaleLowerCase() === label.toLocaleLowerCase());
  }

  function validateSettings(candidate) {
    const errors = [];
    const defaults = getDefaultSettings();
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return { ok: false, errors: ['Ribbon settings must be a JSON object.'], settings: defaults };
    }
    if (Object.keys(candidate).some(key => !['schemaVersion','nextId','tabs'].includes(key))) {
      errors.push('Ribbon settings contain an unsupported property.');
    }
    if (candidate.schemaVersion !== SCHEMA_VERSION) errors.push('This ribbon settings version is not supported.');
    if (!Number.isSafeInteger(candidate.nextId) || candidate.nextId < 1 || candidate.nextId > 1000000) {
      errors.push('The ribbon settings ID counter is invalid.');
    }
    if (!Array.isArray(candidate.tabs) || candidate.tabs.length < BUILTIN_TABS.length
      || candidate.tabs.length > BUILTIN_TABS.length + MAX_CUSTOM_TABS) {
      errors.push('Ribbon settings contain an invalid number of tabs.');
      return { ok: false, errors, settings: defaults };
    }

    const ids = new Set();
    const labels = new Set();
    const seenBuiltins = new Set();
    let highestGeneratedId = 0;
    const settings = { schemaVersion: SCHEMA_VERSION, nextId: candidate.nextId, tabs: [] };

    for (const tab of candidate.tabs) {
      if (!tab || typeof tab !== 'object' || Array.isArray(tab)) {
        errors.push('A ribbon tab is malformed.');
        continue;
      }
      if (Object.keys(tab).some(key => !['id','label','builtIn','visible','groups'].includes(key))) {
        errors.push('A ribbon tab contains an unsupported property.');
        continue;
      }
      if (typeof tab.id !== 'string' || ids.has(tab.id)) {
        errors.push('Ribbon tab IDs must be unique strings.');
        continue;
      }
      ids.add(tab.id);
      if (typeof tab.visible !== 'boolean') errors.push('Ribbon tab visibility must be true or false.');
      if (typeof tab.builtIn !== 'boolean') errors.push('Ribbon tab type is invalid.');
      const label = cleanLabel(tab.label);
      if (!label) errors.push('Ribbon tab names must contain 1 to 40 safe characters.');
      else {
        const normalLabel = label.toLocaleLowerCase();
        if (labels.has(normalLabel)) errors.push('Ribbon tab names must be unique.');
        labels.add(normalLabel);
      }

      if (BUILTIN_IDS.has(tab.id)) {
        if (tab.builtIn !== true || tab.label !== BUILTIN_LABELS.get(tab.id)
          || Object.prototype.hasOwnProperty.call(tab, 'groups')) {
          errors.push('Built-in ribbon tabs cannot be renamed, removed or assigned custom groups.');
        }
        if (seenBuiltins.has(tab.id)) errors.push('A built-in ribbon tab appears more than once.');
        seenBuiltins.add(tab.id);
        if (tab.id === 'home' && tab.visible !== true) errors.push('The Home tab must remain visible.');
        settings.tabs.push({ id: tab.id, label: BUILTIN_LABELS.get(tab.id), builtIn: true, visible: tab.visible === true });
      } else {
        if (tab.builtIn !== false || !/^custom-tab-[1-9]\d{0,5}$/.test(tab.id)) {
          errors.push('Custom ribbon tab IDs are invalid.');
          continue;
        }
        const numericId = Number(tab.id.slice('custom-tab-'.length));
        highestGeneratedId = Math.max(highestGeneratedId, numericId);
        if (!label) continue;
        if (!Array.isArray(tab.groups) || tab.groups.length > MAX_GROUPS_PER_TAB) {
          errors.push('A custom tab must contain no more than 12 groups.');
          continue;
        }
        const groupIds = new Set();
        const cleanGroups = [];
        for (const group of tab.groups) {
          if (!group || typeof group !== 'object' || Array.isArray(group)
            || Object.keys(group).some(key => !['id','label','commands'].includes(key))) {
            errors.push('A custom ribbon group is malformed.');
            continue;
          }
          if (typeof group.id !== 'string' || !/^custom-group-[1-9]\d{0,5}$/.test(group.id) || groupIds.has(group.id)) {
            errors.push('Custom ribbon group IDs must be unique and valid.');
            continue;
          }
          groupIds.add(group.id);
          const groupNumber = Number(group.id.slice('custom-group-'.length));
          highestGeneratedId = Math.max(highestGeneratedId, groupNumber);
          const groupLabel = cleanLabel(group.label);
          if (!groupLabel) errors.push('Custom ribbon group names must contain 1 to 40 safe characters.');
          if (!Array.isArray(group.commands) || group.commands.length > MAX_COMMANDS_PER_GROUP) {
            errors.push('A custom ribbon group contains too many commands.');
            continue;
          }
          const commands = [];
          for (const commandId of group.commands) {
            if (typeof commandId !== 'string' || !COMMAND_IDS.has(commandId)) {
              errors.push('A custom ribbon group contains an unsupported command ID.');
              continue;
            }
            if (commands.includes(commandId)) {
              errors.push('A command cannot appear twice in the same custom group.');
              continue;
            }
            commands.push(commandId);
          }
          if (groupLabel) cleanGroups.push({ id: group.id, label: groupLabel, commands });
        }
        settings.tabs.push({
          id: tab.id,
          label,
          builtIn: false,
          visible: tab.visible === true,
          groups: cleanGroups
        });
      }
    }

    if (seenBuiltins.size !== BUILTIN_TABS.length) errors.push('All seven built-in Pages tabs must remain in the settings.');
    if (!settings.tabs.some(tab => tab.id === 'home' && tab.visible)) errors.push('At least the Home tab must remain visible.');
    if (candidate.nextId <= highestGeneratedId) errors.push('The ribbon settings ID counter must be higher than existing custom IDs.');
    return { ok: errors.length === 0, errors, settings: errors.length === 0 ? settings : defaults };
  }

  function normaliseSettings(candidate) {
    return validateSettings(candidate).settings;
  }

  function getVisibleTabs(candidate) {
    return normaliseSettings(candidate).tabs.filter(tab => tab.visible).map(tab => tab.id);
  }

  function getTab(candidate, tabId) {
    const tab = normaliseSettings(candidate).tabs.find(item => item.id === tabId);
    return tab ? clone(tab) : null;
  }

  function getGroupsForTab(candidate, tabId) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId);
    if (!tab) return [];
    if (tab.builtIn) {
      return (BUILTIN_GROUPS[tabId] || []).map(group => ({...group, builtIn: true, commands: []}));
    }
    return clone(tab.groups);
  }

  function nextId(settings, type) {
    return type + '-' + settings.nextId;
  }

  function setTabVisibility(candidate, tabId, visible) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId);
    if (!tab || typeof visible !== 'boolean' || (tabId === 'home' && !visible)) {
      return { ok: false, reason: 'protected-or-unknown-tab', settings };
    }
    tab.visible = visible;
    return { ok: true, settings };
  }

  function moveTab(candidate, tabId, direction) {
    const settings = normaliseSettings(candidate);
    if (!Number.isInteger(direction) || Math.abs(direction) !== 1) return settings;
    const index = settings.tabs.findIndex(tab => tab.id === tabId);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= settings.tabs.length) return settings;
    [settings.tabs[index], settings.tabs[destination]] = [settings.tabs[destination], settings.tabs[index]];
    return settings;
  }

  function createCustomTab(candidate, labelValue) {
    const settings = normaliseSettings(candidate);
    const label = cleanLabel(labelValue);
    if (!label) return { ok: false, reason: 'invalid-label', settings };
    if (settings.tabs.filter(tab => !tab.builtIn).length >= MAX_CUSTOM_TABS) {
      return { ok: false, reason: 'limit', settings };
    }
    if (labelAlreadyUsed(settings.tabs, label)) return { ok: false, reason: 'duplicate-label', settings };
    const tabId = nextId(settings, 'custom-tab');
    settings.nextId++;
    settings.tabs.push({ id: tabId, label, builtIn: false, visible: true, groups: [] });
    return { ok: true, settings, tabId };
  }

  function renameCustomTab(candidate, tabId, labelValue) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const label = cleanLabel(labelValue);
    if (!tab || !label) return { ok: false, reason: 'invalid-tab-or-label', settings };
    if (labelAlreadyUsed(settings.tabs, label, tabId)) return { ok: false, reason: 'duplicate-label', settings };
    tab.label = label;
    return { ok: true, settings };
  }

  function removeCustomTab(candidate, tabId) {
    const settings = normaliseSettings(candidate);
    const index = settings.tabs.findIndex(tab => tab.id === tabId && !tab.builtIn);
    if (index < 0) return { ok: false, reason: 'built-in-or-unknown-tab', settings };
    settings.tabs.splice(index, 1);
    return { ok: true, settings };
  }

  function createCustomGroup(candidate, tabId, labelValue) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const label = cleanLabel(labelValue);
    if (!tab || !label) return { ok: false, reason: 'custom-tab-and-valid-label-required', settings };
    if (tab.groups.length >= MAX_GROUPS_PER_TAB) return { ok: false, reason: 'limit', settings };
    if (tab.groups.some(group => group.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      return { ok: false, reason: 'duplicate-label', settings };
    }
    const groupId = nextId(settings, 'custom-group');
    settings.nextId++;
    tab.groups.push({ id: groupId, label, commands: [] });
    return { ok: true, settings, groupId };
  }

  function renameCustomGroup(candidate, tabId, groupId, labelValue) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const group = tab?.groups.find(item => item.id === groupId);
    const label = cleanLabel(labelValue);
    if (!group || !label) return { ok: false, reason: 'invalid-group-or-label', settings };
    if (tab.groups.some(item => item.id !== groupId && item.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      return { ok: false, reason: 'duplicate-label', settings };
    }
    group.label = label;
    return { ok: true, settings };
  }

  function removeCustomGroup(candidate, tabId, groupId) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const index = tab?.groups.findIndex(item => item.id === groupId) ?? -1;
    if (!tab || index < 0) return { ok: false, reason: 'unknown-group', settings };
    tab.groups.splice(index, 1);
    return { ok: true, settings };
  }

  function moveGroup(candidate, tabId, groupId, direction) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    if (!tab || !Number.isInteger(direction) || Math.abs(direction) !== 1) return settings;
    const index = tab.groups.findIndex(item => item.id === groupId);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= tab.groups.length) return settings;
    [tab.groups[index], tab.groups[destination]] = [tab.groups[destination], tab.groups[index]];
    return settings;
  }

  function addCommandToGroup(candidate, tabId, groupId, commandId) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const group = tab?.groups.find(item => item.id === groupId);
    if (!group) return { ok: false, reason: 'unknown-group', settings };
    if (!COMMAND_IDS.has(commandId)) return { ok: false, reason: 'unsupported-command', settings };
    if (group.commands.includes(commandId)) return { ok: false, reason: 'duplicate-command', settings };
    if (group.commands.length >= MAX_COMMANDS_PER_GROUP) return { ok: false, reason: 'limit', settings };
    group.commands.push(commandId);
    return { ok: true, settings };
  }

  function removeCommandFromGroup(candidate, tabId, groupId, commandId) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const group = tab?.groups.find(item => item.id === groupId);
    if (!group) return { ok: false, reason: 'unknown-group', settings };
    const index = group.commands.indexOf(commandId);
    if (index < 0) return { ok: false, reason: 'unknown-command', settings };
    group.commands.splice(index, 1);
    return { ok: true, settings };
  }

  function moveCommandInGroup(candidate, tabId, groupId, commandId, direction) {
    const settings = normaliseSettings(candidate);
    const tab = settings.tabs.find(item => item.id === tabId && !item.builtIn);
    const group = tab?.groups.find(item => item.id === groupId);
    if (!group || !Number.isInteger(direction) || Math.abs(direction) !== 1) return settings;
    const index = group.commands.indexOf(commandId);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= group.commands.length) return settings;
    [group.commands[index], group.commands[destination]] = [group.commands[destination], group.commands[index]];
    return settings;
  }

  return Object.freeze({
    SCHEMA_VERSION,
    MAX_CUSTOM_TABS,
    MAX_GROUPS_PER_TAB,
    MAX_COMMANDS_PER_GROUP,
    BUILTIN_TABS,
    BUILTIN_GROUPS,
    COMMANDS,
    getDefaultSettings,
    validateSettings,
    normaliseSettings,
    getVisibleTabs,
    getTab,
    getGroupsForTab,
    setTabVisibility,
    moveTab,
    createCustomTab,
    renameCustomTab,
    removeCustomTab,
    createCustomGroup,
    renameCustomGroup,
    removeCustomGroup,
    moveGroup,
    addCommandToGroup,
    removeCommandFromGroup,
    moveCommandInGroup
  });
});
