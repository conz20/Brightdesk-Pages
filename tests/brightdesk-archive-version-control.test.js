const test = require('node:test');
const assert = require('node:assert/strict');
const { applyVersionOperation, validateInput, verifyArchiveCommitRef, verifyArchivedMainRef } = require('../scripts/brightdesk-archive/version-control');

const baseRegister = {
  schema_version: 2,
  status: 'not_configured',
  repositories: [{
    name: 'Brightdesk-Pages',
    full_name: 'conz20/Brightdesk-Pages',
    safe_version: null,
    history: [],
    last_verified_restore: null,
    status: 'not_configured',
  }],
};

function input(overrides = {}) {
  return {
    operation: 'save-safe',
    repository: 'Brightdesk-Pages',
    commit_sha: 'a'.repeat(40),
    version_id: 'safe-2026-11-29-01',
    reason: 'Known-working checkpoint after reviewed tests.',
    owner_confirmation: 'yes',
    actor: 'conz20',
    evidence_url: 'https://github.com/conz20/Brightdesk-Pages/actions/runs/123456',
    preserve_current_sha: '',
    preserve_current_ref: 'refs/archive/Brightdesk-Pages/heads/main',
    archive_ref: 'refs/archive/Brightdesk-Pages/heads/main',
    run_id: '123456',
    run_attempt: '1',
    now: '2026-11-29T10:00:00.000Z',
    ...overrides,
  };
}

test('safe checkpoints require a valid repository, commit, evidence, reason and owner confirmation', () => {
  assert.equal(validateInput(input()).ok, true);
  assert.equal(validateInput(input({ commit_sha: 'not-a-sha' })).ok, false);
  assert.equal(validateInput(input({ evidence_url: 'https://example.com/run' })).ok, false);
  assert.equal(validateInput(input({ reason: '' })).ok, false);
  assert.equal(validateInput(input({ owner_confirmation: 'no' })).ok, false);
  assert.equal(validateInput(input({ actor: 'someone-else' })).ok, false);
  assert.equal(validateInput(input({ repository: 'Brightdesk-Archives' })).ok, false);
});

test('safe checkpoint creates a create-only tag and records evidence', () => {
  const result = applyVersionOperation(baseRegister, input());
  const repo = result.register.repositories[0];
  assert.equal(result.ref.ref, 'refs/tags/brightdesk-safe/Brightdesk-Pages/safe-2026-11-29-01');
  assert.equal(result.ref.sha, 'a'.repeat(40));
  assert.equal(repo.safe_version.id, 'safe-2026-11-29-01');
  assert.equal(repo.safe_version.commit_sha, 'a'.repeat(40));
  assert.equal(repo.safe_version.source_archive_ref, 'refs/archive/Brightdesk-Pages/heads/main');
  assert.equal(repo.safe_version.evidence_url, 'https://github.com/conz20/Brightdesk-Pages/actions/runs/123456');
  assert.equal(repo.history.length, 1);
  assert.equal(repo.history[0].event_type, 'safe_version_saved');
});

test('safe checkpoints cannot be overwritten or reused', () => {
  const first = applyVersionOperation(baseRegister, input());
  assert.throws(
    () => applyVersionOperation(first.register, input({ commit_sha: 'b'.repeat(40) })),
    /already exists/
  );
});

test('a new owner-approved Safe checkpoint updates the designation but preserves earlier history and refs', () => {
  const first = applyVersionOperation(baseRegister, input());
  const second = applyVersionOperation(first.register, input({
    version_id: 'safe-2026-11-29-02',
    commit_sha: 'b'.repeat(40),
    reason: 'Newly reviewed working checkpoint.',
  }));
  const repo = second.register.repositories[0];
  assert.equal(repo.safe_version.id, 'safe-2026-11-29-02');
  assert.equal(repo.safe_version.commit_sha, 'b'.repeat(40));
  assert.equal(repo.history.length, 2);
  assert.equal(repo.history[0].version_id, 'safe-2026-11-29-01');
  assert.equal(repo.history[0].ref, first.ref.ref);
  assert.equal(repo.history[0].commit_sha, 'a'.repeat(40));
  assert.equal(repo.history[1].previous_safe_version_id, 'safe-2026-11-29-01');
  assert.equal(repo.history[1].previous_safe_version_sha, 'a'.repeat(40));
  assert.equal(repo.history[1].previous_safe_version_ref, first.ref.ref);
  assert.equal(second.ref.ref, 'refs/tags/brightdesk-safe/Brightdesk-Pages/safe-2026-11-29-02');
});

