const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh'), 'utf8');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'), 'utf8');

function readList(name) {
  const prefix = name + '=(';
  const start = script.indexOf(prefix);
  assert.notEqual(start, -1, 'Missing ' + name + ' list');
  const open = start + prefix.length;
  const close = script.indexOf(')', open);
  assert.notEqual(close, -1, 'Unclosed ' + name + ' list');
  return script.slice(open, close).trim().split(/\s+/);
}

test('archive job covers exactly the 28 non-archive repositories', () => {
  const repositories = readList('repos');
  assert.equal(repositories.length, 28);
  assert.equal(new Set(repositories).size, 28);
  assert.ok(!repositories.includes('Brightdesk-Archives'));
  assert.ok(repositories.includes('Brightdesk-Resource-Delivery'));
});

test('source allowlist matches the current 27-public / 1-private working split', () => {
  const repositories = readList('repos');
  const privateRepositories = readList('private_repos');
  assert.deepEqual(privateRepositories, ['Brightdesk-Lists']);
  assert.ok(privateRepositories.every(repository => repositories.includes(repository)));
  assert.equal(repositories.length - privateRepositories.length, 27);
});

test('mirror workflow mints a short-lived GitHub App token for source reads only', () => {
  assert.match(workflow, /actions\/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc # v3\.4\.0/);
  assert.match(workflow, /client-id: \$\{\{ vars\.BRIGHTDESK_APP_ID \}\}/);
  assert.match(workflow, /private-key: \$\{\{ secrets\.BRIGHTDESK_APP_PRIVATE_KEY \}\}/);
  const sourceTokenStep = workflow.split('      - name: Create a short-lived Contents read-only token for the one private source repository')[1]
    ?.split('      - name: Configure the Archive-only SSH deploy key')[0] ?? '';
  assert.ok(sourceTokenStep, 'The mirror must request a token specifically for its private source');
  assert.deepEqual(sourceTokenStep.match(/Brightdesk-[A-Za-z-]+/g), ['Brightdesk-Lists'],
    'The source token must reach only the repository that is still private');
  assert.match(workflow, /permission-contents: read/);
  assert.doesNotMatch(workflow, /repositories: Brightdesk-Archives[\s\S]*permission-contents: write/);
  assert.match(workflow, /secrets\.BRIGHTDESK_ARCHIVE_DEPLOY_KEY/);
});

test('separate least-privilege credentials are used for source reads and Archive SSH writes', () => {
  assert.match(script, /SOURCE_READ_TOKEN/);
  assert.match(script, /ARCHIVE_SSH_KEY_PATH/);
  assert.match(script, /GIT_SSH_COMMAND/);
  assert.doesNotMatch(script, /ARCHIVE_WRITE_TOKEN/);
  assert.doesNotMatch(script, /archive-askpass/);
  assert.doesNotMatch(script, /x-access-token:[^\s@]+@github\.com/);
});


test('mirror fetches and publishes Git LFS objects instead of backing up pointer files only', () => {
  assert.match(script, /lfs ls-files --all/);
  assert.match(script, /lfs fetch --all origin/);
  assert.match(script, /lfs push --all archive/);
  assert.match(script, /LFS/);
});

test('each repository is fetched into a fresh bare Archive read-back repository and fsck-checked', () => {
  assert.match(script, /git init --bare --quiet "\$verify_dir"/);
  assert.match(script, /lfs ls-files --all/);
  assert.match(script, /lfs ls-files --all/);
  assert.match(script, /refs\/verify\/\$verify_suffix/);
  assert.match(script, /Fresh Archive read-back object integrity failed/);
});

test('the archive manifest is promoted only after a complete 28-repository full mirror', () => {
  const failureGate = script.indexOf('if (( failures > 0 )); then');
  const manifestUpdate = script.indexOf('manifest_path=');
  assert.ok(failureGate >= 0 && manifestUpdate > failureGate, 'The failure gate must precede manifest updates');
  assert.match(script, /if \(\( succeeded > 0 \)\) && \[\[ "\$only_changed" != "true" \]\]/);
  assert.match(script, /source_repo_count="\$\{#repos\[@\]\}"/);
  assert.match(script, /"\$succeeded" -ne "\$source_repo_count"/);
  assert.match(script, /portfolio_repo_count="\$\(\(source_repo_count \+ 1\)\)"/);
  assert.match(script, /repository_count == \$expected_count/);
  assert.match(script, /baseline_status = "verified"/);
  assert.match(script, /last_verified_backup_snapshot_namespace/);
  assert.match(script, /manifest-readback/);
  assert.match(script, /cmp -s "\$work\/manifest-updated\.json"/);
});


test('Archive metadata is seeded and persisted only on the dedicated state branch', () => {
  assert.match(script, /ARCHIVE_STATE_BRANCH=["']brightdesk-archive-state["']/);
  assert.match(script, /checkout[^\n]*--orphan/);
  assert.match(script, /HEAD:\$ARCHIVE_STATE_BRANCH/);
  assert.match(script, /VERSION-REGISTER\.json/);
  assert.match(script, /ARCHIVE-MANIFEST\.json/);
  assert.match(script, /FETCH_HEAD:VERSION-REGISTER\.json/);
  assert.match(script, /FETCH_HEAD:ARCHIVE-MANIFEST\.json/);
  assert.doesNotMatch(script, /HEAD:main/);
  assert.doesNotMatch(script, /fetch --quiet origin main/);
});

test('the deploy-key write probe works from a shallow checkout and leaves no ref behind', () => {
  const os = require('node:os');
  const marker = '- name: Verify Archive-only deploy-key write access and remove the probe';
  const stepStart = workflow.indexOf(marker);
  assert.notEqual(stepStart, -1, 'Missing the deploy-key write-probe step');
  const runStart = workflow.indexOf('run: |\n', stepStart) + 'run: |\n'.length;
  const stepEnd = workflow.indexOf('\n      - name:', runStart);
  const body = workflow.slice(runStart, stepEnd).split('\n').map((line) => line.replace(/^ {10}/, '')).join('\n');
  assert.doesNotMatch(body, /"HEAD:\$probe_ref"/, 'The probe must not push the shallow checkout HEAD');

  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-probe-'));
  try {
    const git = (args, cwd) => {
      const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
      assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
      return result.stdout.trim();
    };
    const source = path.join(work, 'source');
    const archive = path.join(work, 'archive.git');
    const shallow = path.join(work, 'shallow');
    git(['init', '-q', source], work);
    for (const n of ['1', '2', '3']) {
      fs.writeFileSync(path.join(source, 'f'), n);
      git(['add', 'f'], source);
      git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'c' + n], source);
    }
    git(['init', '-q', '--bare', archive], work);
    git(['clone', '-q', '--depth', '1', 'file://' + source, shallow], work);
    assert.ok(archive.startsWith(work) && shallow.startsWith(work), 'Test repositories must stay in the temporary folder');

    const probe = body.replace(/^archive_url=.*$/m, 'archive_url=' + JSON.stringify(archive));
    assert.notEqual(probe, body, 'The probe must set archive_url on its own line');
    const result = spawnSync('bash', ['-c', probe], {
      cwd: shallow, encoding: 'utf8', env: { ...env, GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '1' },
    });
    assert.equal(result.status, 0, 'The write probe failed from a shallow checkout: ' + result.stderr);
    assert.match(result.stdout, /PASS: Archive-only deploy key can write and remove a temporary Archive ref\./);
    assert.equal(git(['for-each-ref'], archive), '', 'The probe must remove its temporary ref');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('pull-request validation cannot cancel a scheduled or manual mirror run', () => {
  const block = workflow.match(/\nconcurrency:\n([\s\S]*?)\n\njobs:/)?.[1] ?? '';
  const group = block.match(/^\s*group:\s*(.+)$/m)?.[1] ?? '';
  assert.match(group, /github\.event_name == 'pull_request' && format\('brightdesk-archive-sync-pr-\{0\}', github\.event\.pull_request\.number\)/,
    'Pull-request validation must use its own per-PR concurrency group');
  assert.match(group, /\|\| 'brightdesk-archive-self-recovery' \}\}$/,
    'Scheduled and manual mirror runs must keep the single shared mirror group');
  assert.match(block, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/,
    'Only superseded pull-request validation may be cancelled; a running mirror never is');
});

test('archive sync shell script passes Bash syntax validation', () => {
  const scriptPath = path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh');
  const result = spawnSync('bash', ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || 'bash -n failed');
});

test('every backup attempt gets a unique snapshot namespace', () => {
  assert.match(script, /GITHUB_RUN_ID/);
  assert.match(script, /GITHUB_RUN_ATTEMPT/);
  assert.match(script, /snapshots/);
});

test('stable refs may advance but timestamped snapshots are never force-pushed', () => {
  assert.match(script, /\+refs\/heads\/\*:refs\/archive\/\$repo\/heads\/\*/);
  assert.match(script, /refs\/archive\/\$repo\/snapshots\/\$stamp\/\*:refs\/archive\/\$repo\/snapshots\/\$stamp\/\*/);
  assert.doesNotMatch(script, /\+refs\/archive\/\$repo\/snapshots/);
  assert.match(script, /not pruned from the recovery archive/);
});

test('each current-run archive ref is checked by exact name and SHA, not total count', () => {
  assert.match(script, /ls-remote --refs archive/);
  assert.match(script, /awk -v target="\$expected_ref"/);
  assert.match(script, /actual_sha.*expected_sha/s);
  assert.doesNotMatch(script, /actual_refs=/);
});

test('required archive validation status is present for every pull request', () => {
  assert.match(workflow, /pull_request:\s*\n\s*branches: \[[^\]]*\bmain\b[^\]]*\]/);
  const pullRequestEvent = workflow.split('  pull_request:')[1]?.split('  schedule:')[0] ?? '';
  assert.doesNotMatch(pullRequestEvent, /paths:/);
  assert.match(workflow, /name: Validate archive sync workflow and script/);
  assert.match(workflow, /if: github\.event_name == 'pull_request'/);
});

