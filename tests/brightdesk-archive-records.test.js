const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..");
const script = path.join(
  root,
  "scripts",
  "brightdesk-archive",
  "save-records.sh",
);
const workflow = fs.readFileSync(
  path.join(root, ".github", "workflows", "brightdesk-archive-sync.yml"),
  "utf8",
);
const sync = fs.readFileSync(
  path.join(root, "scripts", "brightdesk-archive", "sync.sh"),
  "utf8",
);
const backedUp = sync
  .match(/^repos=\(([\s\S]*?)\)/m)[1]
  .trim()
  .split(/\s+/);
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);
const secretTitle = "Private plan for the surprise launch";

function git(args, cwd) {
  const result = spawnSync("git", args, {
    cwd,
    env: cleanEnv,
    encoding: "utf8",
  });
  assert.equal(
    result.status,
    0,
    "git " + args.join(" ") + " failed: " + result.stderr,
  );
  return result.stdout.trim();
}

// A stand-in for the GitHub API: answers from JSON files named after the request path.
function setUp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "archive-records-"));
  const archive = path.join(dir, "archive.git");
  const answers = path.join(dir, "answers");
  fs.mkdirSync(answers);
  git(["init", "-q", "--bare", archive], dir);
  const fetch = path.join(dir, "fake-fetch.sh");
  fs.writeFileSync(
    fetch,
    [
      "#!/usr/bin/env bash",
      "set -euo pipefail",
      'name="$(printf %s "$1" | tr "/?&=" "____")"',
      'if [[ -f "' +
        answers +
        '/fail" ]]; then echo "API down" >&2; exit 1; fi',
      'if [[ -f "' +
        answers +
        '/$name.json" ]]; then cat "' +
        answers +
        '/$name.json"; else echo "[]"; fi',
      "",
    ].join("\n"),
  );
  fs.chmodSync(fetch, 0o755);
  assert.ok(
    archive.startsWith(dir),
    "Test repositories must stay in the temporary folder",
  );
  return { dir, archive, answers, fetch };
}

function answer(t, apiPath, value) {
  const name = apiPath.replace(/[/?&=]/g, "_");
  fs.writeFileSync(path.join(t.answers, name + ".json"), JSON.stringify(value));
}

function save(t) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    env: {
      ...cleanEnv,
      RECORDS_FETCH: t.fetch,
      ARCHIVE_URL: t.archive,
      RECORDS_STAMP: "20261224T000000Z",
    },
  });
}

function latest(t, repository) {
  return git(
    ["rev-parse", "refs/brightdesk-records/" + repository + "/latest"],
    t.archive,
  );
}

const issuesPath = "repos/conz20/Brightdesk-Wiki/issues?state=all&per_page=100";
const commentsPath =
  "repos/conz20/Brightdesk-Wiki/issues/comments?per_page=100";

