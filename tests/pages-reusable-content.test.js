'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const reusable = require('../src/pages-reusable-content');

const paragraph = (text, extra = {}) => ({
  type: 'paragraph',
  alignment: 'left',
  runs: [{ text, marks: { bold: true }, ...extra }]
});

test('validates a reusable paragraph with supported formatting and safe links', () => {
  const entries = reusable.createEntry([], {
    name: 'Email opening',
    category: 'Business',
    description: 'A polite email opening',
    blocks: [{
      type: 'paragraph',
      alignment: 'left',
      runs: [
        { text: 'Hello ', marks: { bold: true, color: '#123456' } },
        { text: 'there', marks: { italic: true }, link: 'https://example.test/contact' }
      ]
    }]
  });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Email opening');
  assert.equal(entries[0].blocks[0].runs[1].link, 'https://example.test/contact');
});

test('preserves supported text-and-image content and accessible image descriptions', () => {
  const entries = reusable.createEntry([], {
    name: 'Logo block',
    category: 'General',
    description: 'A small local image with alternative text',
    blocks: [
      paragraph('Brightdesk'),
      {
        type: 'image',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        alt: 'Brightdesk mark',
        caption: 'Company mark'
      }
    ]
  });

  assert.equal(entries[0].blocks[1].alt, 'Brightdesk mark');
  assert.equal(entries[0].blocks[1].caption, 'Company mark');
});

