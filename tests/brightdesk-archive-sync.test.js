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

test('archive job covers exactly the 27 non-archive repositories', () => {
  const repositories = readList('repos');
  assert.equal(repositories.length, 27);
  assert.equal(new Set(repositories).size, 27);
  assert.ok(!repositories.includes('Brightdesk-Archives'));
});

test('source allowlist matches the current 13-public / 14-private split', () => {
  const repositories = readList('repos');
  const privateRepositories = readList('private_repos');
  assert.equal(privateRepositories.length, 14);
  assert.equal(new Set(privateRepositories).size, 14);
  assert.ok(privateRepositories.every(repository => repositories.includes(repository)));
  assert.equal(repositories.length - privateRepositories.length, 13);
});

test('separate least-privilege credentials are used for source reads and archive writes', () => {
  assert.match(script, /SOURCE_READ_TOKEN/);
  assert.match(script, /ARCHIVE_WRITE_TOKEN/);
  assert.match(script, /GIT_ASKPASS/);
  assert.doesNotMatch(script, /x-access-token:[^\s@]+@github\.com/);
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
  assert.match(workflow, /pull_request:\s*\n\s*branches: \[main\]/);
  const pullRequestEvent = workflow.split('  pull_request:')[1]?.split('  schedule:')[0] ?? '';
  assert.doesNotMatch(pullRequestEvent, /paths:/);
  assert.match(workflow, /name: Validate archive sync workflow and script/);
  assert.match(workflow, /if: github\.event_name == 'pull_request'/);
});

test('mirror secrets are available only to the main-branch mirror job', () => {
  assert.match(workflow, /github\.event_name == 'pull_request'/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.ok(workflow.includes("vars.BRIGHTDESK_ARCHIVE_BACKUP_ENABLED == 'true'"), 'Scheduled/manual mirror stays disabled until owner setup is complete');
  assert.match(workflow, /SOURCE_READ_TOKEN:/);
  assert.match(workflow, /ARCHIVE_WRITE_TOKEN:/);
  assert.match(workflow, /persist-credentials: false/);
});

test('portfolio backups are scheduled every six hours on GitHub-hosted runners', () => {
  assert.ok(workflow.includes('cron: "17 */6 * * *"'), 'Expected a six-hour UTC schedule');
  assert.match(workflow, /runs-on: ubuntu-latest/);
});


test('scheduled archive checks poll for changes every five minutes and retain the six-hour reconciliation', () => {
  assert.ok(workflow.includes('cron: "3/5 * * * *"'), 'Expected a five-minute change check');
  assert.ok(workflow.includes('cron: "17 */6 * * *"'), 'Expected the six-hour safety reconciliation');
  assert.match(workflow, /ONLY_CHANGED:/);
  assert.match(workflow, /github\.event_name == 'schedule'/);
  assert.ok(workflow.includes("vars.BRIGHTDESK_ARCHIVE_CHANGE_CHECKS_ENABLED == 'true'"), 'Five-minute checks stay disabled until owner setup is complete');
  assert.ok(workflow.includes("github.event.schedule == '3/5 * * * *'"), 'Only the five-minute schedule uses changed-only mode');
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
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH, RUNNER_TEMP: path.join(temp, 'runner'),
        GITHUB_STEP_SUMMARY: summary, GITHUB_RUN_ID: 'test-1', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_WRITE_TOKEN: 'placeholder-archive',
        ONLY_CHANGED: 'true', GIT_TEST_SHA: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', GIT_CALL_LOG: callLog },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /No source changes detected/);
    assert.match(fs.readFileSync(summary, 'utf8'), /Repositories changed: 0/);
    const calls = fs.readFileSync(callLog, 'utf8').trim().split('\n');
    assert.equal(calls.length, 54);
    assert.ok(calls.every(call => call.startsWith('ls-remote --refs ')));
    assert.ok(!calls.some(call => call.includes('clone')));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});


test('Brightdesk-Archives is backed up as a private Git bundle in Brightdesk-Release-Tools', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  assert.ok(fs.existsSync(backupPath), 'A separate archive self-recovery script must exist');
  const backup = fs.readFileSync(backupPath, 'utf8');
  assert.match(backup, /ARCHIVE_WRITE_TOKEN/);
  assert.match(backup, /ARCHIVE_RECOVERY_WRITE_TOKEN/);
  assert.match(backup, /git clone --mirror/);
  assert.match(backup, /bundle create/);
  assert.match(backup, /git bundle verify/);
  assert.match(backup, /fsck --full/);
  assert.match(backup, /sha256sum/);
  assert.match(backup, /Brightdesk-Release-Tools/);
  assert.match(backup, /upload_url/);
  assert.match(backup, /read-back/i);
  assert.match(backup, /git clone --mirror.*bundle|bundle.*git clone --mirror/s);
  assert.match(backup, /2147483647/);
  assert.doesNotMatch(backup, /Brightdesk-Pages\/releases|github\.com\/conz20\/Brightdesk-Pages/);
});