test('mirror secrets are available only to the main-branch mirror job', () => {
  assert.match(workflow, /github\.event_name == 'pull_request'/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /github\.actor == 'conz20'/);
  assert.ok(workflow.includes("vars.BRIGHTDESK_ARCHIVE_BACKUP_ENABLED == 'true'"), 'Scheduled/manual mirror stays disabled until owner setup is complete');
  assert.match(workflow, /SOURCE_READ_TOKEN:/);
  assert.match(workflow, /secrets\.BRIGHTDESK_ARCHIVE_DEPLOY_KEY/);
  assert.match(workflow, /ARCHIVE_SSH_KEY_PATH/);
  assert.match(workflow, /expected_fingerprint=.*SHA256:owWXeS5hlzSZFCK0uvZBShTxCvp5uzj6U\/Gt62Jn2ic/,
    'The live mirror must accept only the approved Archive deploy-key fingerprint');
  assert.match(workflow, /fingerprint.*expected_fingerprint/,
    'The live mirror must compare the supplied key fingerprint before connecting');
  assert.doesNotMatch(workflow, /ARCHIVE_WRITE_TOKEN/);
  assert.match(workflow, /persist-credentials: false/);
});

test('portfolio backups run once daily at 08:37 Australia/Sydney on a standard public runner', () => {
  assert.ok(workflow.includes('cron: "37 8 * * *"'));
  assert.ok(workflow.includes('timezone: "Australia/Sydney"'));
  assert.match(workflow, /runs-on: ubuntu-latest/);
  assert.doesNotMatch(workflow, /cron: "3\/5 \* \* \* \*"/);
  assert.doesNotMatch(workflow, /cron: "17 \*\/6 \* \* \*"/);
});


