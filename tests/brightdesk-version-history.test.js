'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  appendSnapshotEvents,
  persistSnapshotEvents,
  validateSnapshotEvent,
  WORKING_REPOSITORIES,
} = require('../scripts/brightdesk-archive/append-version-history');
const root = path.join(__dirname, '..');
const syncScript = fs.readFileSync(path.join(root, 'scripts/brightdesk-archive/sync.sh'), 'utf8');
const syncWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'), 'utf8');

const sha = 'a'.repeat(40);
const timestamp = '2026-12-01T08:00:00Z';
const stamp = '20261201T080000Z-run46610000000-attempt1';

function emptyRegister() {
  return {
    schema_version: 2,
    status: 'not_configured',
    repositories: WORKING_REPOSITORIES.map(name => ({
      name,
      full_name: 'conz20/' + name,
      safe_version: null,
      history: [],
      last_verified_restore: null,
      status: 'not_configured',
    })),
  };
}

function event(overrides = {}) {
  return {
    name: 'Brightdesk-Pages',
    main_sha: sha,
    timestamp,
    run_id: '46610000000',
    attempt: '1',
    snapshot_namespace: stamp,
    ref_count: 4,
    lfs_count: 0,
    verification: {
      source_git_fsck: true,
      archive_ref_sha_readback: true,
      archive_object_integrity: true,
      archive_snapshot_sha_readback: true,
      git_lfs_payload_readback: true,
    },
    ...overrides,
  };
}

function contentsResponse(register, blobSha = 'b'.repeat(40)) {
  return {
    encoding: 'base64',
    content: Buffer.from(JSON.stringify(register), 'utf8').toString('base64'),
    sha: blobSha,
  };
}

test('the Version History allowlist covers exactly the 28 working repositories', () => {
  assert.equal(WORKING_REPOSITORIES.length, 28);
  assert.equal(new Set(WORKING_REPOSITORIES).size, 28);
  assert.ok(WORKING_REPOSITORIES.includes('Brightdesk-Resource-Delivery'));
  assert.ok(!WORKING_REPOSITORIES.includes('Brightdesk-Archives'));
});

test('a verified main snapshot is appended to the selected repository history', () => {
  const original = emptyRegister();
  const result = appendSnapshotEvents(original, [event()]);
  const pages = result.register.repositories.find(item => item.name === 'Brightdesk-Pages');
  const entry = pages.history[0];

  assert.equal(result.appended, 1);
  assert.equal(result.skipped, 0);
  assert.equal(entry.event_type, 'backup_snapshot_verified');
  assert.equal(entry.source_commit_sha, sha);
  assert.equal(entry.source_branch, 'main');
  assert.equal(entry.archive_ref, `refs/archive/Brightdesk-Pages/snapshots/${stamp}/heads/main`);
  assert.equal(entry.eligible_for_restore, true);
  assert.equal(entry.verification.archive_ref_sha_readback, 'passed');
  assert.equal(entry.verification.archive_object_integrity, 'passed');
  assert.equal(entry.verification.git_lfs_payload_readback, 'not_present');
  assert.equal(pages.last_verified_backup_commit_sha, sha);
  assert.deepEqual(original.repositories.find(item => item.name === 'Brightdesk-Pages').history, []);
});

test('Resource Delivery can receive history while the Archive repository is never a source', () => {
  const register = emptyRegister();
  const resource = appendSnapshotEvents(register, [event({ name: 'Brightdesk-Resource-Delivery' })]);
  assert.equal(resource.register.repositories.find(x => x.name === 'Brightdesk-Resource-Delivery').history.length, 1);
  assert.throws(
    () => appendSnapshotEvents(register, [event({ name: 'Brightdesk-Archives' })]),
    /not one of the 28 working repositories/
  );
});

test('the snapshot event preserves the Safe designation unchanged', () => {
  const register = emptyRegister();
  const safe = {
    id: 'safe-2026-11-30',
    commit_sha: 'c'.repeat(40),
    ref: 'refs/tags/brightdesk-safe/Brightdesk-Pages/safe-2026-11-30',
  };
  register.repositories.find(x => x.name === 'Brightdesk-Pages').safe_version = safe;
  const result = appendSnapshotEvents(register, [event()]);
  assert.deepEqual(result.register.repositories.find(x => x.name === 'Brightdesk-Pages').safe_version, safe);
});

test('repeating the same backup event is idempotent and does not duplicate history', () => {
  const first = appendSnapshotEvents(emptyRegister(), [event()]);
  const second = appendSnapshotEvents(first.register, [event()]);
  assert.equal(first.register.repositories.find(x => x.name === 'Brightdesk-Pages').history.length, 1);
  assert.equal(second.register.repositories.find(x => x.name === 'Brightdesk-Pages').history.length, 1);
  assert.equal(second.appended, 0);
  assert.equal(second.skipped, 1);
});

test('a conflicting event ID cannot silently overwrite an existing history entry', () => {
  const first = appendSnapshotEvents(emptyRegister(), [event()]);
  const changed = event({ main_sha: 'd'.repeat(40) });
  assert.throws(() => appendSnapshotEvents(first.register, [changed]), /conflicting history event/);
});

test('multiple repository snapshots are appended in one update without changing the source allowlist', () => {
  const result = appendSnapshotEvents(emptyRegister(), [
    event({ name: 'Brightdesk-Pages' }),
    event({ name: 'Brightdesk-Resource-Delivery', main_sha: 'e'.repeat(40) }),
  ]);
  assert.equal(result.appended, 2);
  assert.equal(result.register.repositories.reduce((count, item) => count + item.history.length, 0), 2);
  assert.equal(result.register.repositories.length, 28);
});

