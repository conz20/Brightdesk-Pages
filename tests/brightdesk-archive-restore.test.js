const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const script = path.join(root, 'scripts', 'brightdesk-archive', 'restore-save-point.sh');
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'brightdesk-archive-restore.yml'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'scripts', 'brightdesk-archive', 'sync.sh'), 'utf8');
const savePoint = ['20261222T010458Z', 'run7', 'attempt1'].join('-');
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));

function git(args, cwd) {
  const result = spawnSync('git', args, { cwd, env: cleanEnv, encoding: 'utf8' });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
  return result.stdout.trim();
}

function commit(work, message, files) {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(work, name);
    if (text === null) fs.rmSync(file);
    else fs.writeFileSync(file, text);
  }
  git(['add', '-A'], work);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', message], work);
  return git(['rev-parse', 'HEAD'], work);
}

// A source repository with a save point in a stand-in archive, then newer work on main.
function setUp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-restore-'));
  const work = path.join(dir, 'work');
  const source = path.join(dir, 'source.git');
  const archive = path.join(dir, 'archive.git');
  git(['init', '-q', '--bare', '-b', 'main', source], dir);
  git(['init', '-q', '--bare', archive], dir);
  git(['init', '-q', '-b', 'main', work], dir);
  const saved = commit(work, 'saved', { 'a.txt': 'saved a\n', 'keep.txt': 'kept\n' });
  git(['push', '-q', archive, 'HEAD:refs/archive/Brightdesk-Pages/snapshots/' + savePoint + '/heads/main'], work);
  commit(work, 'newer', { 'a.txt': 'newer a\n', 'new.txt': 'new\n', 'keep.txt': null });
  const current = commit(work, 'newest', { 'newest.txt': 'newest\n' });
  git(['push', '-q', source, 'HEAD:refs/heads/main'], work);
  for (const repo of [work, source, archive]) assert.ok(repo.startsWith(dir), 'Test repositories must stay in the temporary folder');
  return { dir, source, archive, saved, current, out: path.join(dir, 'out') };
}

function restore(t, extra) {
  return spawnSync('bash', [script], {
    encoding: 'utf8',
    env: {
      ...cleanEnv,
      RESTORE_REPOSITORY: 'Brightdesk-Pages',
      RESTORE_SAVE_POINT: savePoint,
      RESTORE_RUN_ID: '42',
      ARCHIVE_URL: t.archive,
      SOURCE_URL: t.source,
      RESTORE_OUTPUT_DIR: t.out,
      ...extra,
    },
  });
}