test('change-aware archive mode checks source branch and tag SHAs before cloning', () => {
  assert.match(script, /ONLY_CHANGED/);
  assert.match(script, /git ls-remote --refs/);
  assert.match(script, /refs\/archive\/\$repo\/heads/);
  assert.match(script, /refs\/archive\/\$repo\/tags/);
  assert.match(script, /No source changes detected/);
  assert.match(script, /UNCHANGED/);
  assert.match(script, /archived_refs\[\$stable_ref\]/);
  const changeCheck = script.indexOf('if [[ "$only_changed" == "true" ]]');
  const noChangeExit = script.indexOf('No source changes detected');
  const firstClone = script.indexOf('git clone --bare');
  assert.ok(changeCheck >= 0 && noChangeExit > changeCheck && firstClone > noChangeExit, 'No-change exit must happen before any repository clone');
  assert.match(script, /refs\/heads\/\*.*refs\/tags\/\*/s);
});

test('unchanged five-minute check exits before cloning any repository', () => {
  const os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-archive-noop-'));
  const deployKeyPath = path.join(temp, 'deploy-key');
  fs.writeFileSync(deployKeyPath, 'test-deploy-key');
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  const callLog = path.join(temp, 'calls.log');
  const summary = path.join(temp, 'summary.md');
  const mockGit = path.join(bin, 'git');
  const mock = [
    '#!/bin/bash',
    'set -euo pipefail',
    'echo "$*" >> "$GIT_CALL_LOG"',
    'if [[ "$1" == "ls-remote" ]]; then',
    '  if [[ "$3" == *Brightdesk-Archives.git ]]; then',
    '    pattern="$4"',
    '    rest="${pattern#refs/archive/}"',
    '    repository="${rest%%/*}"',
    '    printf "%s\\trefs/archive/%s/heads/main\\n" "$GIT_TEST_SHA" "$repository"',
    '  else',
    '    printf "%s\\trefs/heads/main\\n" "$GIT_TEST_SHA"',
    '  fi',
    '  exit 0',
    'fi',
    'echo "Unexpected git command: $*" >&2',
    'exit 99',
  ].join('\n');
  fs.writeFileSync(mockGit, mock);
  fs.chmodSync(mockGit, 0o755);
  // GitHub answers an unsigned request with 401 for a private repository.
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\nprintf 401\n', { mode: 0o755 });
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, RUNNER_TEMP: path.join(temp, 'runner'),
        GITHUB_STEP_SUMMARY: summary, GITHUB_RUN_ID: 'test-1', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_SSH_KEY_PATH: deployKeyPath, GIT_SSH_COMMAND: 'ssh -i ' + deployKeyPath,
        ONLY_CHANGED: 'true', GIT_TEST_SHA: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', GIT_CALL_LOG: callLog },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /No source changes detected/);
    assert.match(fs.readFileSync(summary, 'utf8'), /Repositories changed: 0/);
    assert.match(fs.readFileSync(summary, 'utf8'), /Repositories checked: 28/);
    const calls = fs.readFileSync(callLog, 'utf8').trim().split('\n');
    assert.equal(calls.length, 56);
    assert.ok(calls.every(call => call.startsWith('ls-remote --refs ')));
    assert.ok(!calls.some(call => call.includes('clone')));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});


test('Brightdesk-Archives is backed up as a private Git bundle in Brightdesk-Archives-Copy', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  assert.ok(fs.existsSync(backupPath), 'A separate archive self-recovery script must exist');
  const backup = fs.readFileSync(backupPath, 'utf8');
  assert.match(backup, /ARCHIVE_READ_TOKEN/);
  assert.match(backup, /ARCHIVE_STATE_BRANCH=["']brightdesk-archive-state["']/);
  assert.match(backup, /ARCHIVE_SSH_KEY_PATH/);
  assert.match(backup, /GIT_SSH_COMMAND/);
  assert.doesNotMatch(backup, /ARCHIVE_MANIFEST_WRITE_TOKEN/);
  assert.match(backup, /RECOVERY_WRITE_TOKEN/);
  assert.match(backup, /git clone --mirror/);
  assert.match(backup, /bundle create/);
  assert.match(backup, /git bundle verify/);
  assert.match(backup, /fsck --full/);
  assert.match(backup, /sha256sum/);
  assert.match(backup, /Brightdesk-Archives-Copy/);
  assert.match(backup, /upload_url/);
  assert.match(backup, /read-back/i);
  assert.match(backup, /cmp -s/);
  assert.match(backup, /cmp -s/);
  assert.match(backup, /archive_self_recovery/);
  assert.match(backup, /archive-manifest-readback/);
  assert.match(backup, /HEAD:\$ARCHIVE_STATE_BRANCH/);
  assert.doesNotMatch(backup, /branch:"main"/);
  assert.doesNotMatch(backup, /\\?ref=main/);
  assert.match(backup, /git clone --mirror.*bundle|bundle.*git clone --mirror/s);
  assert.match(backup, /2147483647/);
  assert.doesNotMatch(backup, /Brightdesk-Pages\/releases|github\.com\/conz20\/Brightdesk-Pages/);
});

test('private Archive self-recovery includes, chunks and independently verifies every Git LFS payload', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  const backup = fs.readFileSync(backupPath, 'utf8');

  assert.match(backup, /git -C "\$archive_dir" lfs fetch --all origin/,
    'Self-recovery must fetch the payloads referenced by every Archive ref');
  assert.match(backup, /git -C "\$archive_dir" lfs ls-files --all --long/,
    'Self-recovery must inventory LFS pointers across every Archive ref');
  assert.match(backup, /sha256sum "\$object_path"/,
    'Each fetched payload must match its content-addressed SHA-256');
  assert.match(backup, /tar --sort=name --mtime='@0'/,
    'The separate LFS payload archive must have deterministic contents');
  assert.match(backup, /split --bytes="\$LFS_CHUNK_BYTES"/,
    'The LFS archive must be split below GitHub release-asset size limits');
  assert.match(backup, /all_uploaded_git_lfs_parts_read_back_and_sha256_checked/,
    'The recovery manifest must record completed remote LFS-part verification');
  assert.match(backup, /local-lfs-restore/,
    'The local LFS payload archive must be extracted and checked before upload');
  assert.match(backup, /remote-lfs-restore/,
    'The uploaded LFS parts must be reassembled and restored after download');
  assert.match(backup, /The local Git LFS payload archive did not restore an exact object/,
    'The local round-trip must verify every restored object ID and size');
  assert.match(backup, /The downloaded Git LFS archive restored an unexpected number of payloads/,
    'The remote round-trip must verify the exact restored object count');
  assert.doesNotMatch(backup, /Git LFS objects are not contained in a Git bundle and require separate handling/,
    'The recovery manifest must no longer classify LFS payloads as excluded');
});

