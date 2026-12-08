'use strict';

(function attachPagesKeyboardShortcuts(root, factory) {
  const shortcuts = factory();
  if (typeof module === 'object' && module.exports) module.exports = shortcuts;
  if (root) root.BrightdeskPagesKeyboardShortcuts = shortcuts;
})(typeof globalThis === 'object' ? globalThis : this, function createPagesKeyboardShortcuts() {
const SCHEMA_VERSION = 1;
const KEY_CODE_PATTERN = /^(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-2])|Enter|Escape|Tab|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|IntlBackslash)$/;
const MODIFIER_ORDER = ['Ctrl', 'Meta', 'Alt', 'Shift'];

const COMMANDS = Object.freeze([
  { id: 'save', label: 'Save', description: 'Save the current document on this device.', category: 'File' },
  { id: 'new-document', label: 'New document', description: 'Create a new blank Pages document.', category: 'File' },
  { id: 'open-document', label: 'Open document', description: 'Choose a document to open.', category: 'File' },
  { id: 'print', label: 'Print', description: 'Open Print Backstage for the current document.', category: 'File' },
  { id: 'open-file-backstage', label: 'Open File backstage', description: 'Open the File workspace without changing the document.', category: 'File' },
  { id: 'find', label: 'Find', description: 'Find text in the current document.', category: 'Editing' },
  { id: 'replace', label: 'Find and Replace', description: 'Find and replace text in the current document.', category: 'Editing' },
  { id: 'bold', label: 'Bold', description: 'Apply or remove bold formatting from the current selection.', category: 'Formatting' },
  { id: 'italic', label: 'Italic', description: 'Apply or remove italic formatting from the current selection.', category: 'Formatting' },
  { id: 'underline', label: 'Underline', description: 'Apply or remove underline formatting from the current selection.', category: 'Formatting' },
  { id: 'undo', label: 'Undo', description: 'Undo the last document edit.', category: 'Editing' },
  { id: 'redo', label: 'Redo', description: 'Redo the last undone document edit.', category: 'Editing' },
  { id: 'insert-page-break', label: 'Insert page break', description: 'Insert a page break at the current document cursor.', category: 'Insert' },
  { id: 'open-command-search', label: 'Search commands', description: 'Search the Pages command catalogue.', category: 'Navigation' },
  { id: 'toggle-ribbon', label: 'Collapse or expand ribbon', description: 'Show or hide the ribbon command area.', category: 'Navigation' }
]);

const COMMAND_IDS = new Set(COMMANDS.map(command => command.id));

function cloneSettings(value) {
  return {
    schemaVersion: SCHEMA_VERSION,
    assignments: Object.fromEntries(Object.entries(value.assignments || {}).map(([id, shortcuts]) => [id, [...shortcuts]]))
  };
}

function normalisePlatform(platform) {
  return String(platform || '').toLowerCase().startsWith('darwin') || platform === 'mac' || platform === 'macos'
    ? 'darwin'
    : String(platform || '').toLowerCase().startsWith('linux') ? 'linux' : 'win32';
}

function canonicaliseShortcut(value) {
  if (typeof value !== 'string' || value.length > 80) return null;
  const tokens = value.split('+').map(token => token.trim());
  if (tokens.length < 2 || tokens.some(token => !token)) return null;
  const key = tokens[tokens.length - 1];
  if (!KEY_CODE_PATTERN.test(key)) return null;
  const modifiers = tokens.slice(0, -1);
  if (modifiers.some(modifier => !MODIFIER_ORDER.slice(0, 3).includes(modifier) && modifier !== 'Shift')) return null;
  if (new Set(modifiers).size !== modifiers.length) return null;
  if (!modifiers.some(modifier => ['Ctrl', 'Meta', 'Alt'].includes(modifier))) return null;
  if (modifiers.includes('Ctrl') && modifiers.includes('Meta')) return null;
  // Ctrl+Alt is deliberately excluded because many international keyboard layouts
  // expose AltGr as that combination. A shortcut must never steal ordinary text input.
  if (modifiers.includes('Ctrl') && modifiers.includes('Alt')) return null;
  const ordered = MODIFIER_ORDER.filter(modifier => modifiers.includes(modifier));
  return [...ordered, key].join('+');
}

