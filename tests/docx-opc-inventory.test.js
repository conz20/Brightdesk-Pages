'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const JSZip = require('jszip');
const { inspectDocxOpcPackage } = require('../src/docx-opc-inventory');

const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const MAIN_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const RELS_CONTENT_TYPE = 'application/vnd.openxmlformats-package.relationships+xml';

function makeContentTypes({ defaults = [], overrides = [] } = {}) {
  const defaultXml = defaults.map(item =>
    `<Default Extension="${item.extension}" ContentType="${item.contentType}"/>`
  ).join('');
  const overrideXml = overrides.map(item =>
    `<Override PartName="/${item.partName}" ContentType="${item.contentType}"/>`
  ).join('');
  return `<?xml version="1.0"?><Types xmlns="${CONTENT_TYPES_NS}">${defaultXml}${overrideXml}</Types>`;
}

function makeRelationships(items = []) {
  const xml = items.map(item => {
    const mode = item.mode ? ` TargetMode="${item.mode}"` : '';
    return `<Relationship Id="${item.id}" Type="${item.type}" Target="${item.target}"${mode}/>`;
  }).join('');
  return `<?xml version="1.0"?><Relationships xmlns="${RELATIONSHIPS_NS}">${xml}</Relationships>`;
}

async function makePackage({
  contentTypes = makeContentTypes({
    defaults: [
      { extension: 'rels', contentType: RELS_CONTENT_TYPE },
      { extension: 'xml', contentType: 'application/xml' },
      { extension: 'png', contentType: 'image/png' }
    ],
    overrides: [{ partName: 'word/document.xml', contentType: MAIN_CONTENT_TYPE }]
  }),
  parts = {
    '_rels/.rels': makeRelationships([
      { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
    ]),
    'word/document.xml': '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>'
  },
  relationships = {}
} = {}) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypes);
  for (const [name, value] of Object.entries(parts)) zip.file(name, value);
  for (const [name, value] of Object.entries(relationships)) zip.file(name, value);
  return JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
}

test('OPC inventory resolves the main document through the root relationship and indexes all parts', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'custom/main.xml' }
      ]),
      'custom/main.xml': '<w:document/>',
      'custom/_rels/main.xml.rels': makeRelationships([
        { id: 'rIdImage', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', target: 'media/picture.png' }
      ]),
      'custom/media/picture.png': Buffer.from([137, 80, 78, 71]),
      'customXml/item1.xml': '<custom/>'
    },
    contentTypes: makeContentTypes({
      defaults: [
        { extension: 'rels', contentType: RELS_CONTENT_TYPE },
        { extension: 'xml', contentType: 'application/xml' },
        { extension: 'png', contentType: 'image/png' }
      ],
      overrides: [{ partName: 'custom/main.xml', contentType: MAIN_CONTENT_TYPE }]
    })
  });

  const inventory = await inspectDocxOpcPackage(zip);
  const parts = new Map(inventory.parts.map(part => [part.name, part]));
  const rootRelationship = inventory.relationships.find(item => item.sourcePart === '');

  assert.equal(inventory.schemaVersion, 1);
  assert.equal(inventory.mainDocumentPart, 'custom/main.xml');
  assert.equal(inventory.partCount, 5);
  assert.equal(inventory.relationshipCount, 2);
  assert.equal(rootRelationship.targetPart, 'custom/main.xml');
  assert.equal(parts.get('custom/main.xml').contentType, MAIN_CONTENT_TYPE);
  assert.equal(parts.get('custom/media/picture.png').contentType, 'image/png');
  assert.equal(parts.get('customXml/item1.xml').contentType, 'application/xml');
  assert.equal(parts.get('customXml/item1.xml').isOpaqueCandidate, true);
});

test('OPC inventory keeps unknown parts and unknown relationship types in its manifest', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' },
        { id: 'rIdCustom', type: 'urn:brightdesk:test:package-part', target: 'custom/opaque.bin' }
      ]),
      'word/document.xml': '<w:document/>',
      'custom/opaque.bin': Buffer.from([0, 1, 2, 3])
    },
    contentTypes: makeContentTypes({
      defaults: [
        { extension: 'rels', contentType: RELS_CONTENT_TYPE },
        { extension: 'xml', contentType: 'application/xml' },
        { extension: 'bin', contentType: 'application/octet-stream' }
      ],
      overrides: [{ partName: 'word/document.xml', contentType: MAIN_CONTENT_TYPE }]
    })
  });

  const inventory = await inspectDocxOpcPackage(zip);
  const opaque = inventory.parts.find(part => part.name === 'custom/opaque.bin');
  const customRelationship = inventory.relationships.find(item => item.id === 'rIdCustom');

  assert.equal(opaque.isOpaqueCandidate, true);
  assert.equal(opaque.contentType, 'application/octet-stream');
  assert.equal(customRelationship.type, 'urn:brightdesk:test:package-part');
  assert.equal(customRelationship.targetPart, 'custom/opaque.bin');
});