test('private recovery manifest and release publication wait for complete Git and LFS read-back restores', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  const backup = fs.readFileSync(backupPath, 'utf8');

  const lfsRestore = backup.indexOf('The downloaded Git LFS archive restored an unexpected number of payloads.');
  const bundleRestore = backup.indexOf('if ! git -C "$restore_dir" fsck --full --no-reflogs > "$work/remote-restore-fsck.log" 2>&1; then');
  const exactRefs = backup.indexOf('diff -u "$work/expected-refs.txt" "$work/remote-restore-refs.txt"');
  const manifestCreate = backup.indexOf('schema_version: 2');
  const manifestUpload = backup.indexOf('manifest_upload="$(upload_asset "$manifest" "Brightdesk-Archives.recovery.json")"');
  const manifestReadback = backup.indexOf('if ! cmp -s "$manifest" "$manifest_restore"; then');
  const releasePublish = backup.indexOf("--data '{\"draft\":false,\"prerelease\":true}'");

  assert.ok(lfsRestore >= 0, 'The uploaded LFS chunks must be restored and checked before publication');
  assert.ok(bundleRestore >= 0, 'The uploaded Git bundle must be freshly restored and fsck-checked');
  assert.ok(lfsRestore >= 0, 'The uploaded LFS archive must be restored and checked');
  assert.ok(manifestCreate > lfsRestore, 'The LFS payload restore must finish before recovery manifest creation');
  assert.ok(exactRefs > bundleRestore, 'The restored Git bundle must reproduce every exact ref SHA');
  assert.ok(manifestCreate > exactRefs, 'The recovery manifest must be created after the Git restore');
  assert.ok(manifestUpload > manifestCreate, 'The verified manifest must be uploaded after it is created');
  assert.ok(manifestReadback > manifestUpload, 'The uploaded recovery manifest must be read back byte-for-byte');
  assert.ok(releasePublish > manifestReadback, 'The private recovery release must be published only after the manifest read-back');
});

test('failed private self-recovery attempts delete unfinished draft releases and temporary tags', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  const backup = fs.readFileSync(backupPath, 'utf8');

  assert.match(backup, /release_published=false/,
    'The recovery release must start in an unpublished state');
  assert.match(backup, /cleanup\(\) \{/,
    'Self-recovery must install a dedicated failure cleanup handler');
  assert.match(backup, /trap cleanup EXIT/,
    'Failure cleanup must run on every normal shell exit path');
  assert.match(backup, /release_published.*!=.*true/,
    'Cleanup must preserve a release after verification and publication succeed');
  assert.ok(backup.includes('--request DELETE'), 'Failure cleanup must issue DELETE requests');
  assert.ok(backup.includes('/releases/$release_id'),
    'An unpublished recovery draft must be deleted after a failure');
  assert.ok(backup.includes('/git/refs/tags/$encoded_release_tag'),
    'The tag created for a deleted draft recovery release must also be removed');
  assert.match(backup, /release_published=true/,
    'The cleanup handler must be disarmed from deleting a fully verified release');
});

test('private archive self-recovery runs daily and manually on GitHub-hosted runners only', () => {
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml');
  assert.ok(fs.existsSync(workflowPath), 'The private archive self-recovery workflow must exist');
  const source = fs.readFileSync(workflowPath, 'utf8');
  assert.ok(source.includes('cron: "17 3 * * *"'));
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /github\.ref == 'refs\/heads\/main'/);
  assert.match(source, /github\.actor == 'conz20'/);
  assert.match(source, /vars\.BRIGHTDESK_ARCHIVE_SELF_RECOVERY_ENABLED == 'true'/, 'Daily/manual self-recovery must stay disabled until owner setup is complete');
  assert.match(source, /runs-on: ubuntu-latest/);
  assert.match(source, /timeout-minutes: 55/, 'Self-recovery must stop before its one-hour App token expires');
  assert.match(source, /ARCHIVE_READ_TOKEN:/);
  assert.match(source, /ARCHIVE_SSH_KEY_PATH/);
  assert.match(source, /GIT_SSH_COMMAND/);
  assert.match(source, /secrets\.BRIGHTDESK_ARCHIVE_DEPLOY_KEY/);
  assert.doesNotMatch(source, /ARCHIVE_MANIFEST_WRITE_TOKEN/);
  assert.doesNotMatch(source, /id: archive-manifest-token/);
  assert.match(source, /RECOVERY_WRITE_TOKEN:/);
  assert.match(source, /repositories: Brightdesk-Archives-Copy[\s\S]*permission-contents: write/);
  assert.doesNotMatch(source, /pull_request:/);
  assert.doesNotMatch(source, /self-hosted/);
});

