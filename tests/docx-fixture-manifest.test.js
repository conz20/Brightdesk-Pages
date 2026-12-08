'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const MANIFEST_PATH = path.join(__dirname, 'fixtures', 'docx', 'manifest.json');

test('DOCX fixture catalogue declares original synthetic provenance and honest coverage states', async () => {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.corpusType, 'synthetic-and-openly-licensed-docx-fixtures');
  assert.equal(manifest.provenance.owner, 'Brightdesk');
  assert.match(manifest.provenance.license, /Brightdesk-authored/);
  assert.match(manifest.provenance.license, /CC0/);
  assert.ok(manifest.provenance.sourcePolicy.some(item => /Open Preservation Foundation/.test(item)));
  assert.ok(manifest.provenance.sourcePolicy.some(item => /CC0 licensed unless otherwise stated/.test(item)));
  assert.ok(manifest.provenance.sourcePolicy.some(item => /do not download/i.test(item)));
  const realFixture = manifest.fixtures.find(item => item.id === 'real-cc0-word-document');
  assert.ok(realFixture);
  assert.equal(realFixture.source.repository, 'openpreserve/format-corpus');
  assert.equal(realFixture.source.upstreamGitBlobSha, '9e0db70765a6e01677e30007f12f16a6ebaf35ba');
  assert.equal(realFixture.source.sizeBytes, 163671);
  assert.equal(realFixture.source.license.startsWith('CC0:'), true);
  assert.ok(manifest.provenance.limitations.some(item => /do not prove compatibility with real Microsoft Word/.test(item)));

  const allowedCoverage = new Set(['covered', 'partial', 'planned']);
  const ids = new Set();
  for (const fixture of manifest.fixtures) {
    assert.match(fixture.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(ids.has(fixture.id), false, 'duplicate fixture id: ' + fixture.id);
    ids.add(fixture.id);
    assert.ok(allowedCoverage.has(fixture.coverage), fixture.id);
    assert.equal(typeof fixture.title, 'string');
    assert.equal(typeof fixture.expectedHandling, 'string');

    if (fixture.coverage === 'planned') {
      assert.deepEqual(fixture.tests, [], fixture.id + ' must not claim tests before they exist');
      continue;
    }

    assert.ok(Array.isArray(fixture.tests) && fixture.tests.length > 0, fixture.id);
    for (const reference of fixture.tests) {
      assert.equal(typeof reference.path, 'string');
      assert.match(reference.path, /^[a-z0-9-]+\.test\.js$/);
      assert.equal(reference.path.includes('..'), false);
      assert.equal(typeof reference.name, 'string');
      const source = await fs.readFile(path.join(__dirname, reference.path), 'utf8');
      assert.ok(source.includes("test('" + reference.name + "'"), fixture.id + ': missing test "' + reference.name + '"');
    }
  }
  assert.ok(ids.has('microsoft-word-interoperability'));
});