function getReservedReason(shortcut, platform) {
  const os = normalisePlatform(platform);
  const reserved = new Map();
  const primary = os === 'darwin' ? 'Meta' : 'Ctrl';
  reserved.set(primary + '+KeyC', 'Copy is an essential editing shortcut and cannot be reassigned.');
  reserved.set(primary + '+KeyX', 'Cut is an essential editing shortcut and cannot be reassigned.');
  reserved.set(primary + '+KeyV', 'Paste is an essential editing shortcut and cannot be reassigned.');
  reserved.set(primary + '+KeyA', 'Select All is an essential editing shortcut and cannot be reassigned.');
  if (os === 'darwin') {
    reserved.set('Meta+KeyQ', 'Command-Q is reserved by macOS to quit the application.');
    reserved.set('Meta+KeyH', 'Command-H is reserved by macOS to hide the application.');
    reserved.set('Meta+Space', 'Command-Space is reserved by macOS search.');
    reserved.set('Meta+Tab', 'Command-Tab is reserved by macOS application switching.');
    reserved.set('Meta+Alt+Escape', 'Command-Option-Escape is reserved by macOS Force Quit.');
    reserved.set('Meta+Shift+Digit3', 'Command-Shift-3 is reserved by macOS screenshots.');
    reserved.set('Meta+Shift+Digit4', 'Command-Shift-4 is reserved by macOS screenshots.');
    reserved.set('Meta+Shift+Digit5', 'Command-Shift-5 is reserved by macOS screenshot and recording controls.');
    reserved.set('Ctrl+F2', 'Control-F2 is reserved by macOS menu navigation.');
    reserved.set('Alt+Space', 'Option-Space is reserved for system text input.');
  } else {
    reserved.set('Alt+F4', 'Alt-F4 is reserved by the operating system to close the window.');
    reserved.set('Alt+Tab', 'Alt-Tab is reserved by the operating system for application switching.');
    reserved.set('Alt+Space', 'Alt-Space is reserved by the operating system for the window menu.');
    reserved.set('Ctrl+Escape', 'Ctrl-Escape is reserved by the operating system.');
    if (shortcut.split('+').includes('Meta')) {
      return 'The Windows/Super key is controlled by the operating system or desktop environment and cannot be assigned.';
    }
  }
  return reserved.get(shortcut) || null;
}

function getDefaultSettings(platform) {
  const os = normalisePlatform(platform);
  const primary = os === 'darwin' ? 'Meta' : 'Ctrl';
  const assignments = {
    save: [primary + '+KeyS'],
    'new-document': [primary + '+KeyN'],
    'open-document': [primary + '+KeyO'],
    print: [primary + '+KeyP'],
    find: [primary + '+KeyF'],
    replace: [os === 'darwin' ? 'Meta+Shift+KeyF' : 'Ctrl+KeyH'],
    bold: [primary + '+KeyB'],
    italic: [primary + '+KeyI'],
    underline: [primary + '+KeyU'],
    undo: [primary + '+KeyZ'],
    redo: [os === 'darwin' ? 'Meta+Shift+KeyZ' : 'Ctrl+KeyY'],
    'insert-page-break': [primary + '+Enter'],
    'open-file-backstage': [os === 'darwin' ? 'Meta+Alt+KeyF' : 'Alt+KeyF'],
    'open-command-search': [os === 'darwin' ? 'Meta+Alt+KeyQ' : 'Alt+KeyQ'],
    'toggle-ribbon': ['Ctrl+F1']
  };
  return { schemaVersion: SCHEMA_VERSION, assignments };
}

function validateSettings(candidate, platform) {
  const defaults = getDefaultSettings(platform);
  const errors = [];
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, errors: ['Settings must be a JSON object.'], settings: defaults };
  }
  if (candidate.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, errors: ['This shortcut settings version is not supported.'], settings: defaults };
  }
  if (!candidate.assignments || typeof candidate.assignments !== 'object' || Array.isArray(candidate.assignments)) {
    return { ok: false, errors: ['Shortcut assignments must be an object.'], settings: defaults };
  }
  const unknown = Object.keys(candidate.assignments).filter(id => !COMMAND_IDS.has(id));
  if (unknown.length) errors.push('Unknown command IDs: ' + unknown.join(', '));

  const settings = cloneSettings(defaults);
  for (const command of COMMANDS) {
    if (!Object.prototype.hasOwnProperty.call(candidate.assignments, command.id)) continue;
    const input = candidate.assignments[command.id];
    if (!Array.isArray(input) || input.length > 3) {
      errors.push(command.label + ' must have zero to three shortcut assignments.');
      continue;
    }
    const parsed = [];
    for (const entry of input) {
      const shortcut = canonicaliseShortcut(entry);
      if (!shortcut) {
        errors.push(command.label + ' contains an invalid shortcut.');
        continue;
      }
      const reservedReason = getReservedReason(shortcut, platform);
      if (reservedReason) {
        errors.push(command.label + ': ' + reservedReason);
        continue;
      }
      if (parsed.includes(shortcut)) {
        errors.push(command.label + ' contains the same shortcut more than once.');
        continue;
      }
      parsed.push(shortcut);
    }
    settings.assignments[command.id] = parsed;
  }

  const owners = new Map();
  for (const command of COMMANDS) {
    for (const shortcut of settings.assignments[command.id] || []) {
      if (owners.has(shortcut)) {
        errors.push(shortcut + ' is assigned to both ' + owners.get(shortcut) + ' and ' + command.label + '.');
      } else {
        owners.set(shortcut, command.label);
      }
    }
  }
  return { ok: errors.length === 0, errors, settings: errors.length === 0 ? settings : defaults };
}

