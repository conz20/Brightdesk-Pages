'use strict';

// Behaviour tests for the archive watchdog and the live recovery rehearsal.

// The controller runs only on GitHub's Linux machines and uses their GNU tools.
const test = process.platform === 'linux' ? require('node:test') : require('node:test').skip;
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inWorld, git, runScript, STATE_REF } = require('./helpers/archive-copy-fixture');

const watchdog = path.join(__dirname, '..', 'scripts', 'brightdesk-archive', 'watchdog.sh');
const HOUR = 3600 * 1000;
const FILES = {
  mirror: 'brightdesk-archive-sync.yml',
  backup: 'brightdesk-archive-self-recovery.yml',
  copy: 'brightdesk-archive-copy-reconciliation.yml',
};

const run = (title, hoursAgo, conclusion = 'success') => ({
  display_title: 'Brightdesk archive ' + title,
  created_at: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
  status: 'completed',
  conclusion,
  html_url: 'https://github.com/conz20/Brightdesk-Pages/actions/runs/1',
});
const healthyRuns = () => ({
  [FILES.mirror]: [run('full mirror (daily)', 20)],
  [FILES.backup]: [run('self-recovery', 20)],
  [FILES.copy]: [run('recovery reconciliation', 20), run('recovery drill', 100)],
});

