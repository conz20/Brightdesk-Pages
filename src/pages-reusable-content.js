'use strict';

const SCHEMA_VERSION = 1;
const MAX_ENTRIES = 100;
const MAX_BLOCKS = 40;
const MAX_RUNS_PER_BLOCK = 100;
const MAX_NAME_LENGTH = 60;
const MAX_CATEGORY_LENGTH = 40;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_TEXT_LENGTH = 10000;
const MAX_ALT_LENGTH = 200;
const MAX_CAPTION_LENGTH = 300;
const MAX_IMAGE_BYTES = 256 * 1024;
const MAX_ENTRY_BYTES = 512 * 1024;
const MAX_TOTAL_BYTES = 3 * 1024 * 1024;
const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const ID_PATTERN = /^reusable-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOUR_PATTERN = /^#[0-9a-f]{6}$/i;
const FONT_FAMILIES = new Set(['Aptos', 'Arial', 'Calibri', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana']);
const ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);
const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const ENTRY_KEYS = new Set(['id', 'name', 'category', 'description', 'blocks']);
const PARAGRAPH_KEYS = new Set(['type', 'alignment', 'runs']);
const IMAGE_KEYS = new Set(['type', 'dataUrl', 'alt', 'caption']);
const RUN_KEYS = new Set(['text', 'marks', 'link']);
const MARK_KEYS = new Set(['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'fontFamily', 'fontSize', 'color', 'highlight']);
const COLLECTION_KEYS = new Set(['schemaVersion', 'entries']);

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertKnownKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw new Error('Unsupported ' + label + ' property: ' + key + '.');
  }
}

function cleanLabel(value, limit, label, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new Error(label + ' must be text.');
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
  if (required && !clean) throw new Error('Enter a ' + label.toLowerCase() + '.');
  return clean;
}

function cleanRunText(value) {
  if (typeof value !== 'string') throw new Error('Reusable content text must be a string.');
  const clean = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (clean.length > MAX_TEXT_LENGTH) throw new Error('Reusable content text exceeds the ' + MAX_TEXT_LENGTH + '-character text limit.');
  return clean;
}

function cleanMarks(value) {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) throw new Error('Reusable text formatting must be an object.');
  assertKnownKeys(value, MARK_KEYS, 'formatting');
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript'].includes(key)) {
      if (typeof item !== 'boolean') throw new Error('Reusable text formatting ' + key + ' must be true or false.');
      result[key] = item;
    } else if (key === 'fontFamily' && FONT_FAMILIES.has(item)) {
      result.fontFamily = item;
    } else if (key === 'fontSize' && Number.isInteger(item) && item >= 8 && item <= 72) {
      result.fontSize = item;
    } else if ((key === 'color' || key === 'highlight') && typeof item === 'string' && COLOUR_PATTERN.test(item)) {
      result[key] = item.toLowerCase();
    } else {
      throw new Error('Unsupported reusable text formatting value: ' + key + '.');
    }
  }
  return result;
}

function isSafeLink(value) {
  if (typeof value !== 'string' || !value || /[\u0000-\u0020\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return Boolean(url.hostname) && !url.username && !url.password;
    }
    if (url.protocol === 'mailto:') return /^mailto:[^?]+(?:\?.*)?$/i.test(value);
    if (url.protocol === 'tel:') return /^tel:\+?[0-9().-]+$/i.test(value);
    return false;
  } catch {
    return false;
  }
}

function cleanRun(value) {
  if (!isRecord(value)) throw new Error('Reusable text runs must be objects.');
  assertKnownKeys(value, RUN_KEYS, 'text run');
  const run = { text: cleanRunText(value.text) };
  const marks = cleanMarks(value.marks);
  if (Object.keys(marks).length) run.marks = marks;
  if (value.link !== undefined) {
    if (!isSafeLink(value.link)) throw new Error('Reusable content contains an unsupported or unsafe link.');
    run.link = value.link;
  }
  return run;
}

function cleanParagraph(value) {
  assertKnownKeys(value, PARAGRAPH_KEYS, 'paragraph');
  const alignment = value.alignment === undefined ? 'left' : value.alignment;
  if (!ALIGNMENTS.has(alignment)) throw new Error('Reusable paragraph alignment is not supported.');
  if (!Array.isArray(value.runs) || value.runs.length > MAX_RUNS_PER_BLOCK) {
    throw new Error('Each reusable paragraph must contain no more than ' + MAX_RUNS_PER_BLOCK + ' text runs.');
  }
  return {
    type: 'paragraph',
    alignment,
    runs: value.runs.map(cleanRun)
  };
}

function base64ByteLength(value) {
  if (!value || value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Reusable image data must be valid base64.');
  }
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}

