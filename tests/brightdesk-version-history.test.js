'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  appendSnapshotEvents,
  persistSnapshotEvents,
  validateSnapshotEvent,
  WORKING_REPOSITORIES,
} = require('../scripts/brightdesk-archive/append-version-history');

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
  assert.throws(() => validateSnapshotEvent(event({ snapshot_namespace: 'refs/heads/main' })), /snapshot namespace/);
  assert.throws(() => validateSnapshotEvent(event({ ref_count: 0 })), /verified ref count/);
  assert.throws(() => validateSnapshotEvent(event({ verification: {} })), /all archive verification gates/);
});

test('a register with the wrong repository set is rejected before any write', () => {
  const register = emptyRegister();
  register.repositories.pop();
  assert.throws(() => appendSnapshotEvents(register, [event()]), /exactly the 28 working repositories/);
});

test('remote append writes only the private Archive Version Register and verifies read-back', async () => {
  let current = emptyRegister();
  let blobSha = '1'.repeat(40);
  const calls = [];
  const request = async (token, path, options = {}) => {
    calls.push({ token, path, method: options.method || 'GET' });
    assert.equal(token, 'private-token');
    if (options.method === 'PUT') {
      assert.equal(path, '/repos/conz20/Brightdesk-Archives/contents/VERSION-REGISTER.json');
      current = JSON.parse(Buffer.from(options.body.content, 'base64').toString('utf8'));
      blobSha = '2'.repeat(40);
      return { commit: { sha: '3'.repeat(40) } };
    }
    assert.equal(path, '/repos/conz20/Brightdesk-Archives/contents/VERSION-REGISTER.json?ref=main');
    return contentsResponse(current, blobSha);
  };
  const result = await persistSnapshotEvents({
    token: 'private-token',
    events: [event()],
    request,
  });
  assert.equal(result.appended, 1);
  assert.ok(calls.every(call => call.path.includes('conz20/Brightdesk-Archives')));
  assert.equal(current.repositories.find(x => x.name === 'Brightdesk-Pages').history.length, 1);
});

test('a contents SHA conflict re-reads and merges without losing a concurrent Safe update', async () => {
  let current = emptyRegister();
  let blobSha = '1'.repeat(40);
  let putCount = 0;
  const safe = {
    id: 'safe-preserved',
    commit_sha: 'f'.repeat(40),
    ref: 'refs/tags/brightdesk-safe/Brightdesk-Pages/safe-preserved',
  };
  const request = async (token, path, options = {}) => {
    if (options.method === 'PUT') {
      putCount += 1;
      if (putCount === 1) {
        const pages = current.repositories.find(x => x.name === 'Brightdesk-Pages');
        pages.safe_version = safe;
        pages.history.push({ event_id: 'owner-safe-event', event_type: 'safe_version_saved' });
        blobSha = '2'.repeat(40);
        const error = new Error('contents conflict');
        error.status = 409;
        throw error;
      }
      current = JSON.parse(Buffer.from(options.body.content, 'base64').toString('utf8'));
      blobSha = '3'.repeat(40);
      return { commit: { sha: '4'.repeat(40) } };
    }
    return contentsResponse(current, blobSha);
  };
  const result = await persistSnapshotEvents({ token: 'private-token', events: [event()], request });
  const pages = current.repositories.find(x => x.name === 'Brightdesk-Pages');
  assert.equal(putCount, 2);
  assert.equal(result.appended, 1);
  assert.deepEqual(pages.safe_version, safe);
  assert.ok(pages.history.some(x => x.event_id === 'owner-safe-event'));
  assert.ok(pages.history.some(x => x.event_type === 'backup_snapshot_verified'));
});

test('remote append refuses to report success when the written history cannot be read back', async () => {
  const current = emptyRegister();
  const request = async (token, path, options = {}) => {
    if (options.method === 'PUT') return { commit: { sha: '5'.repeat(40) } };
    return contentsResponse(current);
  };
  await assert.rejects(
    () => persistSnapshotEvents({ token: 'private-token', events: [event()], request }),
    /read-back did not contain every event/
  );
});

test('remote append requires a token and at least one verified snapshot event', async () => {
  await assert.rejects(
    () => persistSnapshotEvents({ token: '', events: [event()] }),
    /Archive Contents write token is required/
  );
  await assert.rejects(
    () => persistSnapshotEvents({ token: 'private-token', events: [] }),
    /at least one verified snapshot event/
  );
});