test('version-control workflow output omits private repository names, refs and SHAs', () => {
  assert.match(script, /private identifier omitted/);
  assert.match(script, /private reference omitted/);
  assert.match(script, /private SHA omitted/);
  assert.doesNotMatch(script, /console\.log\('Repository:|console\.log\('Reference:|console\.log\('Commit SHA:|console\.log\('Register commit:/);
  assert.match(script, /Private repository names, refs and commit SHAs are intentionally omitted from public logs/);
});

test('restore preparation preserves current work and creates a separate restore branch', () => {
  const result = applyVersionOperation(baseRegister, input({
    operation: 'prepare-restore',
    version_id: 'restore-2026-11-29-01',
    commit_sha: 'b'.repeat(40),
    preserve_current_sha: 'c'.repeat(40),
    preserve_current_ref: 'refs/archive/Brightdesk-Pages/heads/main',
    evidence_url: '',
    reason: 'Prepare a non-destructive restore.',
  }));
  assert.equal(result.preserve_ref.ref, 'refs/tags/brightdesk-pre-restore/Brightdesk-Pages/restore-2026-11-29-01');
  assert.equal(result.preserve_ref.sha, 'c'.repeat(40));
  assert.equal(result.ref.ref, 'refs/heads/brightdesk-restore/Brightdesk-Pages/restore-2026-11-29-01');
  assert.equal(result.ref.sha, 'b'.repeat(40));
  assert.equal(result.register.repositories[0].safe_version, null);
  assert.equal(result.register.repositories[0].last_verified_restore, null);
  assert.equal(result.register.repositories[0].history[0].event_type, 'restore_prepared');
  assert.equal(result.register.repositories[0].history[0].status, 'prepared_not_applied_to_source');
  assert.equal(result.register.repositories[0].history[0].source_archive_ref, 'refs/archive/Brightdesk-Pages/heads/main');
  assert.equal(result.register.repositories[0].history[0].preserved_current_ref, 'refs/archive/Brightdesk-Pages/heads/main');
});

test('restore preparation requires a separate current-state SHA', () => {
  assert.equal(validateInput(input({
    operation: 'prepare-restore',
    preserve_current_sha: '',
  })).ok, false);
});

test('version IDs cannot be reused for a different event', () => {
  const saved = applyVersionOperation(baseRegister, input());
  assert.throws(
    () => applyVersionOperation(saved.register, input({
      operation: 'prepare-restore',
      commit_sha: 'b'.repeat(40),
      version_id: 'safe-2026-11-29-01',
      preserve_current_sha: 'c'.repeat(40),
      preserve_current_ref: 'refs/archive/Brightdesk-Pages/heads/main',
    })),
    /version ID already exists/
  );
});

test('owner-only version workflow is gated and never receives a source write token', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'brightdesk-archive-version-control.yml'), 'utf8');
  assert.match(workflow, /github\.actor == 'conz20'/);
  assert.match(workflow, /vars\.BRIGHTDESK_ARCHIVE_VERSION_CONTROL_ENABLED == 'true'/);
  assert.match(workflow, /actions\/create-github-app-token@64ab729a6294000f5aa4a4bc0b73d1f32bc45510 # v3\.3\.0/);
  assert.match(workflow, /client-id: \$\{\{ vars\.BRIGHTDESK_APP_ID \}\}/);
  assert.match(workflow, /private-key: \$\{\{ secrets\.BRIGHTDESK_APP_PRIVATE_KEY \}\}/);
  assert.match(workflow, /repositories: Brightdesk-Archives/);
  assert.match(workflow, /permission-contents: write/);
  assert.match(workflow, /ARCHIVE_WRITE_TOKEN: \$\{\{ steps\.archive-token\.outputs\.token \}\}/);
  assert.doesNotMatch(workflow, /BRIGHTDESK_ARCHIVE_WRITE_TOKEN|SOURCE_WRITE_TOKEN|BRIGHTDESK_ARCHIVE_SOURCE_READ_TOKEN/);
  assert.match(workflow, /prepare-restore/);
  assert.match(workflow, /INPUT_PRESERVE_CURRENT_SHA/);
  assert.match(workflow, /INPUT_ARCHIVE_REF/);
  assert.match(workflow, /INPUT_PRESERVE_CURRENT_REF/);
});