function cleanImage(value) {
  assertKnownKeys(value, IMAGE_KEYS, 'image');
  if (typeof value.dataUrl !== 'string') throw new Error('Reusable image data is missing.');
  const match = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(value.dataUrl);
  if (!match || !IMAGE_MIME_TYPES.has(match[1].toLowerCase())) {
    throw new Error('Only local PNG, JPEG, GIF and WebP reusable images are supported.');
  }
  const imageBytes = base64ByteLength(match[2]);
  if (imageBytes > MAX_IMAGE_BYTES) throw new Error('Reusable image exceeds the ' + MAX_IMAGE_BYTES + '-byte image size limit.');
  const alt = cleanLabel(value.alt, MAX_ALT_LENGTH, 'Image alternative text', true);
  const caption = cleanLabel(value.caption, MAX_CAPTION_LENGTH, 'Image caption');
  return {
    type: 'image',
    dataUrl: 'data:' + match[1].toLowerCase() + ';base64,' + match[2],
    alt,
    ...(caption ? { caption } : {})
  };
}

function cleanBlocks(value) {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Add at least one reusable content block.');
  if (value.length > MAX_BLOCKS) throw new Error('Reusable content exceeds the ' + MAX_BLOCKS + '-block block limit.');
  return value.map(block => {
    if (!isRecord(block)) throw new Error('Reusable content blocks must be objects.');
    if (block.type === 'paragraph') return cleanParagraph(block);
    if (block.type === 'image') return cleanImage(block);
    throw new Error('Only paragraph and local image reusable content blocks are supported.');
  });
}

function byteLength(value) {
  return new TextEncoder().encode(value).byteLength;
}

function ensureEntrySize(entry) {
  if (byteLength(JSON.stringify(entry)) > MAX_ENTRY_BYTES) {
    throw new Error('Reusable content exceeds the ' + MAX_ENTRY_BYTES + '-byte entry size limit.');
  }
}

function normaliseEntry(value) {
  if (!isRecord(value)) throw new Error('Reusable content entries must be objects.');
  assertKnownKeys(value, ENTRY_KEYS, 'entry');
  const id = typeof value.id === 'string' ? value.id : '';
  if (!ID_PATTERN.test(id)) throw new Error('Reusable content entry ID is invalid.');
  const name = cleanLabel(value.name, MAX_NAME_LENGTH, 'Name', true);
  const category = cleanLabel(value.category === undefined ? 'General' : value.category, MAX_CATEGORY_LENGTH, 'Category', true);
  const description = cleanLabel(value.description, MAX_DESCRIPTION_LENGTH, 'Description');
  const entry = { id, name, category, description, blocks: cleanBlocks(value.blocks) };
  ensureEntrySize(entry);
  return entry;
}

function normaliseEntries(input) {
  if (!Array.isArray(input)) return [];
  const entries = [];
  const ids = new Set();
  const names = new Set();
  let totalBytes = 0;
  for (const candidate of input.slice(0, MAX_ENTRIES)) {
    try {
      const entry = normaliseEntry(candidate);
      const foldedName = entry.name.toLocaleLowerCase('en-AU');
      const size = byteLength(JSON.stringify(entry));
      if (ids.has(entry.id) || names.has(foldedName) || totalBytes + size > MAX_TOTAL_BYTES) continue;
      ids.add(entry.id);
      names.add(foldedName);
      entries.push(entry);
      totalBytes += size;
    } catch {
      // Ignore invalid or unsafe items from old local storage. Imports use strict validation.
    }
  }
  return entries;
}

function slugify(value) {
  return value.toLocaleLowerCase('en-AU')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36) || 'entry';
}

function assertUnique(entries, entry, exceptId = null) {
  if (entries.some(item => item.id !== exceptId && item.id === entry.id)) {
    throw new Error('A reusable content entry with that ID already exists.');
  }
  const foldedName = entry.name.toLocaleLowerCase('en-AU');
  if (entries.some(item => item.id !== exceptId && item.name.toLocaleLowerCase('en-AU') === foldedName)) {
    throw new Error('A reusable content entry with that name already exists.');
  }
}

function ensureCollectionSize(entries) {
  if (entries.length > MAX_ENTRIES) throw new Error('The reusable content entry limit is ' + MAX_ENTRIES + '.');
  const size = byteLength(JSON.stringify(entries));
  if (size > MAX_TOTAL_BYTES) throw new Error('The reusable content collection exceeds the ' + MAX_TOTAL_BYTES + '-byte storage limit.');
}

function createEntry(input, definition) {
  const entries = normaliseEntries(input);
  if (entries.length >= MAX_ENTRIES) throw new Error('The reusable content entry limit is ' + MAX_ENTRIES + '.');
  if (!isRecord(definition)) throw new Error('Reusable content details must be an object.');
  assertKnownKeys(definition, new Set(['name', 'category', 'description', 'blocks']), 'new entry');
  const name = cleanLabel(definition.name, MAX_NAME_LENGTH, 'Name', true);
  const root = 'reusable-' + slugify(name);
  let id = root;
  let suffix = 2;
  while (entries.some(item => item.id === id)) id = root + '-' + suffix++;
  const entry = normaliseEntry({
    id,
    name,
    category: definition.category === undefined ? 'General' : definition.category,
    description: definition.description === undefined ? '' : definition.description,
    blocks: definition.blocks
  });
  assertUnique(entries, entry);
  const result = [...entries, entry];
  ensureCollectionSize(result);
  return result;
}