/** Run the watchdog with a stand-in for the `gh` program. Returns what it sent. */
function watch(runs, { issues = [], env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-watchdog-'));
  try {
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify({ runs, issues }));
    fs.writeFileSync(
      path.join(dir, 'gh'),
      `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(${JSON.stringify(path.join(dir, 'data.json'))}, 'utf8'));
const url = args.find((arg) => arg.startsWith('repos/'));
const workflow = url.match(/workflows\\/([^/]+)\\/runs/);
if (args.includes('--method')) {
  fs.appendFileSync(${JSON.stringify(path.join(dir, 'sent.jsonl'))}, JSON.stringify(args) + '\\n');
  console.log('{"number":7}');
} else if (workflow) {
  console.log(JSON.stringify({ workflow_runs: data.runs[workflow[1]] || [] }));
} else {
  console.log(JSON.stringify(data.issues));
}
`,
      { mode: 0o755 },
    );
    const result = spawnSync('bash', [watchdog], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: dir + path.delimiter + process.env.PATH,
        GH_TOKEN: 'none',
        GITHUB_REPOSITORY: 'conz20/Brightdesk-Pages',
        GITHUB_STEP_SUMMARY: path.join(dir, 'summary.md'),
        SCHEDULE_CHECK: 'true',
        BACKUP_ENABLED: 'true',
        SELF_RECOVERY_ENABLED: 'true',
        COPY_RETURN_ENABLED: 'true',
        ...env,
      },
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const sent = path.join(dir, 'sent.jsonl');
    return {
      sent: fs.existsSync(sent) ? fs.readFileSync(sent, 'utf8') : '',
      summary: fs.readFileSync(path.join(dir, 'summary.md'), 'utf8'),
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the watchdog stays quiet when every daily job and the recovery drill are recent', () => {
  const { sent, summary } = watch(healthyRuns());

  assert.equal(sent, '');
  assert.match(summary, /healthy/);
});

const problems = {
  'the daily mirror is overdue': [FILES.mirror, [run('full mirror (daily)', 40)], /28-repository mirror/],
  'the backup is overdue': [FILES.backup, [run('self-recovery', 40)], /self-recovery/],
  'recovery has stopped running': [
    FILES.copy,
    [run('recovery reconciliation', 40), run('recovery drill', 1)],
    /return of missing material/,
  ],
  'the recovery drill is too old': [
    FILES.copy,
    [run('recovery reconciliation', 1), run('recovery drill', 24 * 10)],
    /recovery drill/,
  ],
  'the latest recovery failed after an earlier success': [
    FILES.copy,
    [run('recovery reconciliation', 1, 'failure'), run('recovery reconciliation', 25), run('recovery drill', 5)],
    /return of missing material.*failure/,
  ],
};
for (const [name, [file, runs, expected]] of Object.entries(problems)) {
  test(`the watchdog raises an alert when ${name}`, () => {
    const { sent, summary } = watch({ ...healthyRuns(), [file]: runs });

    assert.match(sent, /POST/);
    assert.match(sent, expected);
    assert.match(summary, /attention required/);
  });
}

test('an open failure alert stays open until a later run succeeds', () => {
  const issue = {
    number: 7,
    title: 'Brightdesk archive automation needs attention',
    body: '',
    pull_request: null,
  };
  const failing = {
    ...healthyRuns(),
    [FILES.backup]: [run('self-recovery', 1, 'failure'), run('self-recovery', 25)],
  };

  assert.doesNotMatch(watch(failing, { issues: [issue] }).sent, /state=closed/);
  assert.match(watch(healthyRuns(), { issues: [issue] }).sent, /state=closed/);
});

test('cancelled and skipped runs are neither failures nor successes', () => {
  const runs = healthyRuns();
  runs[FILES.copy].unshift(
    run('recovery reconciliation', 1, 'cancelled'),
    run('recovery reconciliation', 1, 'skipped'),
  );

  assert.equal(watch(runs).sent, '');
});

// -------------------------------------------------------------- rehearsal ---

const rehearse = (world, phase, overrides = {}) =>
  runScript(world, 'rehearse-recovery.sh', [phase], {
    ARCHIVE_SSH_URL: 'file://' + world.primary,
    ...overrides,
  });

test(
  'a rehearsal proves an item held only by the emergency copy travels back, and touches nothing else',
  inWorld(async (world) => {
    const sha = world.commit({ 'a.txt': 'real work\n' });
    world.setState();
    world.setPrimary({ 'refs/archive/Brightdesk-Pages/heads/main': sha });
    const before = world.dataRefs();
    const same = { GITHUB_RUN_ID: '777' };

    const prepared = await rehearse(world, 'prepare', same);
    assert.equal(prepared.status, 0, prepared.output);
    const added = Object.entries(world.dataRefs()).filter(([ref]) => !(ref in before));
    assert.equal(added.length, 1);
    assert.match(added[0][0], /^refs\/brightdesk-recovery\/rehearsal\/777-1$/);
    world.publishPrimary('31');

    const removed = await rehearse(world, 'remove', same);
    assert.equal(removed.status, 0, removed.output);
    assert.deepEqual(world.dataRefs(), before);
    const early = await rehearse(world, 'confirm', same);
    assert.notEqual(early.status, 0, 'it cannot be confirmed before it has come back');

    const returned = await world.run({
      ARCHIVE_SSH_URL: 'file://' + world.primary,
    });
    assert.equal(returned.status, 0, returned.output);
    const confirmed = await rehearse(world, 'confirm', same);
    assert.equal(confirmed.status, 0, confirmed.output);
    const older = await rehearse(world, 'confirm', { ...same, REHEARSAL_OLDER_COPY: 'true' });
    assert.notEqual(older.status, 0, 'an item from the newest copy must not count as an older-copy rehearsal');
    assert.match(older.output, /did not come from an older recovery point/);
    assert.deepEqual(world.dataRefs(), {
      ...before,
      [added[0][0]]: added[0][1],
    });
    assert.equal(world.recovery().last_reconciliation.git_lfs_transfer, 'passed', 'it includes a genuine large file');
  }),
);

test(
  'a rehearsal refuses to remove its item when primary holds something else there',
  inWorld(async (world) => {
    const sha = world.commit({ 'a.txt': 'someone else\n' });
    world.setState();
    const same = { GITHUB_RUN_ID: '778' };
    const prepared = await rehearse(world, 'prepare', same);
    assert.equal(prepared.status, 0, prepared.output);
    world.setPrimary({ 'refs/brightdesk-recovery/rehearsal/778-1': sha });

    const removed = await rehearse(world, 'remove', same);

    assert.notEqual(removed.status, 0, removed.output);
    assert.equal(world.dataRefs()['refs/brightdesk-recovery/rehearsal/778-1'], sha);
    git(['rev-parse', STATE_REF], world.primary);
  }),
);

test(
  'the real backup, the rehearsal and the recovery work together, even after a later backup misses the item',
  inWorld(async (world) => {
    const viaFile = { ARCHIVE_SSH_URL: 'file://' + world.primary };
    const same = { GITHUB_RUN_ID: '779' };
    const sha = world.commit({ 'a.txt': 'real work\n' });
    world.setState();
    world.setPrimary({ 'refs/heads/main': sha, 'refs/archive/Brightdesk-Pages/heads/main': sha });
    git(['symbolic-ref', 'HEAD', 'refs/heads/main'], world.primary);
    const passed = (result) => assert.equal(result.status, 0, result.output);

    passed(await rehearse(world, 'prepare', same));
    passed(await world.backup('1'));
    const holder = world.releases[0].tag_name;
    passed(await rehearse(world, 'remove', same));
    fs.rmSync(path.join(world.primary, 'lfs'), { recursive: true });
    passed(await world.backup('2'));
    assert.equal(world.releases.length, 2);

    passed(await world.run(viaFile));

    passed(await rehearse(world, 'confirm', { ...same, REHEARSAL_OLDER_COPY: 'true' }));
    const outcome = world.recovery().last_reconciliation;
    assert.deepEqual(
      outcome.source_recovery_points.map((point) => point.release_tag),
      [holder],
    );
    assert.equal(world.receipts().length, 1);
  }),
);