test('primary mirror and self-recovery validate the Archive deploy-key fingerprint and preserve the private-key newline', () => {
  const syncWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'),
    'utf8'
  );
  const recoveryWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml'),
    'utf8'
  );
  const expectedFingerprint = 'SHA256:owWXeS5hlzSZFCK0uvZBShTxCvp5uzj6U/Gt62Jn2ic';
  for (const [name, source] of [['primary mirror', syncWorkflow], ['self-recovery', recoveryWorkflow]]) {
    assert.ok(source.includes("printf '%s\\n' \"$ARCHIVE_DEPLOY_KEY\""), name + ' must write the private key with a real newline');
    assert.ok(source.includes("expected_fingerprint=\"" + expectedFingerprint + "\""), name + ' must pin the approved Archive deploy-key fingerprint');
    assert.match(source, /ssh-keygen -y -P '' -f "\$key_path"/,
      name + ' must parse the unencrypted private key non-interactively before use');
  }
});

test('archive self-recovery script validates Bash syntax', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  assert.ok(fs.existsSync(backupPath), 'The archive self-recovery script must exist');
  const result = spawnSync('bash', ['-n', backupPath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || 'archive self-recovery bash -n failed');
});


test('changed-only mode clones and snapshots only repositories whose refs changed', () => {
  const os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-archive-changed-'));
  const deployKeyPath = path.join(temp, 'deploy-key');
  fs.writeFileSync(deployKeyPath, 'test-deploy-key');
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  const callLog = path.join(temp, 'calls.log');
  const summary = path.join(temp, 'summary.md');
  const mockGit = path.join(bin, 'git');
  const mock = [
    '#!/bin/bash',
    'set -euo pipefail',
    'printf "%s\\n" "$*" >> "$GIT_CALL_LOG"',
    'if [[ "$1" == "ls-remote" ]]; then',
    '  url="$3"',
    '  if [[ "$url" == *Brightdesk-Archives.git ]]; then',
    '    rest="${4#refs/archive/}"',
    '    repository="${rest%%/*}"',
    '    sha="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"',
    '',
    '    printf "%s\\trefs/archive/%s/heads/main\\n" "$sha" "$repository"',
    '  else',
    '    repository="${url##*/}"',
    '    repository="${repository%.git}"',
    '    sha="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"',
    '    if [[ "$repository" == "Brightdesk-Sheets" ]]; then sha="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"; fi',
    '    printf "%s\\trefs/heads/main\\n" "$sha"',
    '  fi',
    '  exit 0',
    'fi',
    'if [[ "$1" == "init" ]]; then',
    '  target="${!#}"',
    '  mkdir -p "$target"',
    '  exit 0',
    'fi',
    'if [[ "$1" == "clone" ]]; then',
    '  target="${!#}"',
    '  mkdir -p "$target"',
    '  exit 0',
    'fi',
    'if [[ "$1" == "-C" ]]; then',
    '  dir="$2"',
    '  repository="$(basename "$dir" .git)"',
    '  repository="${repository%%.*}"',
    '  case "$3" in',
    '    fsck) exit 0 ;;',
    '    for-each-ref) printf "refs/heads/main\\n"; exit 0 ;;',
    '    rev-parse)',
    '      if [[ "$repository" == "Brightdesk-Sheets" ]]; then printf "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\\n";',
    '      else printf "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\n"; fi',
    '      exit 0 ;;',
    '    update-ref)',
    '      printf "%s %s\\n" "$5" "$4" > "$dir/.mock-snapshot"',
    '      exit 0 ;;',
    '    remote|push|fetch) exit 0 ;;',
    '    lfs)', 
    '      if [[ "$4" == "ls-files" ]]; then exit 0; fi',
    '      echo "Unexpected mock Git LFS command: $*" >&2; exit 98 ;;',
    '    ls-remote)',
    '      sha="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"',
    '      if [[ "$repository" == "Brightdesk-Sheets" ]]; then sha="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"; fi',
    '      printf "%s\\trefs/archive/%s/heads/main\\n" "$sha" "$repository"',
    '      cat "$dir/.mock-snapshot"',
    '      exit 0 ;;',
    '  esac',
    'fi',
    'echo "Unexpected git command: $*" >&2',
    'exit 99',
  ].join('\n');
  fs.writeFileSync(mockGit, mock);
  fs.chmodSync(mockGit, 0o755);
  // GitHub answers an unsigned request with 401 for a private repository.
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\nprintf 401\n', { mode: 0o755 });
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH,
        RUNNER_TEMP: path.join(temp, 'runner'), GITHUB_STEP_SUMMARY: summary,
        GITHUB_RUN_ID: 'changed-test', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_SSH_KEY_PATH: deployKeyPath, GIT_SSH_COMMAND: 'ssh -i ' + deployKeyPath,
        ONLY_CHANGED: 'true', GIT_CALL_LOG: callLog },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /All 1 changed source repositories were mirrored/);
    const calls = fs.readFileSync(callLog, 'utf8').trim().split('\n');
    const clones = calls.filter(call => call.startsWith('clone '));
    assert.equal(clones.length, 1, 'Only the changed source repository should be cloned');
    assert.match(clones[0], /Brightdesk-Sheets\.git/);
    assert.ok(!clones.some(call => /Brightdesk-(?!Sheets)/.test(call)));
    const written = fs.readFileSync(summary, 'utf8');
    assert.match(written, /Repositories changed and archived: 1/);
    assert.match(written, /Unchanged repositories skipped: 27/);
    assert.match(written, /Repositories archived and SHA-verified: 1/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('changed-only mode fails closed before cloning when any source ref scan fails', () => {
  const os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-archive-scan-failure-'));
  const deployKeyPath = path.join(temp, 'deploy-key');
  fs.writeFileSync(deployKeyPath, 'test-deploy-key');
  const bin = path.join(temp, 'bin');
  fs.mkdirSync(bin);
  const callLog = path.join(temp, 'calls.log');
  const summary = path.join(temp, 'summary.md');
  const mockGit = path.join(bin, 'git');
  const mock = [
    '#!/bin/bash',
    'set -euo pipefail',
    'printf "%s\\n" "$*" >> "$GIT_CALL_LOG"',
    'if [[ "$1" == "ls-remote" ]]; then',
    '  url="$3"',
    '  if [[ "$url" != *Brightdesk-Archives.git && "$url" == *Brightdesk-Sheets.git ]]; then exit 9; fi',
    '  if [[ "$url" == *Brightdesk-Archives.git ]]; then',
    '    rest="${4#refs/archive/}"',
    '    repository="${rest%%/*}"',
    '    printf "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\trefs/archive/%s/heads/main\\n" "$repository"',
    '  else',
    '    printf "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\\trefs/heads/main\\n"',
    '  fi',
    '  exit 0',
    'fi',
    'if [[ "$1" == "clone" ]]; then echo "unexpected clone" >&2; exit 99; fi',
    'echo "Unexpected git command: $*" >&2',
    'exit 99',
  ].join('\n');
  fs.writeFileSync(mockGit, mock);
  fs.chmodSync(mockGit, 0o755);
  // GitHub answers an unsigned request with 401 for a private repository.
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\nprintf 401\n', { mode: 0o755 });
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH,
        RUNNER_TEMP: path.join(temp, 'runner'), GITHUB_STEP_SUMMARY: summary,
        GITHUB_RUN_ID: 'scan-failure-test', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_SSH_KEY_PATH: deployKeyPath, GIT_SSH_COMMAND: 'ssh -i ' + deployKeyPath,
        ONLY_CHANGED: 'true', GIT_CALL_LOG: callLog },
    });
    assert.notEqual(result.status, 0, 'A failed ref scan must fail the changed-only job');
    assert.match(result.stderr + result.stdout, /Could not inspect current source refs for Brightdesk-Sheets/);
    const calls = fs.readFileSync(callLog, 'utf8').trim().split('\n');
    assert.ok(!calls.some(call => call.startsWith('clone ')), 'No repository may be cloned after a failed scan');
    assert.ok(!calls.some(call => call.includes('push')), 'No archive refs may be written after a failed scan');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('daily Archive self-recovery remains staggered after the daily portfolio mirror', () => {
  const syncWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'),
    'utf8'
  );
  const recoveryWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml'),
    'utf8'
  );
  assert.ok(syncWorkflow.includes('cron: "37 8 * * *"'));
  assert.ok(syncWorkflow.includes('timezone: "Australia/Sydney"'));
  assert.match(syncWorkflow, /timeout-minutes: 55/);
  assert.ok(recoveryWorkflow.includes('cron: "17 3 * * *"'));
  assert.ok(!recoveryWorkflow.includes('cron: "17 1 * * *"'));
});