function normaliseSettings(candidate, platform) {
  return validateSettings(candidate, platform).settings;
}

function getShortcutFromEvent(event, platform) {
  if (!event || event.isComposing === true || event.keyCode === 229 || event.altGraphKey === true
    || (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph'))) return null;
  const code = String(event.code || '');
  if (!KEY_CODE_PATTERN.test(code)) return null;
  const modifiers = [];
  if (event.ctrlKey === true) modifiers.push('Ctrl');
  if (event.metaKey === true) modifiers.push('Meta');
  if (event.altKey === true) modifiers.push('Alt');
  if (event.shiftKey === true) modifiers.push('Shift');
  return canonicaliseShortcut([...MODIFIER_ORDER.filter(modifier => modifiers.includes(modifier)), code].join('+'));
}

function findCommandByShortcut(settings, shortcut, platform) {
  const canonical = canonicaliseShortcut(shortcut);
  if (!canonical) return null;
  const normalised = normaliseSettings(settings, platform);
  for (const command of COMMANDS) {
    if (normalised.assignments[command.id].includes(canonical)) return command.id;
  }
  return null;
}

function resolveShortcutCommand(settings, event, platform) {
  return findCommandByShortcut(settings, getShortcutFromEvent(event, platform), platform);
}

function assignShortcut(settings, commandId, shortcutValue, options = {}) {
  const platform = options.platform || 'win32';
  if (!COMMAND_IDS.has(commandId)) return { ok: false, reason: 'unknown-command', settings: normaliseSettings(settings, platform) };
  const shortcut = canonicaliseShortcut(shortcutValue);
  if (!shortcut) return { ok: false, reason: 'invalid', settings: normaliseSettings(settings, platform) };
  const reservedReason = getReservedReason(shortcut, platform);
  if (reservedReason) return { ok: false, reason: 'reserved', message: reservedReason, settings: normaliseSettings(settings, platform) };
  const current = normaliseSettings(settings, platform);
  const conflicts = COMMANDS.filter(command => command.id !== commandId
    && current.assignments[command.id].includes(shortcut)).map(command => command.id);
  if (conflicts.length && options.replaceConflict !== true) {
    return { ok: false, reason: 'conflict', conflicts, settings: current };
  }
  const next = cloneSettings(current);
  for (const conflict of conflicts) {
    next.assignments[conflict] = next.assignments[conflict].filter(value => value !== shortcut);
  }
  if (!next.assignments[commandId].includes(shortcut)) {
    if (next.assignments[commandId].length >= 3) {
      return { ok: false, reason: 'limit', settings: current };
    }
    next.assignments[commandId].push(shortcut);
  }
  return { ok: true, settings: next, conflicts };
}

function removeShortcut(settings, commandId, shortcutValue, platform) {
  const current = normaliseSettings(settings, platform);
  if (!COMMAND_IDS.has(commandId)) return current;
  const next = cloneSettings(current);
  if (shortcutValue === undefined || shortcutValue === null) {
    next.assignments[commandId] = [];
  } else {
    const shortcut = canonicaliseShortcut(shortcutValue);
    next.assignments[commandId] = next.assignments[commandId].filter(value => value !== shortcut);
  }
  return next;
}

function resetCommand(settings, commandId, platform) {
  const current = normaliseSettings(settings, platform);
  if (!COMMAND_IDS.has(commandId)) return current;
  current.assignments[commandId] = [...getDefaultSettings(platform).assignments[commandId]];
  return current;
}

function resetAll(_settings, platform) {
  return getDefaultSettings(platform);
}

function formatShortcut(shortcutValue, platform) {
  const shortcut = canonicaliseShortcut(shortcutValue);
  if (!shortcut) return '';
  return shortcut.split('+').map(token => {
    if (token === 'Meta') return normalisePlatform(platform) === 'darwin' ? '⌘' : 'Meta';
    if (token === 'Ctrl') return 'Ctrl';
    if (token === 'Alt') return normalisePlatform(platform) === 'darwin' ? 'Option' : 'Alt';
    if (token === 'Shift') return 'Shift';
    if (token.startsWith('Key')) return token.slice(3);
    if (token.startsWith('Digit')) return token.slice(5);
    if (token === 'Space') return 'Space';
    return token;
  }).join(' + ');
}

return Object.freeze({
  SCHEMA_VERSION,
  COMMANDS,
  canonicaliseShortcut,
  getDefaultSettings,
  validateSettings,
  normaliseSettings,
  getShortcutFromEvent,
  findCommandByShortcut,
  resolveShortcutCommand,
  assignShortcut,
  removeShortcut,
  resetCommand,
  resetAll,
  formatShortcut,
  getReservedReason
});
});
