// Runs the real backup scripts against small throwaway repositories. Git's
// insteadOf setting redirects the GitHub addresses, so nothing leaves this machine.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..");
const scripts = path.join(root, "scripts", "brightdesk-archive");
const stateBranch = "brightdesk-archive-state";
// The scripts only check that these settings are present; no credential is used.
const dummy = "unused";

function available(command, args) {
  return spawnSync(command, args, { encoding: "utf8" }).status === 0;
}

const skip =
  process.platform !== "linux" ||
  !available("git", ["lfs", "version"]) ||
  !available("jq", ["--version"])
    ? "needs Linux with Git LFS and jq, as on the backup runner"
    : false;

// A copy of the environment without any Git settings from the calling process.
function cleanEnvironment(home) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
  );
  return {
    ...env,
    HOME: home,
    XDG_CONFIG_HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: path.join(home, "gitconfig"),
  };
}

function setUp() {
  const temp = fs.mkdtempSync(
    path.join(os.tmpdir(), "brightdesk-archive-e2e-"),
  );
  const env = cleanEnvironment(temp);
  const git = (...args) => {
    const result = spawnSync("git", args, { encoding: "utf8", env });
    assert.equal(
      result.status,
      0,
      "git " + args.join(" ") + "\n" + result.stderr,
    );
    return result.stdout.trim();
  };
  const identity = [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
  ];
  const sync = fs.readFileSync(path.join(scripts, "sync.sh"), "utf8");
  const repositories = sync
    .match(/^repos=\(([\s\S]*?)\)/m)[1]
    .trim()
    .split(/\s+/);

  const create = (name, files) => {
    const work = path.join(temp, "work", name);
    git("init", "--quiet", "--initial-branch=main", work);
    for (const [file, content] of Object.entries(files))
      fs.writeFileSync(path.join(work, file), content);
    git("-C", work, "add", ".");
    git("-C", work, ...identity, "commit", "--quiet", "-m", "start");
    git(
      "clone",
      "--quiet",
      "--bare",
      work,
      path.join(temp, "remote", name + ".git"),
    );
  };
  for (const name of repositories) create(name, { "README.md": name });
  const register = repositories.map((name) => ({
    name,
    full_name: "conz20/" + name,
    safe_version: null,
    history: [],
  }));
  create("Brightdesk-Archives", {
    "README.md": "code that must not reach the state branch",
    "ARCHIVE-MANIFEST.json": JSON.stringify({
      repository_count: 29,
      repositories: [...repositories, "Brightdesk-Archives"].map((name) => ({
        name,
      })),
    }),
    "VERSION-REGISTER.json": JSON.stringify({
      schema_version: 2,
      repositories: register,
    }),
  });

  // The global file holds only the redirects: like a fresh runner, it has no identity.
  const remote = "file://" + path.join(temp, "remote") + "/";
  fs.writeFileSync(
    env.GIT_CONFIG_GLOBAL,
    '[user]\n\tuseConfigOnly = true\n[url "' +
      remote +
      '"]\n' +
      "\tinsteadOf = https://github.com/conz20/\n\tinsteadOf = git@github.com:conz20/\n",
  );
  const keyFile = path.join(temp, "ssh-file");
  fs.writeFileSync(keyFile, dummy);

  // GitHub answers an unsigned request with 401 for a private repository.
  const bin = path.join(temp, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, "curl"),
    "#!/bin/bash\nprintf '%s' \"${ARCHIVE_STATUS:-401}\"\n",
    { mode: 0o755 },
  );

  const archive = path.join(temp, "remote", "Brightdesk-Archives.git");
  const run = (id, extra = {}) => {
    const summary = path.join(temp, "summary-" + id + ".md");
    const result = spawnSync("bash", [path.join(scripts, "sync.sh")], {
      encoding: "utf8",
      cwd: root,
      timeout: 240000,
      env: {
        ...env,
        PATH: bin + path.delimiter + process.env.PATH,
        RUNNER_TEMP: path.join(temp, "runner"),
        GITHUB_STEP_SUMMARY: summary,
        GITHUB_RUN_ID: id,
        GITHUB_RUN_ATTEMPT: "1",
        SOURCE_READ_TOKEN: dummy,
        ARCHIVE_SSH_KEY_PATH: keyFile,
        GIT_SSH_COMMAND: "false",
        VERSION_HISTORY_ENABLED: "true",
        ...extra,
      },
    });
    return {
      ...result,
      summary: fs.existsSync(summary) ? fs.readFileSync(summary, "utf8") : "",
    };
  };
  const state = (file) =>
    JSON.parse(git("-C", archive, "show", stateBranch + ":" + file));
  return { temp, git, archive, run, state, repositories, identity };
}