test('OPC inventory records external relationships without resolving or fetching them', async () => {
  const externalTarget = 'https://example.invalid/private/image.png';
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      'word/_rels/document.xml.rels': makeRelationships([
        { id: 'rIdExternal', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', target: externalTarget, mode: 'External' }
      ])
    }
  });

  const inventory = await inspectDocxOpcPackage(zip);
  const external = inventory.relationships.find(item => item.id === 'rIdExternal');

  assert.equal(external.targetMode, 'External');
  assert.equal(external.target, externalTarget);
  assert.equal(external.targetPart, null);
});

test('OPC inventory rejects internal relationships to missing package parts', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      'word/_rels/document.xml.rels': makeRelationships([
        { id: 'rIdMissing', type: 'urn:brightdesk:missing', target: 'media/missing.png' }
      ])
    }
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /internal relationship target does not exist/i);
});

test('OPC inventory rejects duplicate relationship identifiers within one source part', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      'word/_rels/document.xml.rels': makeRelationships([
        { id: 'rIdDuplicate', type: 'urn:brightdesk:first', target: '../customXml/item.xml' },
        { id: 'rIdDuplicate', type: 'urn:brightdesk:second', target: '../customXml/item.xml' }
      ]),
      'customXml/item.xml': '<custom/>'
    },
    contentTypes: makeContentTypes({
      defaults: [
        { extension: 'rels', contentType: RELS_CONTENT_TYPE },
        { extension: 'xml', contentType: 'application/xml' }
      ],
      overrides: [{ partName: 'word/document.xml', contentType: MAIN_CONTENT_TYPE }]
    })
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /duplicate relationship identifier/i);
});

test('OPC inventory rejects a package with no unique root office-document relationship', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'urn:brightdesk:custom', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>'
    }
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /exactly one root office-document relationship/i);
});

test('OPC inventory rejects content-type overrides for missing package parts', async () => {
  const zip = await makePackage({
    contentTypes: makeContentTypes({
      defaults: [
        { extension: 'rels', contentType: RELS_CONTENT_TYPE },
        { extension: 'xml', contentType: 'application/xml' }
      ],
      overrides: [
        { partName: 'word/document.xml', contentType: MAIN_CONTENT_TYPE },
        { partName: 'word/missing.xml', contentType: 'application/xml' }
      ]
    })
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /content-type override references a missing package part/i);
});

test('OPC inventory rejects package parts without a declared content type', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      'custom/unknown.opaque': Buffer.from([1, 2, 3])
    }
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /no declared content type/i);
});

test('OPC inventory rejects orphaned per-part relationship files', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      'missing/_rels/source.xml.rels': makeRelationships([])
    }
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /relationship part has no source part/i);
});

test('OPC inventory rejects DTD declarations in content types XML', async () => {
  const zip = await makePackage({
    contentTypes: `<!DOCTYPE Types [<!ENTITY x "application/xml">]><Types xmlns="${CONTENT_TYPES_NS}"><Default Extension="xml" ContentType="&x;"/></Types>`
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /DOCTYPE|DTD/i);
});

test('OPC inventory enforces an explicit package-part count limit', async () => {
  const zip = await makePackage();
  await assert.rejects(inspectDocxOpcPackage(zip, { maxParts: 1 }), /part count limit/i);
});

test('OPC inventory records an unreferenced Google Docs trash ZIP entry outside the package-part index', async () => {
  const trashBytes = Buffer.from([0x00, 0x01, 0x02, 0x03]);
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' }
      ]),
      'word/document.xml': '<w:document/>',
      '[trash]/0000.dat': trashBytes
    }
  });

  const inventory = await inspectDocxOpcPackage(zip);
  assert.deepEqual(inventory.archiveExtras, [
    { name: '[trash]/0000.dat', size: trashBytes.length }
  ]);
  assert.equal(inventory.parts.some(part => part.name === '[trash]/0000.dat'), false);
  assert.equal(inventory.partCount, 2);
});

test('OPC inventory rejects relationships that target an untyped Google Docs trash ZIP entry', async () => {
  const zip = await makePackage({
    parts: {
      '_rels/.rels': makeRelationships([
        { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument', target: 'word/document.xml' },
        { id: 'rIdTrash', type: 'urn:brightdesk:test:trash-payload', target: '[trash]/0000.dat' }
      ]),
      'word/document.xml': '<w:document/>',
      '[trash]/0000.dat': Buffer.from([0x00, 0x01, 0x02, 0x03])
    }
  });

  await assert.rejects(inspectDocxOpcPackage(zip), /internal relationship target does not exist/i);
});