test('invalid commit, timestamp, ref namespace or incomplete verification is rejected', () => {
  assert.throws(() => validateSnapshotEvent(event({ main_sha: 'bad' })), /40-character/);
  assert.throws(() => validateSnapshotEvent(event({ timestamp: 'yesterday' })), /UTC timestamp/);
  assert.throws(() => validateSnapshotEvent(event({ snapshot_namespace: 'refs/heads/main' })), /Snapshot namespace/);
  assert.throws(() => validateSnapshotEvent(event({ ref_count: 0 })), /verified ref count/);
  assert.throws(() => validateSnapshotEvent(event({ verification: {} })), /all archive verification gates/);
});

test('a register with the wrong repository set is rejected before any write', () => {
  const register = emptyRegister();
  register.repositories.pop();
  assert.throws(() => appendSnapshotEvents(register, [event()]), /exactly the 28 working repositories/);
});

test('verified Version History events are persisted to the private Archive checkout and read back', () => {
  const os = require('node:os');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-version-register-'));
  const registerPath = path.join(directory, 'VERSION-REGISTER.json');
  try {
    fs.writeFileSync(registerPath, JSON.stringify(emptyRegister(), null, 2) + '\\n');
    const result = persistSnapshotEvents({ registerPath, events: [event()] });
    const readback = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
    const pages = readback.repositories.find(item => item.name === 'Brightdesk-Pages');
    assert.equal(result.appended, 1);
    assert.equal(result.skipped, 0);
    assert.equal(pages.history.length, 1);
    assert.equal(pages.history[0].source_commit_sha, sha);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('local Version History persistence is idempotent and preserves concurrent Safe metadata', () => {
  const os = require('node:os');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-version-register-safe-'));
  const registerPath = path.join(directory, 'VERSION-REGISTER.json');
  const safe = { id: 'safe-preserved', commit_sha: 'f'.repeat(40), ref: 'refs/tags/brightdesk-safe/Brightdesk-Pages/safe-preserved' };
  const register = emptyRegister();
  register.repositories.find(item => item.name === 'Brightdesk-Pages').safe_version = safe;
  try {
    fs.writeFileSync(registerPath, JSON.stringify(register, null, 2) + '\\n');
    const first = persistSnapshotEvents({ registerPath, events: [event()] });
    const second = persistSnapshotEvents({ registerPath, events: [event()] });
    const readback = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
    const pages = readback.repositories.find(item => item.name === 'Brightdesk-Pages');
    assert.equal(first.appended, 1);
    assert.equal(second.appended, 0);
    assert.equal(second.skipped, 1);
    assert.deepEqual(pages.safe_version, safe);
    assert.equal(pages.history.length, 1);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('local Version History persistence rejects missing register paths and incomplete events', () => {
  assert.throws(
    () => persistSnapshotEvents({ registerPath: '', events: [event()] }),
    /Archive Version Register path is required/
  );
  assert.throws(
    () => persistSnapshotEvents({ registerPath: '/missing/VERSION-REGISTER.json', events: [event()] }),
    /could not be read/
  );
  assert.throws(
    () => persistSnapshotEvents({ registerPath: '/missing/VERSION-REGISTER.json', events: [] }),
    /At least one verified snapshot event/
  );
});

test('the Pages workflow exposes the Archive deploy key only to the owner-gated mirror job', () => {
  assert.match(syncWorkflow, /secrets\\.BRIGHTDESK_ARCHIVE_DEPLOY_KEY/);
  assert.match(syncWorkflow, /github\\.ref == 'refs\\/heads\\/main'/);
  assert.match(syncWorkflow, /github\\.actor == 'conz20'/);
  assert.doesNotMatch(syncWorkflow, /permission-contents: write/);
  assert.match(syncWorkflow, /pull_request:[\\s\\S]*?if: github\\.event_name == 'pull_request'/);
});

test('the Version History source allowlist exactly matches the mirror controller', () => {
  const match = syncScript.match(/repos=\(([\s\S]*?)\n\)/);
  assert.ok(match, 'The mirror source allowlist must exist.');
  const names = match[1].trim().split(/\s+/).filter(Boolean).sort();
  assert.deepEqual([...WORKING_REPOSITORIES].sort(), names);
});

test('the controller appends history only after exact refs and fresh Archive objects are verified', () => {
  const objectReadback = syncScript.indexOf('Fresh Archive read-back object integrity failed');
  const append = syncScript.indexOf('append-version-history.js');
  assert.ok(objectReadback >= 0 && append > objectReadback);
  assert.match(syncScript, /archive_snapshot_sha_readback:\$archive_snapshot_sha_readback/);
  assert.match(syncScript, /archive_ref_sha_readback:\$archive_ref_sha_readback/);
  assert.match(syncScript, /git_lfs_payload_readback:\$git_lfs_payload_readback/);
});

test('Version History ingestion is disabled unless its separate owner variable is true', () => {
  assert.match(syncScript, /VERSION_HISTORY_ENABLED:-false/);
  assert.match(syncWorkflow, /VERSION_HISTORY_ENABLED: \$\{\{ vars\.BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED == 'true' \}\}/);
  assert.match(syncWorkflow, /VERSION_HISTORY_ENABLED/);
});

test('the PR validation workflow checks the helper and runs its dedicated tests without backup secrets', () => {
  assert.match(syncWorkflow, /node --check scripts\/brightdesk-archive\/append-version-history\.js/);
  assert.match(syncWorkflow, /tests\/brightdesk-version-history\.test\.js/);
  assert.match(syncWorkflow, /permissions:\n  contents: read/);
});

