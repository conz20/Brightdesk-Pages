const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = path.join(__dirname, '..');
const script = path.join(root, 'scripts', 'brightdesk-archive', 'reconcile-archive-copy.sh');
const workflow = fs.readFileSync(
  path.join(root, '.github', 'workflows', 'brightdesk-archive-copy-reconciliation.yml'),
  'utf8',
);
const syncWorkflow = fs.readFileSync(
  path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'),
  'utf8',
);
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);

function git(args, cwd, env = cleanEnv) {
  const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
  return result.stdout.trim();
}

function commit(work, message, files) {
  for (const [name, value] of Object.entries(files)) {
    const file = path.join(work, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  }
  git(['add', '-A'], work);
  git(
    ['-c', 'user.name=Recovery test', '-c', 'user.email=recovery-test@example.invalid', 'commit', '-q', '-m', message],
    work,
  );
  return git(['rev-parse', 'HEAD'], work);
}

function setUp({ withLfs = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-copy-return-'));
  const primary = path.join(dir, 'primary.git');
  const copy = path.join(dir, 'copy.git');
  const work = path.join(dir, 'work');
  const stateWork = path.join(dir, 'state-work');
  const packageDir = path.join(dir, 'package');
  fs.mkdirSync(packageDir);
  git(['init', '--quiet', '--bare', primary], dir);
  git(['init', '--quiet', '--bare', copy], dir);
  git(['init', '--quiet', '--initial-branch=main', work], dir);
  const lfsContent = Buffer.from('Brightdesk recovery LFS test payload\\n', 'utf8');
  const lfsOid = createHash('sha256').update(lfsContent).digest('hex');
  const lfsPointer = [
    'version https://git-lfs.github.com/spec/v1',
    'oid sha256:' + lfsOid,
    'size ' + lfsContent.byteLength,
    '',
  ].join('\\n');
  const pagesFiles = { 'pages.txt': 'recover me\\n' };
  if (withLfs) pagesFiles['assets/recovery-test.bin'] = lfsPointer;
  const pagesSha = commit(work, 'saved Pages version', pagesFiles);
  git(
    ['push', '-q', copy, 'HEAD:refs/archive/Brightdesk-Pages/heads/main'],
    work,
  );

  const notesCopySha = commit(work, 'saved Notes version', { 'notes.txt': 'copy version\n' });
  git(
    ['push', '-q', copy, 'HEAD:refs/archive/Brightdesk-Notes/heads/main'],
    work,
  );

  git(['init', '-q', '--initial-branch=main', stateWork], dir);
  const repositories = [
    'Brightdesk-suite', 'Brightdesk-Pages', 'Brightdesk-Sheets', 'Brightdesk-Decks',
    'Brightdesk-Notes', 'Brightdesk-Database', 'Brightdesk-Forms', 'Brightdesk-AI',
    'Brightdesk-Lists', 'Brightdesk-Planner', 'Brightdesk-To-Do', 'Brightdesk-Workspace',
    'Brightdesk-Fonts', 'Brightdesk-Localization', 'Brightdesk-Engine',
    'Brightdesk-Design-System', 'Brightdesk-Common-Libs', 'Brightdesk-Common-Actions',
    'Brightdesk-Developer-Tools', 'Brightdesk-Extensions', 'Brightdesk-Wiki',
    'Brightdesk-Release-Tools', 'Brightdesk-Services', 'Brightdesk-Type-Preview',
    'Brightdesk-Assets', 'Brightdesk-Printing', 'Brightdesk-Voice',
    'Brightdesk-Archives', 'Brightdesk-Resource-Delivery',
  ].map((name) => ({ name, full_name: 'conz20/' + name }));
  const manifest = {
    schema_version: 1,
    repository_count: 29,
    archive_repository: 'conz20/Brightdesk-Archives',
    repositories,
    archive_self_recovery: { status: 'verified' },
  };
  const stateSha = commit(stateWork, 'primary state', {
    'ARCHIVE-MANIFEST.json': JSON.stringify(manifest, null, 2) + '\n',
    'VERSION-REGISTER.json': JSON.stringify({ schema_version: 2, repositories: [] }, null, 2) + '\n',
  });
  git(
    ['push', '-q', copy, 'HEAD:refs/heads/brightdesk-archive-state'],
    stateWork,
  );
  git(
    ['push', '-q', primary, 'HEAD:refs/heads/brightdesk-archive-state'],
    stateWork,
  );

  // The primary already has conflicting Notes refs, including multiple
  // historical snapshots. Recovery must preserve every Copy version under a
  // unique new snapshot without changing any existing primary ref.
  const snapshotOne = 'refs/archive/Brightdesk-Notes/snapshots/20261229T000000Z-run10-attempt1/heads/main';
  const snapshotTwo = 'refs/archive/Brightdesk-Notes/snapshots/20261230T000000Z-run11-attempt1/heads/main';
  git(['push', '-q', copy, pagesSha + ':' + snapshotOne], work);
  git(['push', '-q', copy, notesCopySha + ':' + snapshotTwo], work);

  const notesPrimarySha = commit(work, 'primary Notes version', { 'notes.txt': 'primary version\n' });
  git(['push', '-q', primary, notesPrimarySha + ':refs/archive/Brightdesk-Notes/heads/main'], work);
  git(['push', '-q', primary, notesPrimarySha + ':' + snapshotOne], work);
  git(['push', '-q', primary, pagesSha + ':' + snapshotTwo], work);

  const bundle = path.join(packageDir, 'Brightdesk-Archives.bundle');
  git(['--git-dir=' + copy, 'bundle', 'create', bundle, '--all'], dir);
  git(['-C', work, 'bundle', 'verify', bundle], dir);
  const bundleBytes = fs.statSync(bundle).size;
  const bundleSha = createHash('sha256').update(fs.readFileSync(bundle)).digest('hex');
  const refCount = git(
    ['--git-dir=' + copy, 'for-each-ref', '--format=%(refname)'],
    dir,
  ).split('\n').filter(Boolean).length;
  const recoveryManifest = {
    schema_version: 2,
    source_repository: 'conz20/Brightdesk-Archives',
    private_recovery_repository: 'conz20/Brightdesk-Archives-Copy',
    created_at_utc: '2026-12-31T00:00:00Z',
    archive_head: stateSha,
    git_ref_count: refCount,
    bundle_file: 'Brightdesk-Archives.bundle',
    bundle_bytes: bundleBytes,
    bundle_sha256: bundleSha,
    git_lfs: {
      object_count: 0,
      payload_bytes: 0,
      archive_file: null,
      archive_bytes: 0,
      archive_sha256: null,
      chunk_bytes: 1900000000,
      chunks: [],
    },
    verification: {
      source_git_fsck: 'passed',
      bundle_verify: 'passed',
      local_restore_git_fsck: 'passed',
    },
  };
  if (withLfs) {
    const objectRelativePath = path.join(lfsOid.slice(0, 2), lfsOid.slice(2, 4), lfsOid);
    const lfsRoot = path.join(dir, 'lfs-source');
    const sourceObject = path.join(lfsRoot, objectRelativePath);
    fs.mkdirSync(path.dirname(sourceObject), { recursive: true });
    fs.writeFileSync(sourceObject, lfsContent);
    const lfsTar = path.join(packageDir, 'Brightdesk-Archives-LFS.tar');
    const tar = spawnSync('tar', ['-cf', lfsTar, '-C', lfsRoot, objectRelativePath], { encoding: 'utf8' });
    assert.equal(tar.status, 0, tar.stderr || 'Could not create the LFS fixture archive.');
    const partName = 'Brightdesk-Archives-LFS.part.0000';
    const partPath = path.join(packageDir, partName);
    fs.copyFileSync(lfsTar, partPath);
    recoveryManifest.git_lfs = {
      object_count: 1,
      payload_bytes: lfsContent.byteLength,
      archive_file: 'Brightdesk-Archives-LFS.tar',
      archive_bytes: fs.statSync(lfsTar).size,
      archive_sha256: createHash('sha256').update(fs.readFileSync(lfsTar)).digest('hex'),
      chunk_bytes: 1900000000,
      chunks: [{
        name: partName,
        bytes: fs.statSync(partPath).size,
        sha256: createHash('sha256').update(fs.readFileSync(partPath)).digest('hex'),
      }],
    };
  }
  fs.writeFileSync(
    path.join(packageDir, 'Brightdesk-Archives.recovery.json'),
    JSON.stringify(recoveryManifest, null, 2) + '\n',
  );
  fs.writeFileSync(
    path.join(packageDir, 'Brightdesk-Archives.bundle.sha256'),
    bundleSha + '  Brightdesk-Archives.bundle\n',
  );

  return {
    dir,
    primary,
    copy,
    packageDir,
    pagesSha,
    notesCopySha,
    notesPrimarySha,
    stateSha,
    lfsOid,
    lfsContent,
  };
}

function createLfsMock(t) {
  const bin = path.join(t.dir, 'mock-bin');
  fs.mkdirSync(bin, { recursive: true });
  const executable = path.join(bin, 'git-lfs');
  const source = [
    "#!/usr/bin/env bash",
    "set -Eeuo pipefail",
    "oid=\"${MOCK_LFS_OID:?}\"",
    "object=\"${GIT_DIR:-/tmp}/lfs/objects/${oid:0:2}/${oid:2:2}/$oid\"",
    "case \"$1\" in",
    "  version)",
    "    echo \"git-lfs/3.7.0 (Brightdesk test helper)\"",
    "    ;;",
    "  push)",
    "    [[ \"${2:-}\" == \"--all\" && \"${3:-}\" == \"primary\" ]]",
    "    [[ -f \"$object\" ]]",
    "    [[ \"$(sha256sum \"$object\" | awk '{print $1}')\" == \"$oid\" ]]",
    "    printf \"%s\\n\" push >> \"$MOCK_LFS_TRACE\"",
    "    ;;",
    "  ls-files)",
    "    [[ \"${2:-}\" == \"--all\" && \"${3:-}\" == \"--long\" ]]",
    "    printf \"%s * assets/recovery-test.bin\\n\" \"$oid\"",
    "    printf \"%s\\n\" list >> \"$MOCK_LFS_TRACE\"",
    "    ;;",
    "  fetch)",
    "    [[ \"${2:-}\" == \"--all\" && \"${3:-}\" == \"primary\" ]]",
    "    git --git-dir=\"$MOCK_PRIMARY_DIR\" show-ref --verify --quiet \"$MOCK_EXPECT_PRIMARY_REF\" ||",
    "      { echo \"Primary ref is not present before LFS read-back.\" >&2; exit 91; }",
    "    mkdir -p \"$(dirname \"$object\")\"",
    "    printf \"%s\" \"$MOCK_LFS_CONTENT_BASE64\" | base64 --decode > \"$object\"",
    "    printf \"%s\\n\" fetch >> \"$MOCK_LFS_TRACE\"",
    "    ;;",
    "  fsck)",
    "    [[ \"${2:-}\" == \"--objects\" ]]",
    "    [[ -f \"$object\" ]]",
    "    [[ \"$(sha256sum \"$object\" | awk '{print $1}')\" == \"$oid\" ]]",
    "    printf \"%s\\n\" fsck >> \"$MOCK_LFS_TRACE\"",
    "    ;;",
    "  *)",
    "    echo \"Unexpected mocked git-lfs command: $*\" >&2",
    "    exit 98",
    "    ;;",
    "esac"
  ].join('\n') + '\n';
  fs.writeFileSync(executable, source, { mode: 0o755 });
  fs.chmodSync(executable, 0o755);
  return {
    PATH: bin + path.delimiter + process.env.PATH,
    MOCK_LFS_OID: t.lfsOid,
    MOCK_LFS_CONTENT_BASE64: t.lfsContent.toString('base64'),
    MOCK_PRIMARY_DIR: t.primary,
    MOCK_EXPECT_PRIMARY_REF: 'refs/archive/Brightdesk-Pages/heads/main',
    MOCK_LFS_TRACE: path.join(t.dir, 'lfs-trace.txt'),
  };
}

function run(t, overrides = {}) {
  return spawnSync('bash', [script], {
    encoding: 'utf8',
    cwd: root,
    timeout: 120000,
    env: {
      ...cleanEnv,
      RUNNER_TEMP: path.join(t.dir, 'runner'),
      GITHUB_STEP_SUMMARY: path.join(t.dir, 'summary.md'),
      GITHUB_RUN_ID: '42',
      GITHUB_RUN_ATTEMPT: '1',
      RECOVERY_SNAPSHOT_STAMP: '20261231T000000Z-run42-attempt1',
      RECOVERY_PACKAGE_DIR: t.packageDir,
      ARCHIVE_URL: t.primary,
      ARCHIVE_SSH_URL: t.primary,
      RECOVERY_RECEIPT_TOKEN: '',
      ...overrides,
    },
  });
}

test('returns missing saved refs to primary Archives and records the request and result there', () => {
  const t = setUp();
  try {
    const result = run(t);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(
      git(['--git-dir=' + t.primary, 'rev-parse', 'refs/archive/Brightdesk-Pages/heads/main'], t.dir),
      t.pagesSha,
      'the missing Pages save point must return to primary Archives',
    );
    assert.equal(
      git(['--git-dir=' + t.primary, 'rev-parse', 'refs/archive/Brightdesk-Notes/heads/main'], t.dir),
      t.notesPrimarySha,
      'an existing, different primary ref must never be overwritten',
    );
    const stateDir = path.join(t.dir, 'state-check');
    git(['clone', '-q', '--branch', 'brightdesk-archive-state', t.primary, stateDir], t.dir);
    const saved = JSON.parse(
      fs.readFileSync(path.join(stateDir, 'ARCHIVE-MANIFEST.json'), 'utf8'),
    );
    assert.equal(saved.archive_self_recovery.last_retrieval_request.repository, 'conz20/Brightdesk-Archives');
    assert.equal(saved.archive_self_recovery.last_reconciliation.status, 'completed_with_conflicts');
    assert.equal(saved.archive_self_recovery.last_reconciliation.restored_ref_count, 1);
    assert.equal(saved.archive_self_recovery.last_reconciliation.conflict_ref_count, 3);
    assert.equal(saved.archive_self_recovery.last_reconciliation.conflict_versions_returned, 3);

    const recoveredNoteSnapshots = git([
      '--git-dir=' + t.primary,
      'for-each-ref',
      '--format=%(objectname) %(refname)'
    ], t.dir).split('\n').filter(line =>
      line.includes(' refs/archive/Brightdesk-Notes/snapshots/20261231T000000Z-run42')
    );
    assert.equal(recoveredNoteSnapshots.length, 3,
      'the three conflicting Notes refs must be preserved under distinct snapshots');
    const recoveredNoteShas = new Set(recoveredNoteSnapshots.map(line => line.split(' ')[0]));
    assert.deepEqual(recoveredNoteShas, new Set([t.pagesSha, t.notesCopySha]));
    const recoveredNoteRefs = recoveredNoteSnapshots.map(line => line.slice(41));
    assert.equal(new Set(recoveredNoteRefs).size, 3,
      'multiple conflicts from one repository and branch must not collide on one recovery ref');
    const currentStateSha = git(
      ['--git-dir=' + t.primary, 'rev-parse', 'refs/heads/brightdesk-archive-state'],
      t.dir,
    );
    git(
      ['--git-dir=' + t.primary, 'merge-base', '--is-ancestor', t.stateSha, currentStateSha],
      t.dir,
    );
    const staleCopyStateRefs = git(
      ['--git-dir=' + t.primary, 'for-each-ref', '--format=%(refname)'],
      t.dir,
    ).split('\n').filter(ref =>
      ref.startsWith('refs/brightdesk-recovery/from-copy/heads/brightdesk-archive-state')
    );
    assert.deepEqual(staleCopyStateRefs, [],
      'the primary state branch remains authoritative; stale Copy state pointers are not reintroduced');
    assert.match(fs.readFileSync(path.join(t.dir, 'summary.md'), 'utf8'), /Recovered items returned to primary Archives/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('healthy reconciliation records an in-sync status and returns a private acknowledgement without changing data refs', () => {
  const t = setUp();
  try {
    const healthyRefs = [
      [t.pagesSha, 'refs/archive/Brightdesk-Pages/heads/main'],
      [t.notesCopySha, 'refs/archive/Brightdesk-Notes/heads/main'],
      [t.pagesSha, 'refs/archive/Brightdesk-Notes/snapshots/20261229T000000Z-run10-attempt1/heads/main'],
      [t.notesCopySha, 'refs/archive/Brightdesk-Notes/snapshots/20261230T000000Z-run11-attempt1/heads/main'],
    ];
    for (const [sha, ref] of healthyRefs) {
      git(['--git-dir=' + t.primary, 'update-ref', ref, sha], t.dir);
    }
    const beforeRefs = git(['--git-dir=' + t.primary, 'for-each-ref', '--format=%(objectname) %(refname)'], t.dir)
      .split('\n').sort();
    const beforeState = git(['--git-dir=' + t.primary, 'rev-parse', 'refs/heads/brightdesk-archive-state'], t.dir);
    const result = run(t);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /Emergency copy reconciliation finished: already_in_sync/);
    const afterRefs = git(['--git-dir=' + t.primary, 'for-each-ref', '--format=%(objectname) %(refname)'], t.dir)
      .split('\n').sort();
    const beforeDataRefs = beforeRefs.map(line => line.slice(line.indexOf(' ') + 1)).filter(ref => ref !== 'refs/heads/brightdesk-archive-state').sort();
    const afterDataRefs = afterRefs.map(line => line.slice(line.indexOf(' ') + 1)).filter(ref => ref !== 'refs/heads/brightdesk-archive-state').sort();
    const afterState = git(['--git-dir=' + t.primary, 'rev-parse', 'refs/heads/brightdesk-archive-state'], t.dir);
    assert.deepEqual(afterDataRefs, beforeDataRefs, 'a healthy run must not create or alter data refs');
    assert.notEqual(afterState, beforeState, 'the primary must record the latest exchange status');
    const stateDir = path.join(t.dir, 'state-check');
    git(['clone', '-q', '--branch', 'brightdesk-archive-state', t.primary, stateDir], t.dir);
    const saved = JSON.parse(fs.readFileSync(path.join(stateDir, 'ARCHIVE-MANIFEST.json'), 'utf8'));
    assert.equal(saved.archive_self_recovery.last_reconciliation.status, 'already_in_sync');
    assert.equal(saved.archive_self_recovery.last_reconciliation.restored_ref_count, 0);
    assert.equal(saved.archive_self_recovery.last_reconciliation.existing_primary_refs_overwritten, 0);
    assert.equal(saved.archive_self_recovery.last_retrieval_request.recovery_repository, 'conz20/Brightdesk-Archives-Copy');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('returns LFS payloads before refs and reads them back from primary after the refs exist', () => {
  const t = setUp({ withLfs: true });
  try {
    const mock = createLfsMock(t);
    const result = run(t, mock);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(
      git(['--git-dir=' + t.primary, 'rev-parse', 'refs/archive/Brightdesk-Pages/heads/main'], t.dir),
      t.pagesSha,
    );
    const savedDir = path.join(t.dir, 'state-check-lfs');
    git(['clone', '-q', '--branch', 'brightdesk-archive-state', t.primary, savedDir], t.dir);
    const saved = JSON.parse(fs.readFileSync(path.join(savedDir, 'ARCHIVE-MANIFEST.json'), 'utf8'));
    assert.equal(saved.archive_self_recovery.last_reconciliation.git_lfs_object_count, 1);
    assert.equal(saved.archive_self_recovery.last_reconciliation.git_lfs_transfer, 'passed');
    assert.deepEqual(
      fs.readFileSync(mock.MOCK_LFS_TRACE, 'utf8').trim().split('\\n'),
      ['push', 'list', 'fetch', 'fsck'],
    );
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('read-only live verification exits before reading or changing primary Archives', () => {
  const t = setUp();
  try {
    const before = git(['--git-dir=' + t.primary, 'for-each-ref', '--format=%(objectname) %(refname)'], t.dir)
      .split('\n').sort();
    const result = run(t, { RECOVERY_VERIFY_ONLY: 'true' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const after = git(['--git-dir=' + t.primary, 'for-each-ref', '--format=%(objectname) %(refname)'], t.dir)
      .split('\n').sort();
    assert.deepEqual(after, before, 'read-only verification must not change any primary ref');
    assert.match(fs.readFileSync(path.join(t.dir, 'summary.md'), 'utf8'), /read-only/);
    assert.match(result.stdout, /No primary data was changed/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('rejects a damaged recovery bundle before changing primary Archives', () => {
  const t = setUp();
  try {
    fs.appendFileSync(path.join(t.packageDir, 'Brightdesk-Archives.bundle'), 'damaged');
    const result = run(t);
    assert.notEqual(result.status, 0, result.stdout + result.stderr);
    const refs = git(['--git-dir=' + t.primary, 'for-each-ref', '--format=%(refname)'], t.dir)
      .split('\n').sort();
    assert.deepEqual(
      refs,
      [
        'refs/heads/brightdesk-archive-state',
        'refs/archive/Brightdesk-Notes/heads/main',
        'refs/archive/Brightdesk-Notes/snapshots/20261229T000000Z-run10-attempt1/heads/main',
        'refs/archive/Brightdesk-Notes/snapshots/20261230T000000Z-run11-attempt1/heads/main',
      ].sort(),
      'no recovered refs may be pushed from a damaged package',
    );
    assert.match(result.stdout + result.stderr, /size|checksum|SHA-256/i);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('production workflow verifies with the Archives Rust engine and scopes writes to the two backup repositories', () => {
  assert.match(workflow, /github\.actor == 'conz20'/);
  assert.match(workflow, /github\.event_name == 'push'/);
  assert.match(workflow, /feat\/archives-copy-return-reconciliation-20261231/);
  assert.match(workflow, /vars\.BRIGHTDESK_ARCHIVE_SELF_RECOVERY_ENABLED == 'true'/);
  assert.match(workflow, /permission-contents: read/);
  assert.match(workflow, /repositories: Brightdesk-Archives-Copy/);
  assert.match(workflow, /permission-contents:.*'write'.*'read'/);
  assert.match(workflow, /RECOVERY_VERIFY_ONLY/);
  assert.match(workflow, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /REQUIRE_RECOVERY_ENGINE: 'true'/);
  assert.match(workflow, /cargo build --release --locked/);
  assert.match(workflow, /brightdesk-recovery-engine/);
  assert.match(workflow, /Brightdesk-Archives-Copy/);
  assert.match(workflow, /BRIGHTDESK_ARCHIVE_DEPLOY_KEY/);
  assert.match(workflow, /brightdesk-archive-copy-reconciliation/);
  assert.match(workflow, /group: brightdesk-archive-self-recovery/);
  assert.match(syncWorkflow, /brightdesk-archive-self-recovery/);
  assert.doesNotMatch(workflow, /AI-Feature-Hider/);
});

test('reconciliation never force-pushes and only restores missing refs', () => {
  const source = fs.readFileSync(script, 'utf8');
  assert.doesNotMatch(source, /push[^\\n]*(--force|-f\\s|\\+refs)/);
  assert.match(source, /primary_refs/);
  assert.match(source, /refs\/archive/);
  assert.match(source, /refs\/brightdesk-recovery/);
  assert.match(source, /restore-rehearsal\.git/);
  assert.match(source, /push --quiet --mirror "\$rehearsal"/);
  assert.match(source, /fsck --full --no-reflogs --no-progress/);
  assert.match(source, /cmp -s "\$source_refs" "\$restored_refs"/);
  assert.match(source, /last_retrieval_request/);
  assert.match(source, /last_reconciliation/);
  assert.ok(source.includes('[[ "$ref" == "refs/heads/$STATE_BRANCH" ]] && continue'));
  assert.ok(source.includes('conflict_snapshot_index'));
  assert.ok(source.includes('git lfs push --all primary'));
  assert.ok(source.includes('git lfs fetch --all primary'));
  assert.ok(source.includes('git lfs fsck --objects'));
  assert.ok(source.indexOf('git lfs fetch --all primary') > source.indexOf('git lfs push --all primary'));
  assert.ok(source.indexOf('git lfs fetch --all primary') > source.indexOf('git --git-dir="$copy_git" push --quiet --atomic'));
  assert.ok(source.indexOf('git lfs push --all primary') < source.indexOf('git --git-dir="$copy_git" push --quiet --atomic'),
    'Git LFS objects must be returned before refs that may reference them');
  assert.ok(source.indexOf('git lfs fetch --all primary') > source.indexOf('git lfs push --all primary'),
    'uploaded LFS objects must be read back from primary');
  assert.ok(source.indexOf('git lfs fsck --objects') > source.indexOf('git lfs fetch --all primary'),
    'read-back LFS objects must pass integrity verification');
  assert.ok(source.includes('git_lfs_object_count:$lfs_objects'));
  assert.ok(source.includes('git_lfs_transfer:$lfs_status'));
  assert.ok(source.includes('conflict_run_id'));
  assert.ok(source.includes('receipt_asset_id='));
  assert.ok(source.includes('cmp -s "$receipt" "$work/receipt-readback.json"'));
});