test('going back opens a new branch whose files exactly match the save point and leaves main alone', () => {
  const t = setUp();
  try {
    const result = restore(t);
    assert.equal(result.status, 0, result.stderr);
    const branch = 'restore/main-to-' + savePoint + '-run42';
    assert.equal(fs.readFileSync(path.join(t.out, 'branch.txt'), 'utf8').trim(), branch);
    const restored = git(['rev-parse', 'refs/heads/' + branch], t.source);
    assert.equal(git(['rev-parse', restored + '^{tree}'], t.source), git(['rev-parse', t.saved + '^{tree}'], t.source),
      'Restored files must be exactly the save point files');
    assert.equal(git(['rev-parse', restored + '^'], t.source), t.current, 'Newer work must stay in the history');
    assert.equal(git(['rev-parse', 'refs/heads/main'], t.source), t.current, 'main must not change until the pull request is merged');
    const body = fs.readFileSync(path.join(t.out, 'pr-body.md'), 'utf8');
    assert.match(body, /\| Files changed back \| 1 \|/);
    assert.match(body, /\| Newer files that will be removed \| 2 \|/);
    assert.match(body, /\| Files that will come back \| 1 \|/);
    assert.match(body, /Nothing changes until this pull request is merged/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('list shows the save points and changes nothing', () => {
  const t = setUp();
  try {
    const result = restore(t, { RESTORE_SAVE_POINT: 'list' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(savePoint + '\\s+' + t.saved));
    assert.equal(git(['for-each-ref', '--format=%(refname)'], t.source), 'refs/heads/main');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('an existing restore branch is never overwritten', () => {
  const t = setUp();
  try {
    assert.equal(restore(t).status, 0);
    const branch = 'refs/heads/restore/main-to-' + savePoint + '-run42';
    const before = git(['rev-parse', branch], t.source);
    const again = restore(t);
    assert.notEqual(again.status, 0, 'A second run with the same branch name must refuse');
    assert.match(again.stderr, /already exists; nothing was changed/);
    assert.equal(git(['rev-parse', branch], t.source), before);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('nothing is pushed when the branch already matches the save point', () => {
  const t = setUp();
  try {
    git(['push', '-q', '--force', t.source, t.saved + ':refs/heads/main'], t.archive);
    const result = restore(t);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /NOTHING TO RESTORE/);
    assert.ok(fs.existsSync(path.join(t.out, 'nothing-to-restore')));
    assert.equal(git(['for-each-ref', '--format=%(refname)'], t.source), 'refs/heads/main');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('unknown repositories, malformed save points and missing save points are refused', () => {
  const t = setUp();
  try {
    const cases = [
      [{ RESTORE_REPOSITORY: 'Brightdesk-Archives' }, /not one of the backed-up repositories/],
      [{ RESTORE_REPOSITORY: 'Someone-Else' }, /not one of the backed-up repositories/],
      [{ RESTORE_SAVE_POINT: '../../heads/main' }, /Save point must be/],
      [{ RESTORE_SAVE_POINT: savePoint.replace('run7', 'run8') }, /has no 'main'/],
      [{ RESTORE_BRANCH: 'bad..name' }, /not valid/],
    ];
    for (const [extra, message] of cases) {
      const result = restore(t, extra);
      assert.notEqual(result.status, 0, JSON.stringify(extra) + ' must be refused');
      assert.match(result.stderr, message);
    }
    assert.equal(git(['for-each-ref', '--format=%(refname)'], t.source), 'refs/heads/main');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('the restore action is owner-only, lists by default and offers exactly the backed-up repositories', () => {
  assert.match(workflow, /if: github\.ref == 'refs\/heads\/main' && github\.actor == 'conz20'/);
  assert.match(workflow, /save_point:[\s\S]*?default: list/);
  assert.match(workflow, /id: source-token\n\s+if: inputs\.save_point != 'list'/, 'No write token is created when only listing');
  const runBlocks = [...workflow.matchAll(/^( *)run: \|\n((?:\1 +.*\n|\n)*)/gm)].map((match) => match[2]);
  assert.ok(runBlocks.length >= 2, 'Expected the shell steps to be found');
  for (const block of runBlocks) {
    assert.doesNotMatch(block, /\$\{\{/, 'Inputs and tokens must reach shell steps only through env');
  }
  const backedUp = sync.match(/^repos=\(([\s\S]*?)\)/m)[1].trim().split(/\s+/);
  const offered = [...workflow.matchAll(/^\s+- (Brightdesk-[A-Za-z-]+)$/gm)].map((match) => match[1]);
  assert.deepEqual(offered, backedUp);
  const steps = workflow.split(/\n      - name: /);
  const archiveStep = steps.find((step) => step.includes('id: archive-token'));
  const writeStep = steps.find((step) => step.includes('id: source-token'));
  assert.match(archiveStep, /vars\.BRIGHTDESK_APP_ID/);
  assert.match(archiveStep, /permission-contents: read/);
  assert.match(writeStep, /client-id: \$\{\{ vars\.BRIGHTDESK_RESTORE_APP_CLIENT_ID \}\}/,
    'Only the separate Restore Writer app may write; the shared app stays read-only');
  assert.match(writeStep, /private-key: \$\{\{ secrets\.BRIGHTDESK_RESTORE_APP_PRIVATE_KEY \}\}/);
  assert.doesNotMatch(writeStep, /BRIGHTDESK_APP_ID|BRIGHTDESK_APP_PRIVATE_KEY/);
  assert.equal((workflow.match(/permission-contents: write/g) || []).length, 1, 'Exactly one write token');
  const source = fs.readFileSync(script, 'utf8');
  assert.doesNotMatch(source, /push[^\n]*(--force|-f |\+refs)/, 'The restore must never force-push');
});

const targetsScript = path.join(root, 'scripts', 'brightdesk-archive', 'restore-targets.sh');
const earlierPoint = ['20261222T010458Z', 'run7', 'attempt1'].join('-');
const laterPoint = ['20261223T094500Z', 'run9', 'attempt1'].join('-');
const betweenPoint = ['20261222T200000Z', 'run8', 'attempt1'].join('-');
const beforeAllPoint = ['20261221T000000Z', 'run1', 'attempt1'].join('-');

function targets(repository) {
  return spawnSync('bash', [targetsScript], { encoding: 'utf8', env: { ...cleanEnv, RESTORE_REPOSITORY: repository } });
}

test('for all 28, each repository goes back to its newest save point on or before the chosen one', () => {
  const t = setUp();
  try {
    // A later save point exists too; the chosen time sits between the two.
    const later = git(['rev-parse', 'refs/heads/main'], t.source);
    git(['push', '-q', t.archive, later + ':refs/archive/Brightdesk-Pages/snapshots/' + laterPoint + '/heads/main'], t.source);
    const result = restore(t, { RESTORE_SAVE_POINT: betweenPoint, RESTORE_PICK: 'at-or-before' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp('Using save point ' + earlierPoint));
    const branch = 'restore/main-to-' + earlierPoint + '-run42';
    assert.equal(fs.readFileSync(path.join(t.out, 'branch.txt'), 'utf8').trim(), branch);
    const restored = git(['rev-parse', 'refs/heads/' + branch], t.source);
    assert.equal(git(['rev-parse', restored + '^{tree}'], t.source), git(['rev-parse', t.saved + '^{tree}'], t.source));
    assert.equal(git(['rev-parse', 'refs/heads/main'], t.source), t.current, 'main must not change');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('for all 28, a repository with no save point that early is skipped and nothing is pushed', () => {
  const t = setUp();
  try {
    const result = restore(t, { RESTORE_SAVE_POINT: beforeAllPoint, RESTORE_PICK: 'at-or-before' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /NO SAVE POINT/);
    assert.ok(fs.existsSync(path.join(t.out, 'nothing-to-restore')));
    assert.equal(git(['for-each-ref', '--format=%(refname)'], t.source), 'refs/heads/main');
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('a single repository still needs an exact save point; only the all-28 option picks an earlier one', () => {
  const t = setUp();
  try {
    const result = restore(t, { RESTORE_SAVE_POINT: betweenPoint });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /has no 'main'/);
    const bad = restore(t, { RESTORE_SAVE_POINT: betweenPoint, RESTORE_PICK: 'newest' });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /RESTORE_PICK/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test('"All 28 repositories" means exactly the backed-up list, never Brightdesk-Archives or AI-Feature-Hider', () => {
  const backedUp = sync.match(/^repos=\(([\s\S]*?)\)/m)[1].trim().split(/\s+/);
  const all = targets('All 28 repositories');
  assert.equal(all.status, 0, all.stderr);
  const list = JSON.parse(all.stdout);
  assert.deepEqual(list, backedUp);
  assert.equal(list.length, 28);
  assert.ok(!list.includes('Brightdesk-Archives'));
  assert.ok(!list.includes('AI-Feature-Hider'));
  const one = targets('Brightdesk-Wiki');
  assert.equal(one.status, 0, one.stderr);
  assert.deepEqual(JSON.parse(one.stdout), ['Brightdesk-Wiki']);
  for (const refused of ['Brightdesk-Archives', 'AI-Feature-Hider', 'Someone-Else', '']) {
    const result = targets(refused);
    assert.notEqual(result.status, 0, JSON.stringify(refused) + ' must be refused');
  }
});

test('the restore action offers "All 28 repositories" and runs one restore per repository', () => {
  assert.match(workflow, /^\s+- All 28 repositories$/m);
  assert.match(workflow, /bash scripts\/brightdesk-archive\/restore-targets\.sh/);
  assert.match(workflow, /repository: \$\{\{ fromJSON\(needs\.plan\.outputs\.repositories\) \}\}/);
  assert.match(workflow, /fail-fast: false/);
  const steps = workflow.split(/\n      - name: /);
  const writeStep = steps.find((step) => step.includes('id: source-token'));
  assert.match(writeStep, /repositories: \$\{\{ matrix\.repository \}\}/, 'Each write token covers one repository only');
  assert.match(workflow, /RESTORE_PICK: \$\{\{ inputs\.repository == 'All 28 repositories' && 'at-or-before' \|\| '' \}\}/);
  assert.equal((workflow.match(/github\.actor == 'conz20'/g) || []).length, 2, 'Both jobs are owner-only');
});
