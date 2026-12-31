const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const { createHash, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const root = path.join(__dirname, "..");
const scripts = path.join(root, "scripts", "brightdesk-archive");
const recoverScript = path.join(scripts, "recover-missing-history.sh");
const workflowPath = path.join(
  root,
  ".github",
  "workflows",
  "brightdesk-archive-copy-reconciliation.yml",
);
const COPY = "/repos/conz20/Brightdesk-Archives-Copy";
const STATE = "refs/heads/brightdesk-archive-state";
const MANIFEST = "Brightdesk-Archives.recovery.json";
const BUNDLE = "Brightdesk-Archives.bundle";
const CHECKSUM = "Brightdesk-Archives.bundle.sha256";
const LFS_PART = "Brightdesk-Archives-LFS.part.0000";
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
);

// Throwaway values made for each test run; nothing here opens a real service.
const throwaway = () => randomBytes(12).toString("hex");
const accepted = throwaway();

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const snapshot = (repo, day, name = "heads/main") =>
  `refs/archive/${repo}/snapshots/202612${day}T000000Z-run${day}-attempt1/${name}`;

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    env: cleanEnv,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")} failed: ${result.stderr}`,
  );
  return result.stdout.trim();
}

class Fixture {
  constructor() {
    this.dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "brightdesk-older-recovery-"),
    );
    this.primary = path.join(this.dir, "primary.git");
    this.work = path.join(this.dir, "work");
    this.releases = [];
    this.assets = new Map();
    this.receipts = [];
    this.bytesSent = new Map();
    this.downloads = [];
    this.visibility = "private";
    this.pageSize = 100;
    this.nextId = 1000;
    run("git", ["init", "-q", "--bare", this.primary], this.dir);
    run("git", ["init", "-q", "--initial-branch=main", this.work], this.dir);
    const names = [
      ...fs
        .readFileSync(path.join(scripts, "sync.sh"), "utf8")
        .match(/^repos=\(([\s\S]*?)^\)/m)[1]
        .matchAll(/Brightdesk-[A-Za-z-]+/g),
    ].map(([name]) => name);
    const repositories = [...names, "Brightdesk-Archives"].map((name) => ({
      name,
      full_name: `conz20/${name}`,
    }));
    assert.equal(repositories.length, 29);
    this.stateSha = this.commit("state", {
      "ARCHIVE-MANIFEST.json": JSON.stringify({
        schema_version: 1,
        repository_count: 29,
        repositories,
        archive_self_recovery: { status: "verified" },
      }),
    });
    this.setPrimary({ [STATE]: this.stateSha });
  }

  commit(message, files) {
    for (const [name, value] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(this.work, name)), {
        recursive: true,
      });
      fs.writeFileSync(path.join(this.work, name), value);
    }
    run("git", ["add", "-A"], this.work);
    run(
      "git",
      [
        "-c",
        "user.name=Recovery test",
        "-c",
        "user.email=recovery-test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-q",
        "--allow-empty",
        "-m",
        message,
      ],
      this.work,
    );
    return run("git", ["rev-parse", "HEAD"], this.work);
  }

  setPrimary(refs) {
    run(
      "git",
      [
        "push",
        "-q",
        this.primary,
        ...Object.entries(refs).map(([ref, sha]) => `${sha}:${ref}`),
      ],
      this.work,
    );
  }

  primaryRefs() {
    const lines = run(
      "git",
      ["for-each-ref", "--format=%(refname) %(objectname)"],
      this.primary,
    ).split("\n");
    return Object.fromEntries(
      lines.filter(Boolean).map((line) => line.split(" ")),
    );
  }

  state() {
    return JSON.parse(
      run("git", ["show", `${STATE}:ARCHIVE-MANIFEST.json`], this.primary),
    ).archive_self_recovery;
  }

  /** Publish one saved recovery point, in the format backup-archive-repository.sh writes. */
  release(day, refs, { lfs = [], damage } = {}) {
    const id = this.nextId++;
    const saved = path.join(this.dir, `saved-${id}`);
    fs.mkdirSync(saved);
    const mirror = path.join(saved, "mirror.git");
    run("git", ["init", "-q", "--bare", mirror], this.dir);
    const all = { [STATE]: this.stateSha, ...refs };
    run(
      "git",
      [
        "push",
        "-q",
        mirror,
        ...Object.entries(all).map(([ref, sha]) => `${sha}:${ref}`),
      ],
      this.work,
    );
    const bundle = path.join(saved, BUNDLE);
    run("git", ["bundle", "create", "-q", bundle, "--all"], mirror);
    const files = { [BUNDLE]: fs.readFileSync(bundle) };
    const bundleSha = sha256(files[BUNDLE]);
    const gitLfs = {
      object_count: lfs.length,
      payload_bytes: 0,
      archive_file: null,
      archive_bytes: 0,
      archive_sha256: null,
      chunk_bytes: 1900000000,
      chunks: [],
    };
    if (lfs.length > 0) {
      const store = path.join(saved, "lfs");
      const inside = lfs.map((payload) => {
        const oid = sha256(payload);
        const file = path.join(oid.slice(0, 2), oid.slice(2, 4), oid);
        fs.mkdirSync(path.dirname(path.join(store, file)), { recursive: true });
        fs.writeFileSync(path.join(store, file), payload);
        gitLfs.payload_bytes += payload.length;
        return file;
      });
      const tar = path.join(saved, "lfs.tar");
      run("tar", ["-cf", tar, "-C", store, ...inside], this.dir);
      files[LFS_PART] = fs.readFileSync(tar);
      const part = {
        name: LFS_PART,
        bytes: files[LFS_PART].length,
        sha256: sha256(files[LFS_PART]),
      };
      Object.assign(gitLfs, {
        archive_file: "Brightdesk-Archives-LFS.tar",
        archive_bytes: part.bytes,
        archive_sha256: part.sha256,
        chunks: [part],
      });
    }
    files[CHECKSUM] = Buffer.from(`${bundleSha}  ${BUNDLE}\n`);
    files[MANIFEST] = Buffer.from(
      JSON.stringify({
        schema_version: 2,
        source_repository: "conz20/Brightdesk-Archives",
        private_recovery_repository: "conz20/Brightdesk-Archives-Copy",
        created_at_utc: `2026-12-${day}T12:00:00Z`,
        archive_head: this.stateSha,
        git_ref_count: Object.keys(all).length,
        bundle_file: BUNDLE,
        bundle_bytes: files[BUNDLE].length,
        bundle_sha256: bundleSha,
        git_lfs: gitLfs,
        verification: {
          source_git_fsck: "passed",
          bundle_verify: "passed",
          local_restore_git_fsck: "passed",
        },
      }),
    );
    if (damage) damage(files);
    const tag = `brightdesk-archive-recovery-202612${day}T120000Z-run${id}-attempt1`;
    const assets = Object.entries(files).map(([name, data]) => {
      const assetId = this.nextId++;
      this.assets.set(assetId, { data, tag, name });
      return { id: assetId, name, size: data.length };
    });
    this.releases.push({
      id,
      tag_name: tag,
      draft: false,
      prerelease: true,
      created_at: `2026-12-${day}T12:00:00Z`,
      published_at: `2026-12-${day}T12:30:00Z`,
      assets,
    });
    return tag;
  }

  async listen() {
    this.server = http.createServer((request, response) =>
      this.answer(request, response),
    );
    await new Promise((resolve) => {
      this.server.listen(0, "127.0.0.1", resolve);
    });
    this.base = `http://127.0.0.1:${this.server.address().port}`;
  }

  answer(request, response) {
    const url = new URL(request.url, this.base);
    const json = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (request.headers.authorization !== `Bearer ${accepted}`) {
      json(401, { message: "Bad credentials" });
      return;
    }
    if (request.method === "POST") {
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => {
        const id = this.nextId++;
        const body = Buffer.concat(chunks);
        if (url.pathname === `${COPY}/releases`) {
          const release = {
            ...JSON.parse(body),
            id,
            created_at: new Date().toISOString(),
            assets: [],
            upload_url: `${this.base}/upload/${id}{?name,label}`,
          };
          this.releases.push(release);
          json(201, release);
        } else {
          const release = this.releases.find(
            (item) => item.id === Number(url.pathname.split("/").pop()),
          );
          const name = url.searchParams.get("name");
          if (name === "Brightdesk-Archives.recovery-receipt.json")
            this.receipts.push(JSON.parse(body));
          this.assets.set(id, { data: body, tag: release.tag_name, name });
          release.assets.push({ id, name, size: body.length });
          json(201, { id });
        }
      });
      return;
    }
    if (request.method === "PATCH") {
      const release = this.releases.find(
        (item) => item.id === Number(url.pathname.split("/").pop()),
      );
      Object.assign(release, {
        draft: false,
        published_at: new Date().toISOString(),
      });
      request.resume();
      json(200, release);
      return;
    }
    if (url.pathname === COPY) {
      json(200, { visibility: this.visibility });
      return;
    }
    if (url.pathname === `${COPY}/releases`) {
      const page = Number(url.searchParams.get("page") || 1);
      const newestFirst = [...this.releases].reverse();
      json(
        200,
        newestFirst.slice((page - 1) * this.pageSize, page * this.pageSize),
      );
      return;
    }
    if (url.pathname.startsWith(`${COPY}/releases/tags/`)) {
      const release = this.releases.find(
        (item) => item.tag_name === url.pathname.split("/").pop(),
      );
      json(release ? 200 : 404, release ?? { message: "Not Found" });
      return;
    }
    const asset = this.assets.get(Number(url.pathname.split("/").pop()));
    if (!asset) {
      json(404, { message: "Not Found" });
      return;
    }
    this.downloads.push(`${asset.tag}/${asset.name}`);
    response.writeHead(200, {
      "content-type": "application/octet-stream",
      "content-length": asset.data.length,
    });
    // Send in pieces and only as fast as the reader takes them, like a real download.
    const name = `${asset.tag}/${asset.name}`;
    const piece = 256 * 1024;
    let sent = 0;
    const send = () => {
      while (sent < asset.data.length && !response.destroyed) {
        const more = response.write(asset.data.subarray(sent, sent + piece));
        sent += piece;
        this.bytesSent.set(name, sent);
        if (!more) {
          response.once("drain", send);
          return;
        }
      }
      response.end();
    };
    send();
  }

  /** Run the real backup script; only the addresses lead to this computer. */
  backup(runId) {
    const bin = path.join(this.dir, "bin");
    fs.mkdirSync(bin, { recursive: true });
    const realCurl = run("bash", ["-c", "command -v curl"], this.dir);
    fs.writeFileSync(
      path.join(bin, "curl"),
      `#!/usr/bin/env bash\nexec ${realCurl} "\${@/#https:\\/\\/api.github.com/${this.base}}"\n`,
      { mode: 0o755 },
    );
    // Git LFS keeps one address per target, so each needs its own spelling.
    const github = {
      [`file://${this.primary}`]:
        "https://github.com/conz20/Brightdesk-Archives.git",
      [this.primary]: "git@github.com:conz20/Brightdesk-Archives.git",
    };
    const env = {
      ...cleanEnv,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      RUNNER_TEMP: path.join(this.dir, "runner"),
      GITHUB_STEP_SUMMARY: path.join(this.dir, "summary.md"),
      GITHUB_RUN_ID: String(runId),
      GITHUB_RUN_ATTEMPT: "1",
      ARCHIVE_SSH_KEY_PATH: "unused",
      GIT_SSH_COMMAND: "false",
      GIT_CONFIG_COUNT: "2",
      NO_PROXY: "127.0.0.1",
      no_proxy: "127.0.0.1",
    };
    Object.entries(github).forEach(([target, address], index) => {
      env[`GIT_CONFIG_KEY_${index}`] = `url.${target}.insteadOf`;
      env[`GIT_CONFIG_VALUE_${index}`] = address;
    });
    env.ARCHIVE_READ_TOKEN = accepted;
    env.RECOVERY_WRITE_TOKEN = accepted;
    fs.mkdirSync(env.RUNNER_TEMP, { recursive: true });
    return this.start(path.join(scripts, "backup-archive-repository.sh"), env);
  }

  start(script, env) {
    return new Promise((resolve) => {
      const child = spawn("bash", [script], { cwd: root, env });
      let output = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        output += chunk;
      });
      child.on("close", (status) => resolve({ status, output }));
    });
  }

  recover(extra = {}, credential = accepted) {
    const env = {
      ...cleanEnv,
      RUNNER_TEMP: path.join(this.dir, "runner"),
      GITHUB_STEP_SUMMARY: path.join(this.dir, "summary.md"),
      GITHUB_RUN_ID: "42",
      GITHUB_RUN_ATTEMPT: "1",
      RECOVERY_API_BASE: this.base,
      ARCHIVE_SSH_URL: this.primary,
      // A run may supply the real Archives engine as well.
      REQUIRE_RECOVERY_ENGINE: process.env.RECOVERY_ENGINE_BIN
        ? "true"
        : "false",
      NO_PROXY: "127.0.0.1",
      no_proxy: "127.0.0.1",
      ...extra,
    };
    env.RECOVERY_COPY_TOKEN = credential;
    return new Promise((resolve) => {
      const child = spawn("bash", [recoverScript], { cwd: root, env });
      let output = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        output += chunk;
      });
      child.on("close", (status) => resolve({ status, output }));
    });
  }

  summary() {
    return fs.readFileSync(path.join(this.dir, "summary.md"), "utf8");
  }

  async close() {
    if (this.server) {
      this.server.closeAllConnections();
      await new Promise((resolve) => {
        this.server.close(resolve);
      });
    }
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

function recoveryTest(name, body) {
  test(name, { timeout: 180000 }, async () => {
    const f = new Fixture();
    try {
      await f.listen();
      await body(f);
    } finally {
      await f.close();
    }
  });
}

recoveryTest(
  "returns a save point that only an older copy still holds, and records it on both sides",
  async (f) => {
    const lost = f.commit("lost", { "a.txt": "only the older copy has this" });
    const current = f.commit("current", { "a.txt": "newer" });
    const kept = {
      "refs/archive/Brightdesk-Pages/heads/main": current,
      [snapshot("Brightdesk-Pages", 30)]: current,
    };
    f.setPrimary(kept);
    const older = f.release(29, {
      "refs/archive/Brightdesk-Pages/heads/main": lost,
      [snapshot("Brightdesk-Pages", 29)]: lost,
    });
    f.release(30, kept);

    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    const after = f.primaryRefs();
    assert.equal(
      after[snapshot("Brightdesk-Pages", 29)],
      lost,
      "the lost save point must be back in primary",
    );
    assert.equal(
      after["refs/archive/Brightdesk-Pages/heads/main"],
      current,
      "a newer branch must not go backwards",
    );
    assert.equal(
      Object.keys(after).length,
      4,
      "an ordinary branch update must not be treated as a conflict",
    );
    assert.equal(f.state().last_reconciliation.recovery_release_tag, older);
    assert.equal(f.state().last_reconciliation.restored_ref_count, 1);
    assert.equal(f.receipts.length, 1, "the Copy must receive a confirmation");
    assert.equal(f.receipts[0].recovery_release_tag, older);
    assert.equal(f.receipts[0].restored_ref_count, 1);

    const again = await f.recover();
    assert.equal(again.status, 0, again.output);
    assert.deepEqual(
      Object.keys(f.primaryRefs()),
      Object.keys(after),
      "a second run must add nothing",
    );
    assert.equal(
      f.receipts.length,
      1,
      "nothing to return means nothing is written",
    );
  },
);

recoveryTest(
  "collects save points scattered over several older copies, on several result pages",
  async (f) => {
    const one = f.commit("one", { "a.txt": "1" });
    const two = f.commit("two", { "a.txt": "2" });
    const record = f.commit("record", { "issues.json": "[]" });
    f.pageSize = 1;
    f.release(27, {
      [snapshot("Brightdesk-Notes", 27)]: one,
      "refs/brightdesk-records/Brightdesk-Notes/latest": record,
    });
    f.release(28, { [snapshot("Brightdesk-Sheets", 28)]: two });
    f.release(30, {});
    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    const after = f.primaryRefs();
    assert.equal(after[snapshot("Brightdesk-Notes", 27)], one);
    assert.equal(after[snapshot("Brightdesk-Sheets", 28)], two);
    assert.equal(
      after["refs/brightdesk-records/Brightdesk-Notes/latest"],
      record,
    );
    assert.equal(f.receipts.length, 2);
  },
);

recoveryTest(
  "skips a damaged copy, uses an earlier good one, and still raises a warning",
  async (f) => {
    const lost = f.commit("lost", { "a.txt": "lost" });
    const ref = snapshot("Brightdesk-Pages", 25);
    const good = f.release(28, { [ref]: lost });
    f.release(
      29,
      { [ref]: lost },
      {
        damage: (files) => {
          const bytes = files[BUNDLE];
          bytes[bytes.length - 40] ^= 0xff;
        },
      },
    );
    const result = await f.recover();
    assert.equal(f.primaryRefs()[ref], lost, result.output);
    assert.equal(f.state().last_reconciliation.recovery_release_tag, good);
    assert.notEqual(
      result.status,
      0,
      "a damaged copy must be reported even though the item came back",
    );
    assert.match(result.output, /::error::.*damaged or unusable/);
  },
);

recoveryTest(
  "changes nothing when every copy of the item is damaged",
  async (f) => {
    const lost = f.commit("lost", { "a.txt": "lost" });
    const before = f.primaryRefs();
    f.release(
      29,
      { [snapshot("Brightdesk-Pages", 25)]: lost },
      {
        damage: (files) => {
          files[BUNDLE] = files[BUNDLE].subarray(0, files[BUNDLE].length - 20);
        },
      },
    );
    const result = await f.recover();
    assert.notEqual(result.status, 0);
    assert.match(result.output, /could not be returned/);
    assert.deepEqual(f.primaryRefs(), before);
  },
);

recoveryTest(
  "stops for a person when saved copies disagree about a fixed save point",
  async (f) => {
    const a = f.commit("a", { "a.txt": "a" });
    const b = f.commit("b", { "a.txt": "b" });
    f.setPrimary({ [snapshot("Brightdesk-Decks", 21)]: a });
    const before = f.primaryRefs();
    f.release(28, {
      [snapshot("Brightdesk-Pages", 20)]: a,
      [snapshot("Brightdesk-Decks", 21)]: b,
    });
    f.release(29, { [snapshot("Brightdesk-Pages", 20)]: b });
    const result = await f.recover();
    assert.notEqual(result.status, 0);
    assert.match(result.output, /::error::2 saved item\(s\) differ/);
    assert.deepEqual(
      f.primaryRefs(),
      before,
      "nothing may be chosen automatically",
    );
  },
);

recoveryTest(
  "never brings back work branches deleted from Archives itself, or unrelated repositories",
  async (f) => {
    const sha = f.commit("x", { "a.txt": "x" });
    const before = f.primaryRefs();
    f.release(29, {
      "refs/heads/finished-work": sha,
      "refs/tags/old": sha,
      "refs/archive/AI-Feature-Hider/heads/main": sha,
      "refs/archive/Brightdesk-Other/heads/main": sha,
    });
    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    assert.deepEqual(f.primaryRefs(), before);
    assert.match(
      f.summary(),
      /Archives' own removed branches or tags left alone: \*\*2\*\*/,
    );
    assert.doesNotMatch(
      result.output + f.summary(),
      /finished-work|AI-Feature-Hider/,
      "public logs show counts only",
    );
  },
);

recoveryTest(
  "leaves out an old branch name that a current branch has replaced",
  async (f) => {
    const sha = f.commit("x", { "a.txt": "x" });
    f.setPrimary({ "refs/archive/Brightdesk-Pages/heads/work/new": sha });
    const lost = snapshot("Brightdesk-Pages", 26);
    f.release(29, {
      "refs/archive/Brightdesk-Pages/heads/work": sha,
      [lost]: sha,
    });
    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    assert.equal(f.primaryRefs()[lost], sha);
    assert.equal(
      f.primaryRefs()["refs/archive/Brightdesk-Pages/heads/work"],
      undefined,
    );
  },
);

recoveryTest(
  "returns a real Git LFS file from an older copy and reads it back from primary",
  async (f) => {
    const payload = Buffer.concat([
      Buffer.from("Brightdesk recording\n"),
      randomBytes(4096),
    ]);
    const pointer = `version https://git-lfs.github.com/spec/v1\noid sha256:${sha256(payload)}\nsize ${payload.length}\n`;
    const sha = f.commit("media", { "media.bin": pointer });
    const ref = snapshot("Brightdesk-Voice", 24);
    f.release(28, { [ref]: sha }, { lfs: [payload] });
    f.release(29, {});
    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    assert.equal(f.primaryRefs()[ref], sha);
    assert.equal(f.state().last_reconciliation.git_lfs_transfer, "passed");

    // Read the file through primary alone, as someone using Archives would.
    const restored = path.join(f.dir, "restored");
    run("git", ["init", "-q", restored], f.dir);
    run("git", ["remote", "add", "origin", f.primary], restored);
    run(
      "git",
      ["fetch", "-q", "origin", `${ref}:refs/heads/restored`],
      restored,
    );
    run("git", ["lfs", "fetch", "origin", "refs/heads/restored"], restored);
    const oid = sha256(payload);
    const object = path.join(
      restored,
      ".git",
      "lfs",
      "objects",
      oid.slice(0, 2),
      oid.slice(2, 4),
      oid,
    );
    assert.deepEqual(
      fs.readFileSync(object),
      payload,
      "the real file must come out of primary",
    );
  },
);

recoveryTest(
  "refuses a Copy that is not private, wrong credentials, and an unreachable Copy",
  async (f) => {
    const lost = f.commit("lost", { "a.txt": "lost" });
    const before = f.primaryRefs();
    f.release(29, { [snapshot("Brightdesk-Pages", 25)]: lost });
    f.visibility = "public";
    const open = await f.recover();
    assert.notEqual(open.status, 0);
    assert.match(open.output, /not confirmed private/);
    assert.equal(f.downloads.length, 0);
    f.visibility = "private";
    const refused = throwaway();
    const wrong = await f.recover({}, refused);
    assert.notEqual(wrong.status, 0);
    assert.match(wrong.output, /HTTP 401/);
    assert.ok(
      !wrong.output.includes(refused),
      "credentials must stay out of the log",
    );
    const gone = await f.recover({ RECOVERY_API_BASE: "http://127.0.0.1:9" });
    assert.notEqual(gone.status, 0);
    assert.match(gone.output, /could not be reached/);
    assert.deepEqual(f.primaryRefs(), before);
  },
);

recoveryTest(
  "reads only the list at the start of a large copy when nothing is missing",
  async (f) => {
    const big = f.commit("big", { "big.dat": randomBytes(48 * 1024 * 1024) });
    const refs = { [snapshot("Brightdesk-Pages", 28)]: big };
    f.setPrimary(refs);
    const tag = f.release(29, refs);
    const result = await f.recover();
    assert.equal(result.status, 0, result.output);
    assert.deepEqual(f.downloads, [`${tag}/${BUNDLE}`]);
    const sent = f.bytesSent.get(`${tag}/${BUNDLE}`);
    assert.ok(
      sent < 16 * 1024 * 1024,
      `expected only the start of the copy, but ${sent} bytes were sent`,
    );
  },
);

recoveryTest(
  "the read-only check counts copies without touching primary Archives",
  async (f) => {
    const sha = f.commit("x", { "a.txt": "x" });
    f.release(29, { [snapshot("Brightdesk-Pages", 25)]: sha });
    const result = await f.recover({
      RECOVERY_VERIFY_ONLY: "true",
      ARCHIVE_SSH_URL: "/does/not/exist",
    });
    assert.equal(result.status, 0, result.output);
    assert.match(
      f.summary(),
      /Saved recovery points whose contents list could be read: \*\*1 of 1\*\*/,
    );
    assert.equal(f.receipts.length, 0);
  },
);

test("the workflow runs the older-copy search and keeps branch checks out of the backup queue", () => {
  const workflow = fs.readFileSync(workflowPath, "utf8");
  assert.match(
    workflow,
    /bash scripts\/brightdesk-archive\/recover-missing-history\.sh/,
  );
  assert.match(
    workflow,
    /if: \$\{\{ !cancelled\(\) && steps\.recovery-copy-token\.outcome == 'success' \}\}/,
  );
  assert.match(
    workflow,
    /group: brightdesk-archive-self-recovery\$\{\{ github\.ref != 'refs\/heads\/main' && '-branch-check' \|\| '' \}\}/,
  );
});

test("the watchdog watches the return path as well", () => {
  const watchdog = fs.readFileSync(path.join(scripts, "watchdog.sh"), "utf8");
  const workflow = fs.readFileSync(
    path.join(root, ".github", "workflows", "brightdesk-archive-watchdog.yml"),
    "utf8",
  );
  assert.match(workflow, /- Brightdesk archive emergency-copy reconciliation/);
  assert.match(
    watchdog,
    /latest_successful_run "brightdesk-archive-copy-reconciliation\.yml" "recovery reconciliation"/,
  );
});

recoveryTest("full rehearsal: real backup, loss, another backup, automatic return and confirmation", async (f) => {
  const payload = randomBytes(4096);
  const oid = sha256(payload);
  const stored = path.join(
    f.primary,
    "lfs",
    "objects",
    oid.slice(0, 2),
    oid.slice(2, 4),
    oid,
  );
  // Made first, so that only the save point uses the large file.
  const main = f.commit("Archives itself", { "README.md": "Archives" });
  const sha = f.commit("save point with a large file", {
    "media.bin": `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${payload.length}\n`,
  });
  const item = snapshot("Brightdesk-Voice", 20);
  fs.mkdirSync(path.dirname(stored), { recursive: true });
  fs.writeFileSync(stored, payload);
  f.setPrimary({ "refs/heads/main": main, [item]: sha });
  run("git", ["symbolic-ref", "HEAD", "refs/heads/main"], f.primary);

  // 1. Primary is backed up, and the Copy proves it can be read and restored.
  const first = await f.backup(1);
  assert.equal(first.status, 0, first.output);
  const goodCopy = f.releases[0].tag_name;
  assert.equal(f.state().last_verified_recovery.release_tag, goodCopy);

  // 2. The item and its large file are lost, and the next backup misses them.
  run("git", ["update-ref", "-d", item], f.primary);
  fs.rmSync(stored);
  const second = await f.backup(2);
  assert.equal(second.status, 0, second.output);
  assert.equal(f.releases.length, 2);

  // 3. Archives notices, asks, checks and takes the item back from the Copy.
  const before = f.primaryRefs();
  const result = await f.recover();
  assert.equal(result.status, 0, result.output);
  assert.equal(f.primaryRefs()[item], sha);
  assert.deepEqual(fs.readFileSync(stored), payload);
  for (const [ref, value] of Object.entries(before)) {
    if (ref !== STATE) assert.equal(f.primaryRefs()[ref], value);
  }

  // 4. Both sides hold the same record of what happened.
  const { last_retrieval_request: asked, last_reconciliation: done } =
    f.state();
  assert.equal(asked.recovery_release_tag, goodCopy);
  assert.equal(done.request_id, asked.request_id);
  assert.equal(done.restored_ref_count, 1);
  assert.equal(done.git_lfs_transfer, "passed");
  assert.equal(f.receipts.length, 1);
  assert.equal(f.receipts[0].request_id, asked.request_id);
});