test('Archive self-recovery fails closed when live refs move during bundle creation or remote verification', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  const backup = fs.readFileSync(backupPath, 'utf8');
  assert.match(backup, /verify_archive_refs_unchanged/);
  assert.match(backup, /verify_archive_refs_unchanged "after source and LFS object fetch"/);
  assert.match(backup, /verify_archive_refs_unchanged "after uploaded bundle verification"/);
  assert.ok(backup.includes('git ls-remote --refs "$ARCHIVE_URL"'));
  assert.match(backup, /Archive refs changed during self-recovery/);
  const afterCloneCheck = backup.indexOf('verify_archive_refs_unchanged "after source and LFS object fetch"');
  const bundleCreation = backup.indexOf('git -C "$archive_dir" bundle create');
  const afterReadBackCheck = backup.indexOf('verify_archive_refs_unchanged "after uploaded bundle verification"');
  const releasePublication = backup.indexOf('release_final="$(curl');
  assert.ok(afterCloneCheck >= 0 && afterCloneCheck < bundleCreation);
  assert.ok(afterReadBackCheck >= 0 && afterReadBackCheck < releasePublication);
});

test('exact-head private PR matrix is not triggered by README-only changes', () => {
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-exact-head-product-pr-validation.yml');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  const triggerBlock = workflow.slice(0, workflow.indexOf('\npermissions:'));
  assert.ok(triggerBlock.includes("brightdesk-product-pr-validation.json"));
  assert.ok(!triggerBlock.includes("README.md"));
  assert.ok(!triggerBlock.includes("brightdesk-exact-head-product-pr-validation.yml"));
  assert.ok(workflow.includes("permission-contents: read"));
});