test("issues, pull requests and comments of all 28 repositories are saved, outside refs/archive", () => {
  const t = setUp();
  try {
    answer(t, issuesPath, [
      { id: 2, number: 2, title: secretTitle },
      { id: 1, number: 1, title: "First" },
    ]);
    answer(t, commentsPath, [{ id: 10, body: "A comment" }]);
    const result = save(t);
    assert.equal(result.status, 0, result.stderr);
    const refs = git(["for-each-ref", "--format=%(refname)"], t.archive).split(
      "\n",
    );
    assert.equal(refs.length, 28);
    for (const repository of backedUp)
      assert.ok(
        refs.includes("refs/brightdesk-records/" + repository + "/latest"),
      );
    assert.ok(
      !refs.some((ref) => ref.startsWith("refs/archive/")),
      "The code backup namespace is left alone",
    );
    for (const ref of refs) {
      for (const bad of ["Brightdesk-Archives", "AI-Feature-Hider"])
        assert.ok(!ref.includes(bad));
    }
    const head = latest(t, "Brightdesk-Wiki");
    const files = git(["ls-tree", "--name-only", head], t.archive)
      .split("\n")
      .sort();
    assert.deepEqual(files, [
      "issue-comments.json",
      "issues.json",
      "pull-requests.json",
      "review-comments.json",
    ]);
    const issues = JSON.parse(git(["show", head + ":issues.json"], t.archive));
    assert.deepEqual(
      issues.map((issue) => issue.id),
      [1, 2],
      "Saved sorted, so unchanged records give the same files",
    );
    assert.equal(
      JSON.parse(git(["show", head + ":issue-comments.json"], t.archive))[0]
        .body,
      "A comment",
    );
    assert.ok(
      !result.stdout.includes(secretTitle) &&
        !result.stderr.includes(secretTitle),
      "The public log must not show any issue text",
    );
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test("nothing new is saved when the records have not changed", () => {
  const t = setUp();
  try {
    answer(t, issuesPath, [{ id: 1, title: "First" }]);
    assert.equal(save(t).status, 0);
    const before = latest(t, "Brightdesk-Wiki");
    const again = save(t);
    assert.equal(again.status, 0, again.stderr);
    assert.equal(latest(t, "Brightdesk-Wiki"), before);
    assert.match(again.stdout, /Changed: 0 of 28/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test("a change adds a new version on top, so older records stay in the history", () => {
  const t = setUp();
  try {
    answer(t, commentsPath, [{ id: 10, body: "Before" }]);
    assert.equal(save(t).status, 0);
    const before = latest(t, "Brightdesk-Wiki");
    answer(t, commentsPath, [{ id: 10, body: "After" }]);
    const result = save(t);
    assert.equal(result.status, 0, result.stderr);
    const after = latest(t, "Brightdesk-Wiki");
    assert.notEqual(after, before);
    assert.equal(
      git(["rev-parse", after + "^"], t.archive),
      before,
      "The new version sits on top of the old one",
    );
    assert.equal(
      JSON.parse(git(["show", before + ":issue-comments.json"], t.archive))[0]
        .body,
      "Before",
    );
    assert.match(result.stdout, /Changed: 1 of 28/);
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test("if GitHub cannot be read, nothing is saved and the step fails", () => {
  const t = setUp();
  try {
    fs.writeFileSync(path.join(t.answers, "fail"), "");
    const result = save(t);
    assert.notEqual(result.status, 0);
    assert.equal(git(["for-each-ref", "--format=%(refname)"], t.archive), "");
  } finally {
    fs.rmSync(t.dir, { recursive: true, force: true });
  }
});

test("the daily backup saves the records after the code, with a read-only token for issues and pull requests", () => {
  const mirror = workflow.indexOf(
    "      - name: Mirror and verify repository refs and Git LFS objects",
  );
  const tokenName =
    "      - name: Create a short-lived read-only token for issues and pull requests";
  const token = workflow.indexOf(tokenName);
  const saveStep = workflow.indexOf(
    "      - name: Save issues, pull requests and comments",
  );
  assert.ok(
    mirror > 0 && token > mirror && saveStep > token,
    "Records are saved after the code backup",
  );
  const step = workflow.slice(
    token,
    workflow.indexOf("\n      - name:", token + tokenName.length),
  );
  assert.match(step, /client-id: \$\{\{ vars\.BRIGHTDESK_APP_ID \}\}/);
  assert.match(step, /permission-issues: read/);
  assert.match(step, /permission-pull-requests: read/);
  assert.doesNotMatch(step, /: write/);
  assert.doesNotMatch(step, /permission-contents/);
  const listed = step.match(/repositories: (.*)/)[1].split(",");
  assert.deepEqual(
    listed,
    backedUp,
    "The token reaches exactly the 28 backed-up repositories",
  );
  const saveBlock = workflow.slice(
    saveStep,
    workflow.indexOf("\n      - name:", saveStep + 10) > 0
      ? workflow.indexOf("\n      - name:", saveStep + 10)
      : undefined,
  );
  assert.match(
    saveBlock,
    /RECORDS_TOKEN: \$\{\{ steps\.records-token\.outputs\.token \}\}/,
  );
  assert.match(
    saveBlock,
    /run: bash scripts\/brightdesk-archive\/save-records\.sh/,
  );
  const source = fs.readFileSync(script, "utf8");
  assert.doesNotMatch(
    source,
    /push[^\n]*(--force|-f |\+refs)/,
    "Records are never force-pushed",
  );
});