test('version operations require a source-specific archived branch or snapshot ref', () => {
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/heads/main',
  })).ok, true);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/snapshots/20261129T090000Z-run123-attempt1/heads/main',
  })).ok, true);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Notes/heads/main',
  })).ok, false);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/tags/v0.1.0',
  })).ok, false);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/heads/../Brightdesk-Notes/main',
  })).ok, false);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/heads/feature\\\\untrusted',
  })).ok, false);
  assert.equal(validateInput(input({
    archive_ref: 'refs/archive/Brightdesk-Pages/heads/feature?query',
  })).ok, false);
  assert.equal(validateInput(input({
    archive_ref: '',
  })).ok, false);
});

test('restore preparation requires the archived current main ref from the same repository', () => {
  const restore = {
    operation: 'prepare-restore',
    version_id: 'restore-2026-11-29-02',
    commit_sha: 'b'.repeat(40),
    archive_ref: 'refs/archive/Brightdesk-Pages/snapshots/20261129T090000Z-run123-attempt1/heads/release',
    preserve_current_sha: 'c'.repeat(40),
    preserve_current_ref: 'refs/archive/Brightdesk-Pages/heads/main',
    evidence_url: '',
    reason: 'Prepare a non-destructive restore.',
  };
  assert.equal(validateInput(input(restore)).ok, true);
  assert.equal(validateInput(input({
    ...restore,
    preserve_current_ref: 'refs/archive/Brightdesk-Notes/heads/main',
  })).ok, false);
  assert.equal(validateInput(input({
    ...restore,
    preserve_current_ref: 'refs/archive/Brightdesk-Pages/heads/development',
  })).ok, false);
  assert.equal(validateInput(input({
    ...restore,
    preserve_current_ref: '',
  })).ok, false);
});

test('archive ref lookup accepts only the exact source-scoped commit ref and SHA', async () => {
  const sha = 'a'.repeat(40);
  const ref = 'refs/archive/Brightdesk-Pages/heads/feature/nested';
  let requestedPath = null;
  const result = await verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version',
    async (_token, path) => {
      requestedPath = path;
      return [
        { ref: 'refs/archive/Brightdesk-Pages/heads/feature/nested-preview', object: { type: 'commit', sha: 'b'.repeat(40) } },
        { ref, object: { type: 'commit', sha } },
      ];
    });
  assert.equal(result.object.sha, sha);
  assert.equal(requestedPath, '/repos/conz20/Brightdesk-Archives/git/matching-refs/archive/Brightdesk-Pages/heads/feature/nested');
});

test('archive ref lookup rejects a ref response for another path, another SHA or a non-commit object', async () => {
  const sha = 'a'.repeat(40);
  const ref = 'refs/archive/Brightdesk-Pages/heads/main';
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version',
      async () => [{ ref: 'refs/archive/Brightdesk-Notes/heads/main', object: { type: 'commit', sha } }]),
    /does not resolve/
  );
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version',
      async () => [{ ref, object: { type: 'commit', sha: 'b'.repeat(40) } }]),
    /does not resolve/
  );
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version',
      async () => [{ ref, object: { type: 'tag', sha } }]),
    /does not resolve/
  );
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', 'refs/archive/Brightdesk-Notes/heads/main', sha, 'Selected version',
      async () => { throw new Error('must not request a foreign reference'); }),
    /outside the selected repository/
  );
});

test('archive ref lookup rejects absent, duplicate and malformed matching-ref responses', async () => {
  const sha = 'a'.repeat(40);
  const ref = 'refs/archive/Brightdesk-Pages/heads/main';
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version', async () => []),
    /does not resolve to exactly one/
  );
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version',
      async () => [{ ref, object: { type: 'commit', sha } }, { ref, object: { type: 'commit', sha } }]),
    /does not resolve to exactly one/
  );
  await assert.rejects(
    verifyArchiveCommitRef('token', 'Brightdesk-Pages', ref, sha, 'Selected version', async () => ({ ref, object: { type: 'commit', sha } })),
    /invalid response/
  );
});

test('restore main reference lookup accepts only the same repository main branch or its snapshot', async () => {
  const sha = 'c'.repeat(40);
  const ref = 'refs/archive/Brightdesk-Pages/snapshots/20261129T090000Z-run123-attempt1/heads/main';
  const result = await verifyArchivedMainRef('token', 'Brightdesk-Pages', ref, sha,
    async (_token, path) => [{ ref, object: { type: 'commit', sha } }]);
  assert.equal(result.object.sha, sha);
  await assert.rejects(
    verifyArchivedMainRef('token', 'Brightdesk-Pages', 'refs/archive/Brightdesk-Pages/heads/development', sha,
      async () => { throw new Error('must not request a non-main ref'); }),
    /must be the selected repository main branch/
  );
});