test('public archive workflow logs omit private repository names, refs and checksums', () => {
  const sync = fs.readFileSync(path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh'), 'utf8');
  const diagnostic = fs.readFileSync(path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'), 'utf8');
  const recovery = fs.readFileSync(path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh'), 'utf8');
  const syncOutput = sync.split('\n').filter(line =>
    (line.includes('echo ') || line.includes('printf ')) &&
    (line.includes('GITHUB_STEP_SUMMARY') || line.includes('::error::') || line.includes('::group::'))
  ).join('\n');
  assert.match(sync, /repo_label/);
  assert.match(sync, /display_repo/);
  assert.doesNotMatch(syncOutput, /\$repo|\$expected_ref/);
  assert.doesNotMatch(syncOutput, /\$manifest_commit_sha|\$main_sha|\$expected_sha|Manifest commit:/);
  const diagnosticOutput = diagnostic.split('\n').filter(line => line.includes('echo ')).join('\n');
  assert.doesNotMatch(diagnosticOutput, /\$repository/);
  assert.match(diagnostic, /Private source %02d/);
  assert.match(recovery, /This public workflow summary intentionally omits private refs, commit SHAs, checksums, release tags and asset identifiers/);
  assert.doesNotMatch(recovery, /echo .*bundle_sha256|echo .*release_tag|echo .*manifest_commit_sha/);
});

test('backup and recovery workflows have identifiable run names for the watchdog', () => {
  assert.match(workflow, /run-name: Brightdesk archive/);
  const recovery = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml'),
    'utf8'
  );
  assert.match(recovery, /run-name: Brightdesk archive self-recovery/);
});

test('GitHub-hosted watchdog checks full-mirror and self-recovery freshness without exposing private details', () => {
  const scriptPath = path.join(root, 'scripts', 'brightdesk-archive', 'watchdog.sh');
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-watchdog.yml');
  assert.ok(fs.existsSync(scriptPath), 'The archive watchdog script must exist');
  assert.ok(fs.existsSync(workflowPath), 'The archive watchdog workflow must exist');
  const watchdog = fs.readFileSync(scriptPath, 'utf8');
  const source = fs.readFileSync(workflowPath, 'utf8');
  const syntax = spawnSync('bash', ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || 'archive watchdog Bash syntax failed');
  assert.match(watchdog, /FULL_MIRROR_MAX_AGE_SECONDS=108000/);
  assert.match(watchdog, /SELF_RECOVERY_MAX_AGE_SECONDS=108000/);
  assert.match(watchdog, /display_title/);
  assert.match(watchdog, /EVENT_CONCLUSION/);
  assert.match(watchdog, /Brightdesk archive automation needs attention/);
  assert.match(watchdog, /gh api --method POST/);
  assert.match(watchdog, /gh api --method PATCH/);
  assert.doesNotMatch(watchdog, /Brightdesk-Notes|Brightdesk-AI|Brightdesk-Database|SOURCE_READ_TOKEN|ARCHIVE_WRITE_TOKEN/);
  assert.doesNotMatch(watchdog, /set -x|echo .*GH_TOKEN/);
  assert.ok(source.includes('cron: "37 * * * *"'));
  assert.match(source, /workflow_run:/);
  assert.match(source, /actions: read/);
  assert.match(source, /issues: write/);
  assert.match(source, /GH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/);
  assert.match(source, /vars\.BRIGHTDESK_ARCHIVE_WATCHDOG_ENABLED != 'false'/,
    'alerts must be on unless the owner turns them off; an unset switch once left them off for a month');
  assert.doesNotMatch(source, /pull_request:/);
  assert.doesNotMatch(source, /self-hosted/);
});

test('archive App-token diagnostic verifies scoped repository access and both write paths', () => {
  const scriptPath = path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh');
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-write-diagnostic.yml');
  assert.ok(fs.existsSync(scriptPath), 'An archive App-token diagnostic script must exist');
  assert.ok(fs.existsSync(workflowPath), 'An archive App-token diagnostic workflow must exist');
  const diagnostic = fs.readFileSync(scriptPath, 'utf8');
  const source = fs.readFileSync(workflowPath, 'utf8');
  const syntax = spawnSync('bash', ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || 'archive App-token diagnostic Bash syntax failed');
  assert.match(diagnostic, /ARCHIVE_REPOSITORY="conz20\/Brightdesk-Archives"/);
  assert.match(diagnostic, /api_request/);
  assert.match(diagnostic, /RECOVERY_REPOSITORY="conz20\/Brightdesk-Archives-Copy"/);
  assert.match(diagnostic, /api_probe_ref=/);
  assert.match(diagnostic, /git_probe_ref=/);
  assert.match(diagnostic, /git_probe_name="refs\/archive\/__diagnostics__\//);
  assert.match(diagnostic, /GIT_ASKPASS/);
  assert.match(diagnostic, /cleanup/);
  assert.match(diagnostic, /SOURCE_READ_TOKEN/);
  assert.doesNotMatch(diagnostic, /GET \/user/);
  assert.doesNotMatch(diagnostic, /set -x/);
  assert.doesNotMatch(diagnostic, /echo [^\\n]*TOKEN/);
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /github\.ref == 'refs\/heads\/main'/);
  assert.match(source, /github\.actor == 'conz20'/);
  assert.match(source, /actions\/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc # v3\.4\.0/);
  assert.match(source, /client-id: \$\{\{ vars\.BRIGHTDESK_APP_ID \}\}/);
  assert.match(source, /permission-contents: read/);
  assert.match(source, /permission-contents: write/);
  assert.doesNotMatch(source, /secrets\.BRIGHTDESK_ARCHIVE_(SOURCE_READ|WRITE|RECOVERY_WRITE)_TOKEN/);
  assert.doesNotMatch(source, /pull_request:/);
});

test('archive App-token diagnostics validate private source access before enabling mirror jobs', () => {
  const diagnostic = fs.readFileSync(
    path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'),
    'utf8'
  );
  assert.match(diagnostic, /private_repos=/);
  assert.match(diagnostic, /git ls-remote --refs/);
  assert.match(diagnostic, /source-read App token cannot inspect/);
  assert.match(diagnostic, /Brightdesk-Archives/);
  assert.match(diagnostic, /Brightdesk-Release-Tools/);
});

test('archive App-token diagnostic covers all 14 private source repositories including Resource Delivery', () => {
  const scriptPath = path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh');
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-write-diagnostic.yml');
  const diagnostic = fs.readFileSync(scriptPath, 'utf8');
  const source = fs.readFileSync(workflowPath, 'utf8');
  const match = diagnostic.match(/private_repos=\(([\s\S]*?)\)/);
  assert.ok(match, 'The private source repository list must be explicit');
  const privateRepositories = match[1].trim().split(/\s+/);
  assert.equal(privateRepositories.length, 14);
  assert.equal(new Set(privateRepositories).size, 14);
  assert.ok(privateRepositories.includes('Brightdesk-Resource-Delivery'));
  assert.match(diagnostic, /Verify each private source repository separately/);
  assert.match(diagnostic, /All 14 private source repositories are readable/);
  assert.match(source, /repositories:[\s\S]*Brightdesk-Resource-Delivery/);
});

test('archive App-token diagnostic isolates each private source and continues after an inaccessible repository', () => {
  const workflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-write-diagnostic.yml'),
    'utf8'
  );
  const script = fs.readFileSync(
    path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'),
    'utf8'
  );
  const expectedRepositories = [
    'Brightdesk-Notes',
    'Brightdesk-AI',
    'Brightdesk-Lists',
    'Brightdesk-Fonts',
    'Brightdesk-Localization',
    'Brightdesk-Engine',
    'Brightdesk-Common-Libs',
    'Brightdesk-Common-Actions',
    'Brightdesk-Release-Tools',
    'Brightdesk-Resource-Delivery',
    'Brightdesk-Services',
    'Brightdesk-Type-Preview',
    'Brightdesk-Printing',
    'Brightdesk-Voice',
  ];

  for (const repository of expectedRepositories) {
    const stepName = '      - name: Create a short-lived Contents read-only token for ' + repository + '\n';
    const start = workflow.indexOf(stepName);
    assert.ok(start >= 0, 'A separately scoped token step must exist for ' + repository);
    const nextStep = workflow.indexOf('\n      - name:', start + stepName.length);
    const step = workflow.slice(start, nextStep >= 0 ? nextStep : undefined);
    assert.ok(step.includes('continue-on-error: true'),
      'One unavailable source must not prevent the other repository checks: ' + repository);
    assert.ok(step.includes('repositories: ' + repository + '\n'));
    assert.ok(step.includes('permission-contents: read'));
  }

  for (const destination of ['Brightdesk Archives', 'Brightdesk Release Tools']) {
    const stepName = '      - name: Create a short-lived Contents write token for ' + destination + '\n';
    const start = workflow.indexOf(stepName);
    assert.ok(start >= 0, 'A separate write token step must exist for ' + destination);
    const nextStep = workflow.indexOf('\n      - name:', start + stepName.length);
    const step = workflow.slice(start, nextStep >= 0 ? nextStep : undefined);
    assert.ok(step.includes('continue-on-error: true'));
    assert.ok(step.includes('permission-contents: write'));
  }

  assert.ok(workflow.includes('SOURCE_READ_TOKEN_BRIGHTDESK_RESOURCE_DELIVERY:'));
  assert.ok(script.includes('token_variable="SOURCE_READ_TOKEN_${repository^^}"'));
  assert.ok(script.includes('Source repository App access: $source_passed/14 readable.'));
  assert.ok(script.includes('echo "- Brightdesk-Archives: Contents write and custom refs/archive write/read/delete passed"'));
  assert.ok(script.includes('echo "- Brightdesk-Archives-Copy: Contents write probe passed"'));
});


test('the public runner uses an Archive-only deploy key instead of an App destination-write token', () => {
  assert.ok(workflow.includes('secrets.BRIGHTDESK_ARCHIVE_DEPLOY_KEY'));
  assert.ok(workflow.includes('ARCHIVE_SSH_KEY_PATH'));
  assert.ok(workflow.includes('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl'));
  assert.ok(workflow.includes('StrictHostKeyChecking=yes'));
  assert.ok(workflow.includes('timezone: "Australia/Sydney"'));
  assert.ok(!workflow.includes('repositories: Brightdesk-Archives\\n          permission-contents: write'));
  assert.ok(workflow.includes("github.actor == 'conz20'"));
});

test('the archive mirror writes through SSH and never requires an Archive App write token', () => {
  assert.ok(script.includes('ARCHIVE_SSH_KEY_PATH'));
  assert.ok(script.includes('GIT_SSH_COMMAND'));
  assert.ok(script.includes('git@github.com:conz20/Brightdesk-Archives.git'));
  assert.ok(!script.includes('ARCHIVE_WRITE_TOKEN'));
  assert.ok(!script.includes('archive-askpass'));
});

test('the public mirror runs once daily at 08:37 Sydney time on a standard public runner', () => {
  assert.ok(workflow.includes('cron: "37 8 * * *"'));
  assert.ok(workflow.includes('timezone: "Australia/Sydney"'));
  assert.ok(workflow.includes('runs-on: ubuntu-latest'));
  assert.ok(!workflow.includes('cron: "3/5 * * * *"'));
  assert.ok(!workflow.includes('cron: "17 */6 * * *"'));
});