for (const history of ["true", "false"]) {
  test(
    "the first backup on a fresh runner completes and is recorded (Version History " +
      history +
      ")",
    { skip },
    () => {
      const { temp, git, archive, run, state, repositories } = setUp();
      try {
        const result = run("1", { VERSION_HISTORY_ENABLED: history });
        assert.equal(result.status, 0, result.stdout + result.stderr);
        assert.match(result.summary, /archived and verified: 28 \/ 28/);

        assert.deepEqual(
          git("-C", archive, "ls-tree", "--name-only", stateBranch).split("\n"),
          ["ARCHIVE-MANIFEST.json", "VERSION-REGISTER.json"],
          "The state branch must hold only the two metadata files",
        );
        const manifest = state("ARCHIVE-MANIFEST.json");
        assert.equal(manifest.baseline_status, "verified");
        assert.equal(
          manifest.repositories.filter(
            (entry) => entry.backup_status === "verified",
          ).length,
          28,
        );
        for (const name of repositories) {
          const source = git(
            "-C",
            path.join(temp, "remote", name + ".git"),
            "rev-parse",
            "main",
          );
          assert.equal(
            git(
              "-C",
              archive,
              "rev-parse",
              "refs/archive/" + name + "/heads/main",
            ),
            source,
          );
        }
        const events = state("VERSION-REGISTER.json").repositories.flatMap(
          (entry) => entry.history,
        );
        assert.equal(events.length, history === "true" ? 28 : 0);

        assert.doesNotMatch(
          result.stdout + result.summary,
          /Brightdesk-Lists/,
          "Public logs must not name the private source",
        );
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    },
  );
}

test(
  "a second backup keeps the first snapshot, and an old version can be restored",
  { skip },
  () => {
    const { temp, git, archive, run, state, identity } = setUp();
    try {
      const first = run("1");
      assert.equal(first.status, 0, first.stdout + first.stderr);
      const work = path.join(temp, "work", "Brightdesk-Pages");
      const before = git("-C", work, "rev-parse", "HEAD");
      fs.writeFileSync(path.join(work, "README.md"), "newer work");
      git("-C", work, ...identity, "commit", "--quiet", "-am", "newer");
      git(
        "-C",
        work,
        "push",
        "--quiet",
        path.join(temp, "remote", "Brightdesk-Pages.git"),
        "main",
      );

      const second = run("2");
      assert.equal(second.status, 0, second.stdout + second.stderr);
      const pages = state("VERSION-REGISTER.json").repositories.find(
        (entry) => entry.name === "Brightdesk-Pages",
      );
      assert.equal(pages.history.length, 2);
      assert.equal(
        state("ARCHIVE-MANIFEST.json").repositories.find(
          (entry) => entry.name === "Brightdesk-Pages",
        ).baseline_commit,
        before,
      );

      const snapshots = git(
        "-C",
        archive,
        "for-each-ref",
        "--format=%(refname) %(objectname)",
        "refs/archive/Brightdesk-Pages/snapshots",
      ).split("\n");
      const oldest = snapshots.find((line) => line.includes("-run1-"));
      assert.ok(
        oldest && oldest.endsWith(before),
        "The first snapshot must be unchanged",
      );
      const restored = path.join(temp, "restored");
      git("init", "--quiet", restored);
      git(
        "-C",
        restored,
        "fetch",
        "--quiet",
        "file://" + archive,
        oldest.split(" ")[0],
      );
      git("-C", restored, "checkout", "--quiet", "FETCH_HEAD");
      assert.equal(
        fs.readFileSync(path.join(restored, "README.md"), "utf8"),
        "Brightdesk-Pages",
      );
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  },
);

test(
  "one unreadable source fails the run and never marks the baseline as verified",
  { skip },
  () => {
    const { temp, git, archive, run, state } = setUp();
    try {
      fs.rmSync(path.join(temp, "remote", "Brightdesk-Sheets.git"), {
        recursive: true,
      });
      const result = run("1");
      assert.notEqual(result.status, 0);
      assert.match(result.summary, /FAILED: Brightdesk-Sheets \(clone\)/);
      assert.equal(state("ARCHIVE-MANIFEST.json").baseline_status, undefined);
      assert.equal(
        git("-C", archive, "for-each-ref", "refs/archive/Brightdesk-Sheets"),
        "",
      );
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  },
);

test(
  "a branch name reused as a folder does not block later backups, and the old work is kept",
  { skip },
  () => {
    const { temp, git, archive, run } = setUp();
    try {
      const work = path.join(temp, "work", "Brightdesk-Pages");
      const remote = path.join(temp, "remote", "Brightdesk-Pages.git");
      const before = git("-C", work, "rev-parse", "HEAD");
      git("-C", work, "push", "--quiet", remote, "main:work", "main:tidy/up");
      const first = run("1");
      assert.equal(first.status, 0, first.stdout + first.stderr);

      git("-C", work, "push", "--quiet", remote, ":work", ":tidy/up");
      git("-C", work, "push", "--quiet", remote, "main:work/new", "main:tidy");
      const second = run("2");
      assert.equal(second.status, 0, second.stdout + second.stderr);

      const names = git(
        "-C",
        archive,
        "for-each-ref",
        "--format=%(refname:lstrip=3) %(objectname)",
        "refs/archive/Brightdesk-Pages",
      ).split("\n");
      const stable = names.filter((line) => line.startsWith("heads/"));
      assert.deepEqual(
        stable.map((line) => line.split(" ")[0]),
        ["heads/main", "heads/tidy", "heads/work/new"],
      );
      for (const old of ["heads/work", "heads/tidy/up"]) {
        assert.ok(
          names.some(
            (line) =>
              line.includes("-run1-") && line.endsWith("/" + old + " " + before),
          ),
          "The first snapshot of " + old + " must be kept",
        );
      }
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  },
);

test(
  "an archived branch that no snapshot holds is never removed",
  { skip },
  () => {
    const { temp, git, archive, run } = setUp();
    try {
      const work = path.join(temp, "work", "Brightdesk-Pages");
      const only = "refs/archive/Brightdesk-Pages/heads/work";
      git("-C", work, "push", "--quiet", archive, "main:" + only);
      git(
        "-C",
        work,
        "push",
        "--quiet",
        path.join(temp, "remote", "Brightdesk-Pages.git"),
        "main:work/new",
      );
      const result = run("1");
      assert.notEqual(result.status, 0);
      assert.match(result.summary, /FAILED: Brightdesk-Pages \(branch name/);
      assert.ok(git("-C", archive, "rev-parse", only));
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  },
);

for (const [status, reason] of [
  ["200", /Brightdesk-Archives is public/],
  ["503", /could not be confirmed/],
]) {
  test(
    "nothing is backed up when the Archive privacy check returns " + status,
    { skip },
    () => {
      const { temp, git, archive, run } = setUp();
      try {
        const result = run("1", { ARCHIVE_STATUS: status });
        assert.notEqual(result.status, 0);
        assert.match(result.stdout, reason);
        assert.equal(git("-C", archive, "for-each-ref", "refs/archive"), "");
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    },
  );
}

for (const [visibility, body] of [
  ["public", '{"visibility":"public"}'],
  ["unreadable", ""],
]) {
  test(
    "the second copy refuses a " +
      visibility +
      " destination before reading the private Archive",
    { skip },
    () => {
      const temp = fs.mkdtempSync(
        path.join(os.tmpdir(), "brightdesk-archive-guard-"),
      );
      try {
        const bin = path.join(temp, "bin");
        const calls = path.join(temp, "calls.log");
        fs.mkdirSync(bin);
        const stub = (name, lines) =>
          fs.writeFileSync(
            path.join(bin, name),
            [
              "#!/bin/bash",
              'echo "' + name + ' called" >> "$CALL_LOG"',
              ...lines,
            ].join("\n"),
            { mode: 0o755 },
          );
        stub("curl", body ? ["printf '%s' '" + body + "'"] : ["exit 22"]);
        stub("git", ["exit 99"]);
        const result = spawnSync(
          "bash",
          [path.join(scripts, "backup-archive-repository.sh")],
          {
            encoding: "utf8",
            timeout: 30000,
            env: {
              ...cleanEnvironment(temp),
              PATH: bin + path.delimiter + process.env.PATH,
              CALL_LOG: calls,
              RUNNER_TEMP: temp,
              GITHUB_STEP_SUMMARY: path.join(temp, "summary.md"),
              GITHUB_RUN_ID: "1",
              GITHUB_RUN_ATTEMPT: "1",
              ARCHIVE_READ_TOKEN: dummy,
              RECOVERY_WRITE_TOKEN: dummy,
              ARCHIVE_SSH_KEY_PATH: temp,
              GIT_SSH_COMMAND: "false",
            },
          },
        );
        assert.notEqual(result.status, 0);
        assert.match(result.stdout, /not confirmed as private/);
        assert.deepEqual(
          fs.readFileSync(calls, "utf8").trim().split("\n"),
          ["curl called"],
          "Only the visibility check may run",
        );
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    },
  );
}