test('rejects unsafe links, SVG data, missing image descriptions and executable properties', () => {
  assert.throws(() => reusable.createEntry([], {
    name: 'Unsafe link',
    blocks: [{
      type: 'paragraph',
      runs: [{ text: 'Open', link: 'javascript:alert(1)' }]
    }]
  }), /link/i);

  assert.throws(() => reusable.createEntry([], {
    name: 'SVG image',
    blocks: [{ type: 'image', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=', alt: 'Graphic' }]
  }), /image/i);

  assert.throws(() => reusable.createEntry([], {
    name: 'Unlabelled image',
    blocks: [{ type: 'image', dataUrl: 'data:image/png;base64,iVBORw0KGgo=', alt: '  ' }]
  }), /alt|description/i);

  assert.throws(() => reusable.createEntry([], {
    name: 'Executable content',
    blocks: [{
      type: 'paragraph',
      runs: [{ text: 'Hello', marks: { bold: true, onClick: 'run()' } }]
    }]
  }), /format|property|mark/i);
});

test('creates, renames, updates and deletes reusable entries without changing stable IDs', () => {
  const created = reusable.createEntry([], {
    name: 'Meeting agenda',
    category: 'Business',
    description: 'A short agenda',
    blocks: [paragraph('Welcome')]
  });
  const id = created[0].id;
  assert.match(id, /^reusable-/);

  const updated = reusable.updateEntry(created, id, {
    name: 'Weekly meeting agenda',
    description: 'An updated agenda'
  });
  assert.equal(updated[0].id, id);
  assert.equal(updated[0].name, 'Weekly meeting agenda');
  assert.equal(updated[0].description, 'An updated agenda');

  const replaced = reusable.updateEntry(updated, id, { blocks: [paragraph('New opening')] });
  assert.equal(replaced[0].blocks[0].runs[0].text, 'New opening');
  assert.deepEqual(reusable.deleteEntry(replaced, id), []);
});

test('rejects duplicate names and invalid updates without altering the source entries', () => {
  const entries = reusable.createEntry([], {
    name: 'Follow up',
    category: 'Business',
    blocks: [paragraph('Thanks')]
  });
  const snapshot = JSON.stringify(entries);

  assert.throws(() => reusable.createEntry(entries, {
    name: ' follow UP ',
    category: 'Personal',
    blocks: [paragraph('Different')]
  }), /already exists/i);
  assert.throws(() => reusable.updateEntry(entries, entries[0].id, {
    name: '   '
  }), /name/i);
  assert.equal(JSON.stringify(entries), snapshot);
});

test('searches reusable entries by name, category, description, text and image alternative text', () => {
  const entries = reusable.createEntry([], {
    name: 'Project update',
    category: 'Reports',
    description: 'Weekly status summary',
    blocks: [
      paragraph('Milestones are on track'),
      {
        type: 'image',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        alt: 'Delivery timeline'
      }
    ]
  });

  assert.equal(reusable.searchEntries(entries, 'project').length, 1);
  assert.equal(reusable.searchEntries(entries, 'weekly status').length, 1);
  assert.equal(reusable.searchEntries(entries, 'milestones').length, 1);
  assert.equal(reusable.searchEntries(entries, 'delivery timeline').length, 1);
  assert.equal(reusable.searchEntries(entries, '', 'Reports').length, 1);
  assert.equal(reusable.searchEntries(entries, '', 'Letters').length, 0);
});

test('exports and imports a versioned local collection without losing supported content', () => {
  const entries = reusable.createEntry([], {
    name: 'Linked note',
    category: 'Personal',
    description: 'A note with a link',
    blocks: [{
      type: 'paragraph',
      alignment: 'center',
      runs: [{ text: 'Contact', marks: { underline: true }, link: 'mailto:hello@example.test' }]
    }]
  });

  const exported = reusable.exportEntries(entries);
  const imported = reusable.importEntries(exported);
  assert.deepEqual(imported, entries);
});

test('rejects unsupported collection versions, duplicate IDs and malformed imports', () => {
  assert.throws(() => reusable.importEntries('not json'), /JSON|import/i);
  assert.throws(() => reusable.importEntries(JSON.stringify({ schemaVersion: 2, entries: [] })), /version/i);
  assert.throws(() => reusable.importEntries(JSON.stringify({
    schemaVersion: 1,
    entries: [
      { id: 'reusable-one', name: 'One', category: 'General', description: '', blocks: [paragraph('A')] },
      { id: 'reusable-one', name: 'Two', category: 'General', description: '', blocks: [paragraph('B')] }
    ]
  })), /duplicate|unique/i);
});

test('enforces entry, block, text, image and import size limits', () => {
  const tooManyBlocks = Array.from({ length: reusable.MAX_BLOCKS + 1 }, (_, index) => paragraph('Block ' + index));
  assert.throws(() => reusable.createEntry([], { name: 'Too many blocks', blocks: tooManyBlocks }), /block limit/i);

  assert.throws(() => reusable.createEntry([], {
    name: 'Too much text',
    blocks: [paragraph('x'.repeat(reusable.MAX_TEXT_LENGTH + 1))]
  }), /text limit/i);

  const encodedLength = Math.ceil(((reusable.MAX_IMAGE_BYTES + 1) * 4 / 3) / 4) * 4;
  const largeImage = 'A'.repeat(encodedLength);
  assert.throws(() => reusable.createEntry([], {
    name: 'Large image',
    blocks: [{ type: 'image', dataUrl: 'data:image/png;base64,' + largeImage, alt: 'Large image' }]
  }), /image size/i);

  assert.throws(() => reusable.importEntries(' '.repeat(reusable.MAX_IMPORT_BYTES + 1)), /size limit/i);
});

test('caps collection size and normalises malformed stored data safely', () => {
  let entries = [];
  for (let index = 1; index <= reusable.MAX_ENTRIES; index++) {
    entries = reusable.createEntry(entries, {
      name: 'Reusable ' + index,
      category: 'General',
      blocks: [paragraph('Content ' + index)]
    });
  }
  assert.equal(entries.length, reusable.MAX_ENTRIES);
  assert.throws(() => reusable.createEntry(entries, {
    name: 'One too many',
    category: 'General',
    blocks: [paragraph('Overflow')]
  }), /entry limit/i);

  assert.deepEqual(reusable.normaliseEntries(null), []);
  assert.deepEqual(reusable.normaliseEntries([{ id: '../unsafe', name: 'Bad', blocks: [] }]), []);
});