function updateEntry(input, id, patch) {
  const entries = normaliseEntries(input);
  const index = entries.findIndex(entry => entry.id === id);
  if (index < 0) throw new Error('Reusable content entry not found.');
  if (!isRecord(patch)) throw new Error('Reusable content changes must be an object.');
  assertKnownKeys(patch, new Set(['name', 'category', 'description', 'blocks']), 'update');
  const current = entries[index];
  const entry = normaliseEntry({
    id: current.id,
    name: Object.hasOwn(patch, 'name') ? patch.name : current.name,
    category: Object.hasOwn(patch, 'category') ? patch.category : current.category,
    description: Object.hasOwn(patch, 'description') ? patch.description : current.description,
    blocks: Object.hasOwn(patch, 'blocks') ? patch.blocks : current.blocks
  });
  assertUnique(entries, entry, id);
  const result = entries.map(item => item.id === id ? entry : item);
  ensureCollectionSize(result);
  return result;
}

function deleteEntry(input, id) {
  return normaliseEntries(input).filter(entry => entry.id !== id);
}

function searchText(entry) {
  const parts = [entry.name, entry.category, entry.description];
  for (const block of entry.blocks) {
    if (block.type === 'image') parts.push(block.alt, block.caption || '');
    else for (const run of block.runs) parts.push(run.text);
  }
  return parts.join(' ').toLocaleLowerCase('en-AU');
}

function searchEntries(input, query = '', category = 'all') {
  const entries = normaliseEntries(input);
  const foldedQuery = typeof query === 'string' ? query.trim().toLocaleLowerCase('en-AU') : '';
  const foldedCategory = typeof category === 'string' ? category.trim().toLocaleLowerCase('en-AU') : 'all';
  return entries.filter(entry => {
    const categoryMatches = !foldedCategory || foldedCategory === 'all'
      || entry.category.toLocaleLowerCase('en-AU') === foldedCategory;
    return categoryMatches && (!foldedQuery || searchText(entry).includes(foldedQuery));
  });
}

function strictEntries(input) {
  if (!Array.isArray(input)) throw new Error('Reusable content entries must be a list.');
  if (input.length > MAX_ENTRIES) throw new Error('The reusable content entry limit is ' + MAX_ENTRIES + '.');
  const entries = input.map(normaliseEntry);
  const ids = new Set();
  const names = new Set();
  for (const entry of entries) {
    const foldedName = entry.name.toLocaleLowerCase('en-AU');
    if (ids.has(entry.id) || names.has(foldedName)) {
      throw new Error('Reusable content entry IDs and names must be unique.');
    }
    ids.add(entry.id);
    names.add(foldedName);
  }
  ensureCollectionSize(entries);
  return entries;
}

function exportEntries(input) {
  const entries = strictEntries(input);
  const result = JSON.stringify({ schemaVersion: SCHEMA_VERSION, entries }, null, 2);
  if (byteLength(result) > MAX_IMPORT_BYTES) throw new Error('Reusable content export exceeds the ' + MAX_IMPORT_BYTES + '-byte size limit.');
  return result;
}

function importEntries(raw) {
  if (typeof raw !== 'string') throw new Error('Reusable content import must be JSON text.');
  if (byteLength(raw) > MAX_IMPORT_BYTES) throw new Error('Reusable content import exceeds the ' + MAX_IMPORT_BYTES + '-byte size limit.');
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('Reusable content import is not valid JSON.');
  }
  if (!isRecord(value)) throw new Error('Reusable content import must be an object.');
  assertKnownKeys(value, COLLECTION_KEYS, 'collection');
  if (value.schemaVersion !== SCHEMA_VERSION) throw new Error('Unsupported reusable content schema version. Expected ' + SCHEMA_VERSION + '.');
  return strictEntries(value.entries);
}

const BrightdeskPagesReusableContent = Object.freeze({
  SCHEMA_VERSION,
  MAX_ENTRIES,
  MAX_BLOCKS,
  MAX_RUNS_PER_BLOCK,
  MAX_TEXT_LENGTH,
  MAX_IMAGE_BYTES,
  MAX_ENTRY_BYTES,
  MAX_TOTAL_BYTES,
  MAX_IMPORT_BYTES,
  normaliseEntries,
  createEntry,
  updateEntry,
  deleteEntry,
  searchEntries,
  exportEntries,
  importEntries
});

if (typeof module !== 'undefined' && module.exports) module.exports = BrightdeskPagesReusableContent;
if (typeof window !== 'undefined') window.BrightdeskPagesReusableContent = BrightdeskPagesReusableContent;