test('private archive self-recovery runs daily and manually on GitHub-hosted runners only', () => {
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml');
  assert.ok(fs.existsSync(workflowPath), 'The private archive self-recovery workflow must exist');
  const source = fs.readFileSync(workflowPath, 'utf8');
  assert.ok(source.includes('cron: "17 3 * * *"'));
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /github\.ref == 'refs\/heads\/main'/);
  assert.match(source, /vars\.BRIGHTDESK_ARCHIVE_SELF_RECOVERY_ENABLED == 'true'/, 'Daily/manual self-recovery must stay disabled until owner setup is complete');
  assert.match(source, /runs-on: ubuntu-latest/);
  assert.match(source, /ARCHIVE_WRITE_TOKEN:/);
  assert.match(source, /ARCHIVE_RECOVERY_WRITE_TOKEN:/);
  assert.doesNotMatch(source, /pull_request:/);
  assert.doesNotMatch(source, /self-hosted/);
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
    'if [[ "$1" == "clone" ]]; then',
    '  target="${!#}"',
    '  mkdir -p "$target"',
    '  exit 0',
    'fi',
    'if [[ "$1" == "-C" ]]; then',
    '  dir="$2"',
    '  repository="$(basename "$dir" .git)"',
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
    '    remote|push) exit 0 ;;',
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
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH,
        RUNNER_TEMP: path.join(temp, 'runner'), GITHUB_STEP_SUMMARY: summary,
        GITHUB_RUN_ID: 'changed-test', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_WRITE_TOKEN: 'placeholder-archive',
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
    assert.match(written, /Unchanged repositories skipped: 26/);
    assert.match(written, /Repositories archived and SHA-verified: 1/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('changed-only mode fails closed before cloning when any source ref scan fails', () => {
  const os = require('node:os');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-archive-scan-failure-'));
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
  try {
    const result = spawnSync('bash', [path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh')], {
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, PATH: bin + path.delimiter + process.env.PATH,
        RUNNER_TEMP: path.join(temp, 'runner'), GITHUB_STEP_SUMMARY: summary,
        GITHUB_RUN_ID: 'scan-failure-test', GITHUB_RUN_ATTEMPT: '1',
        SOURCE_READ_TOKEN: 'placeholder-source', ARCHIVE_WRITE_TOKEN: 'placeholder-archive',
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

test('daily Archive self-recovery is staggered after the six-hour mirror timeout window', () => {
  const syncWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-sync.yml'),
    'utf8'
  );
  const recoveryWorkflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-archive-self-recovery.yml'),
    'utf8'
  );
  assert.ok(syncWorkflow.includes('cron: "17 */6 * * *"'));
  assert.match(syncWorkflow, /timeout-minutes: 90/);
  assert.ok(recoveryWorkflow.includes('cron: "17 3 * * *"'));
  assert.ok(!recoveryWorkflow.includes('cron: "17 1 * * *"'));
});

test('Archive self-recovery fails closed when live refs move during bundle creation or remote verification', () => {
  const backupPath = path.join(root, 'scripts', 'brightdesk-archive', 'backup-archive-repository.sh');
  const backup = fs.readFileSync(backupPath, 'utf8');
  assert.match(backup, /verify_archive_refs_unchanged/);
  assert.match(backup, /verify_archive_refs_unchanged "after source clone"/);
  assert.match(backup, /verify_archive_refs_unchanged "after uploaded bundle verification"/);
  assert.ok(backup.includes('git ls-remote --refs "$ARCHIVE_URL"'));
  assert.match(backup, /Archive refs changed during self-recovery/);
  const afterCloneCheck = backup.indexOf('verify_archive_refs_unchanged "after source clone"');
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


test('archive write diagnostic verifies token identity, REST write access and Git push namespaces safely', () => {
  const scriptPath = path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh');
  const workflowPath = path.join(root, '.github', 'workflows', 'brightdesk-archive-write-diagnostic.yml');
  assert.ok(fs.existsSync(scriptPath), 'The archive write diagnostic script must exist');
  assert.ok(fs.existsSync(workflowPath), 'The archive write diagnostic workflow must exist');
  const diagnostic = fs.readFileSync(scriptPath, 'utf8');
  const source = fs.readFileSync(workflowPath, 'utf8');
  const syntax = spawnSync('bash', ['-n', scriptPath], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || 'archive write diagnostic Bash syntax failed');
  assert.match(diagnostic, /api_base="https:\/\/api\.github\.com"/);
  assert.ok(diagnostic.includes('api_request "$ARCHIVE_WRITE_TOKEN" GET /user'));
  assert.ok(diagnostic.includes('api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Archives'));
  assert.ok(diagnostic.includes('Brightdesk-Archives'));
  assert.ok(diagnostic.includes('Authorization: Bearer $token'));
  assert.match(diagnostic, /api_probe_branch="brightdesk-archive-api-probe-/);
  assert.match(diagnostic, /git_probe_branch="brightdesk-archive-git-probe-/);
  assert.match(diagnostic, /custom_ref="refs\/archive\/__diagnostics__\//);
  assert.match(diagnostic, /GIT_ASKPASS/);
  assert.match(diagnostic, /conz20/);
  assert.doesNotMatch(diagnostic, /set -x/);
  assert.doesNotMatch(diagnostic, /echo [^\n]*ARCHIVE_WRITE_TOKEN/);
  assert.match(source, /workflow_dispatch:/);
  assert.match(source, /push:/);
  assert.match(source, /branches: \[main\]/);
  assert.match(source, /github\.ref == 'refs\/heads\/main'/);
  assert.match(source, /secrets\.BRIGHTDESK_ARCHIVE_WRITE_TOKEN/);
  assert.doesNotMatch(source, /pull_request:/);
  assert.match(source, /runs-on: ubuntu-latest/);
  assert.ok(diagnostic.includes('RECOVERY_WRITE_TOKEN'));
  assert.ok(diagnostic.includes('api_request "$RECOVERY_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Release-Tools'));
  assert.ok(diagnostic.includes('api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Release-Tools'));
  assert.ok(diagnostic.includes('ARCHIVE_AND_RECOVERY_TOKENS_MATCH'));
  assert.ok(diagnostic.includes('same credential'));
  assert.ok(source.includes('RECOVERY_WRITE_TOKEN: ${{ secrets.BRIGHTDESK_ARCHIVE_RECOVERY_WRITE_TOKEN }}'));
});


test('archive write diagnostic verifies custom refs/archive read-back by exact SHA before cleanup', () => {
  const diagnostic = fs.readFileSync(
    path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'),
    'utf8'
  );
  const create = diagnostic.indexOf('push --quiet archive "$main_sha:$custom_ref"');
  const readBack = diagnostic.indexOf('ls-remote --refs archive "$custom_ref"', create);
  const compareSha = diagnostic.indexOf('custom_readback_sha', readBack);
  const deleteRefPosition = diagnostic.indexOf('push --quiet archive ":$custom_ref"', compareSha);
  const verifyDelete = diagnostic.indexOf('custom_remaining', deleteRefPosition);
  assert.ok(create >= 0, 'The custom archive ref probe must be created');
  assert.ok(readBack > create, 'The custom ref must be read back before deletion');
  assert.ok(compareSha > readBack, 'The read-back must be checked against the exact expected SHA');
  assert.ok(deleteRefPosition > compareSha, 'The probe must be deleted after exact-SHA verification');
  assert.ok(verifyDelete > deleteRefPosition, 'The diagnostic must verify that cleanup removed the custom ref');
});

test('archive credential diagnostic checks the token effective private repository list', () => {
  const diagnostic = fs.readFileSync(
    path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'),
    'utf8'
  );
  assert.match(diagnostic, /GET '\/user\/repos\?visibility=private&affiliation=owner&per_page=100'/);
  assert.match(diagnostic, /any\(\.\[\]; \.full_name == "conz20\/Brightdesk-Archives"\)/);
  assert.match(diagnostic, /archive_in_visible_list/);
  assert.match(diagnostic, /absent from the private repositories GitHub lists/);
});

test('archive credential diagnostics continue when the separate recovery secret is invalid', () => {
  const diagnostic = fs.readFileSync(
    path.join(root, 'scripts', 'brightdesk-archive', 'diagnose-write-access.sh'),
    'utf8'
  );
  assert.ok(diagnostic.includes('recovery_token_valid=false'));
  assert.ok(diagnostic.includes('The archive repository check will continue'));
  assert.ok(diagnostic.includes('if [[ "$recovery_token_valid" == "true" ]]'));
  assert.ok(diagnostic.includes('api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Release-Tools'));
  assert.ok(diagnostic.includes('api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Archives'));
});
