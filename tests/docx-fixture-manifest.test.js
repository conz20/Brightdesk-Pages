'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

const MANIFEST_PATH = path.join(__dirname, 'fixtures', 'docx', 'manifest.json');
const FIXTURE_README_PATH = path.join(__dirname, 'fixtures', 'docx', 'README.md');

test('DOCX fixture catalogue declares original synthetic provenance and honest coverage states', async () => {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  const fixtureReadme = await fs.readFile(FIXTURE_README_PATH, 'utf8');
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.corpusType, 'synthetic-and-openly-licensed-docx-fixtures');
  assert.equal(manifest.provenance.owner, 'Brightdesk');
  assert.match(manifest.provenance.license, /Brightdesk-authored/);
  assert.match(manifest.provenance.license, /CC0/);
  assert.ok(manifest.provenance.sourcePolicy.some(item => /Open Preservation Foundation/.test(item)));
  assert.ok(manifest.provenance.sourcePolicy.some(item => /CC0 licensed unless otherwise stated/.test(item)));
  assert.ok(manifest.provenance.sourcePolicy.some(item => /do not download/i.test(item)));
  const realFixtures = manifest.fixtures.filter(item => item.source?.repository === 'openpreserve/format-corpus');
  assert.equal(realFixtures.length, 2, 'the manifest and README must stay aligned with both external CC0 DOCX binaries');
  const expectedRealFixtures = [
    {
      id: 'real-cc0-word-document',
      localPath: 'real/openpreserve-lorem-ipsum.docx',
      upstreamGitBlobSha: '9e0db70765a6e01677e30007f12f16a6ebaf35ba',
      sizeBytes: 163671,
      provenancePath: 'real/openpreserve-lorem-ipsum.docx.md'
    },
    {
      id: 'real-cc0-google-docs-source',
      localPath: 'real/openpreserve-fully-featured-layout.docx',
      upstreamGitBlobSha: 'a1e0688afcb1a50300946b772ef1a95e11f4a5ba',
      sizeBytes: 421335,
      provenancePath: 'real/openpreserve-fully-featured-layout.docx.md'
    }
  ];
  for (const expected of expectedRealFixtures) {
    const fixture = realFixtures.find(item => item.id === expected.id);
    assert.ok(fixture, expected.id);
    assert.equal(fixture.source.repository, 'openpreserve/format-corpus');
    assert.equal(fixture.source.localPath, expected.localPath);
    assert.equal(fixture.source.upstreamGitBlobSha, expected.upstreamGitBlobSha);
    assert.equal(fixture.source.sizeBytes, expected.sizeBytes);
    assert.equal(fixture.source.license.startsWith('CC0:'), true);
    assert.equal(fixture.source.provenancePath, expected.provenancePath);
    const fixtureBytes = await fs.readFile(path.join(__dirname, 'fixtures', 'docx', expected.localPath));
    assert.equal(fixtureBytes.length, expected.sizeBytes, expected.localPath + ' byte size');
    const gitBlobSha = createHash('sha1')
      .update(Buffer.from('blob ' + fixtureBytes.length + '\0', 'utf8'))
      .update(fixtureBytes)
      .digest('hex');
    assert.equal(gitBlobSha, expected.upstreamGitBlobSha, expected.localPath + ' upstream Git blob SHA-1');
    const provenance = await fs.readFile(path.join(__dirname, 'fixtures', 'docx', expected.provenancePath), 'utf8');
    assert.ok(provenance.includes(expected.upstreamGitBlobSha), 'provenance sidecar missing checksum for ' + expected.localPath);
    assert.ok(fixtureReadme.includes(expected.localPath), 'README missing ' + expected.localPath);
    assert.ok(fixtureReadme.includes(expected.upstreamGitBlobSha), 'README missing checksum for ' + expected.localPath);
  }
  assert.match(manifest.provenance.license, /two bundled external DOCX binaries/i);
  assert.ok(manifest.provenance.limitations.some(item => /lorem-ipsum CC0 fixture/i.test(item)));
  assert.ok(manifest.provenance.limitations.some(item => /Google Docs source sample is deliberately rejected because one package part has no declared content type/i.test(item)));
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
