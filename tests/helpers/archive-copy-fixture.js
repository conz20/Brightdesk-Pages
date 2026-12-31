'use strict';

// A small, real stand-in for primary Archives and the private emergency copy:
// real Git repositories, real bundles, real Git LFS and a local web server that
// answers the few GitHub release requests the recovery controller makes.

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { WORKING_REPOSITORIES } = require('../../scripts/brightdesk-archive/append-version-history');

const root = path.join(__dirname, '..', '..');
const STATE_REF = 'refs/heads/brightdesk-archive-state';
const PRIMARY = 'conz20/Brightdesk-Archives';
const COPY = 'conz20/Brightdesk-Archives-Copy';
const FILE = {
  manifest: 'Brightdesk-Archives.recovery.json',
  bundle: 'Brightdesk-Archives.bundle',
  checksum: 'Brightdesk-Archives.bundle.sha256',
  part: (index) => 'Brightdesk-Archives-LFS.part.' + String(index).padStart(4, '0'),
};

// A test started from a Git hook must never write to the outer repository.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
Object.assign(cleanEnv, {
  GIT_AUTHOR_NAME: 'Recovery test',
  GIT_AUTHOR_EMAIL: 'recovery-test@example.invalid',
  GIT_COMMITTER_NAME: 'Recovery test',
  GIT_COMMITTER_EMAIL: 'recovery-test@example.invalid',
  GIT_CONFIG_GLOBAL: os.devNull,
});

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** A backup run's folder name for one day in December 2026. */
const stamp = (day, run = 5000 + Number(day), clock = '135724') => `202612${day}T${clock}Z-run${run}-attempt1`;

function git(args, cwd, options = {}) {
  const result = spawnSync('git', args, {
    cwd,
    env: cleanEnv,
    encoding: 'utf8',
    ...options,
  });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
  return result.stdout.trim();
}

class World {
  constructor() {
    this.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-copy-world-'));
    this.primary = path.join(this.dir, 'primary.git');
    this.source = path.join(this.dir, 'source.git');
    this.packages = path.join(this.dir, 'packages');
    this.credential = randomUUID();
    this.releases = [];
    this.nextId = 100;
    this.requests = [];
    this.visibility = 'private';
    this.runNumber = 0;
    this.fail = () => 0;
    fs.mkdirSync(this.packages);
    git(['init', '--quiet', '--bare', this.primary], this.dir);
    git(['init', '--quiet', '--bare', this.source], this.dir);
  }

  /** Make a commit in the object store used to build both repositories. */
  commit(files, parent) {
    const lines = Object.entries(files).map(([name, content]) => {
      const blob = git(['hash-object', '-w', '--stdin'], this.source, {
        input: content,
      });
      return `100644 blob ${blob}\t${name}`;
    });
    const tree = git(['mktree'], this.source, {
      input: lines.join('\n') + '\n',
    });
    return git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'saved version'], this.source);
  }

  /** Put exact refs into primary Archives. */
  setPrimary(refs) {
    for (const [ref, sha] of Object.entries(refs)) {
      git(['push', '--quiet', '--force', this.primary, `${sha}:${ref}`], this.source);
    }
  }

  dropPrimary(ref) {
    git(['update-ref', '-d', ref], this.primary);
  }

  primaryRefs() {
    const text = git(['for-each-ref', '--format=%(objectname) %(refname)'], this.primary);
    return Object.fromEntries(
      text
        .split('\n')
        .filter(Boolean)
        .map((line) => [line.slice(41), line.slice(0, 40)]),
    );
  }

  /** Refs other than the state branch, which every run updates. */
  dataRefs() {
    const refs = this.primaryRefs();
    delete refs[STATE_REF];
    return refs;
  }

  /** `history` lists `[ref, commit]` pairs per repository. */
  setState({ history = {}, recovery = {} } = {}) {
    const named = (name) => ({ name, full_name: 'conz20/' + name });
    const manifest = {
      schema_version: 1,
      repository_count: 29,
      archive_repository: PRIMARY,
      repositories: [...WORKING_REPOSITORIES, 'Brightdesk-Archives'].map(named),
      archive_self_recovery: { status: 'verified', ...recovery },
    };
    const register = {
      schema_version: 2,
      repositories: WORKING_REPOSITORIES.map((name) => ({
        ...named(name),
        safe_version: null,
        history: (history[name] || []).map(([ref, sha]) => ({
          archive_ref: ref,
          commit_sha: sha,
        })),
      })),
    };
    this.stateSha = this.commit({
      'ARCHIVE-MANIFEST.json': JSON.stringify(manifest, null, 2) + '\n',
      'VERSION-REGISTER.json': JSON.stringify(register, null, 2) + '\n',
    });
    this.setPrimary({ [STATE_REF]: this.stateSha });
    return this.stateSha;
  }

  /** The recovery section of the live status file in primary Archives. */
  recovery() {
    return JSON.parse(git(['show', `${STATE_REF}:ARCHIVE-MANIFEST.json`], this.primary)).archive_self_recovery;
  }

  /**
   * Publish a recovery point in the emergency copy, in the format written by
   * backup-archive-repository.sh. `lfs` maps object IDs to payloads.
   */
  publish(day, refs, { lfs = null, partBytes = 1900000000, damage = {}, drop = [] } = {}) {
    const dir = path.join(this.packages, String(this.nextId));
    const mirror = path.join(dir, 'mirror.git');
    fs.mkdirSync(dir);
    git(['init', '--quiet', '--bare', mirror], this.dir);
    const all = { [STATE_REF]: this.stateSha, ...refs };
    for (const [ref, sha] of Object.entries(all)) {
      git(['push', '--quiet', mirror, `${sha}:${ref}`], this.source);
    }
    const bundleFile = path.join(dir, 'bundle');
    git(['bundle', 'create', '--quiet', bundleFile, '--all'], mirror);
    const bundle = fs.readFileSync(bundleFile);
    const files = {
      [FILE.bundle]: bundle,
      [FILE.checksum]: `${sha256(bundle)}  ${FILE.bundle}\n`,
    };
    const manifest = {
      schema_version: 2,
      source_repository: PRIMARY,
      private_recovery_repository: COPY,
      created_at_utc: `2026-12-${day}T13:57:24Z`,
      archive_head: this.stateSha,
      git_ref_count: Object.keys(all).length,
      bundle_file: FILE.bundle,
      bundle_bytes: bundle.length,
      bundle_sha256: sha256(bundle),
      git_lfs: this.packLfs(dir, lfs, partBytes, files),
      verification: { source_git_fsck: 'passed', bundle_verify: 'passed' },
    };
    if (damage.manifest) damage.manifest(manifest);
    files[FILE.manifest] = JSON.stringify(manifest, null, 2) + '\n';
    if (damage.files) damage.files(files);
    for (const missing of drop) delete files[missing];
    return this.addRelease('brightdesk-archive-recovery-' + stamp(day), files, `2026-12-${day}T14:05:00Z`);
  }

  /** Back up everything primary holds now, as the daily backup would. */
  publishPrimary(day) {
    const refs = this.dataRefs();
    for (const ref of [STATE_REF, ...Object.keys(refs)]) {
      git(['fetch', '--quiet', this.primary, `+${ref}:refs/backup/${ref}`], this.source);
    }
    this.stateSha = this.primaryRefs()[STATE_REF];
    const store = path.join(this.primary, 'lfs', 'objects');
    const payloads = fs.existsSync(store)
      ? fs.readdirSync(store, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      : [];
    const lfs = Object.fromEntries(
      payloads.map((entry) => [entry.name, fs.readFileSync(path.join(entry.parentPath, entry.name))]),
    );
    return this.publish(day, refs, payloads.length ? { lfs } : {});
  }

  packLfs(dir, lfs, partBytes, files) {
    if (!lfs) {
      return {
        object_count: 0,
        payload_bytes: 0,
        archive_file: null,
        archive_bytes: 0,
        archive_sha256: null,
        chunk_bytes: partBytes,
        chunks: [],
      };
    }
    const store = path.join(dir, 'lfs');
    const names = Object.entries(lfs)
      .map(([oid, data]) => {
        const relative = [oid.slice(0, 2), oid.slice(2, 4), oid].join('/');
        fs.mkdirSync(path.dirname(path.join(store, relative)), {
          recursive: true,
        });
        fs.writeFileSync(path.join(store, relative), data);
        return relative;
      })
      .sort();
    const tarFile = path.join(dir, 'lfs.tar');
    const tar = spawnSync('tar', ['-cf', tarFile, '-C', store, ...names], {
      encoding: 'utf8',
    });
    assert.equal(tar.status, 0, tar.stderr);
    const archive = fs.readFileSync(tarFile);
    const chunks = [];
    for (let start = 0; start < archive.length; start += partBytes) {
      const part = archive.subarray(start, start + partBytes);
      const name = FILE.part(chunks.length);
      files[name] = part;
      chunks.push({ name, bytes: part.length, sha256: sha256(part) });
    }
    return {
      object_count: names.length,
      payload_bytes: Object.values(lfs).reduce((total, data) => total + data.length, 0),
      archive_file: 'Brightdesk-Archives-LFS.tar',
      archive_bytes: archive.length,
      archive_sha256: sha256(archive),
      chunk_bytes: partBytes,
      chunks,
    };
  }

  addRelease(tag, files = {}, publishedAt = '2026-12-31T00:00:00Z') {
    const release = {
      id: this.nextId++,
      tag_name: tag,
      draft: false,
      prerelease: true,
      created_at: publishedAt,
      published_at: publishedAt,
      assets: [],
    };
    for (const [name, data] of Object.entries(files)) this.addAsset(release, name, data);
    this.releases.unshift(release);
    return release;
  }

  addAsset(release, name, data) {
    const asset = {
      id: this.nextId++,
      name,
      state: 'uploaded',
      size: Buffer.byteLength(data),
    };
    Object.defineProperty(asset, 'data', { value: Buffer.from(data) });
    release.assets.push(asset);
    return asset;
  }

  receipts() {
    return this.releases.filter((release) => release.tag_name.startsWith('brightdesk-archive-receipt-'));
  }

  async handle(request, response) {
    const received = [];
    for await (const chunk of request) received.push(chunk);
    const body = Buffer.concat(received);
    const url = new URL(request.url, 'http://localhost');
    this.requests.push(`${request.method} ${url.pathname}${url.search}`);
    const reply = (status, value) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
    };
    if (request.headers.authorization !== 'Bearer ' + this.credential) return reply(401, {});
    const forced = this.fail(request.method, url.pathname);
    if (forced) return reply(forced, {});

    const base = `/repos/${COPY}`;
    const last = decodeURIComponent(url.pathname.split('/').pop());
    const shown = (release) => ({
      ...release,
      upload_url: `${this.base}/upload/${release.id}/assets{?name,label}`,
    });
    if (request.method === 'GET') {
      if (url.pathname === base) return reply(200, { visibility: this.visibility });
      if (url.pathname === `${base}/releases`) {
        const size = Number(url.searchParams.get('per_page') || 30);
        const page = Number(url.searchParams.get('page') || 1);
        return reply(200, this.releases.slice((page - 1) * size, page * size).map(shown));
      }
      if (url.pathname.startsWith(`${base}/releases/tags/`)) {
        const release = this.releases.find((item) => item.tag_name === last);
        return release ? reply(200, shown(release)) : reply(404, {});
      }
      if (url.pathname.startsWith(`${base}/releases/assets/`)) {
        const asset = this.releases.flatMap((item) => item.assets).find((item) => item.id === Number(last));
        return asset ? reply(200, asset.data) : reply(404, {});
      }
    }
    if (request.method === 'POST' && url.pathname === `${base}/releases`) {
      const wanted = JSON.parse(body);
      if (this.releases.some((item) => item.tag_name === wanted.tag_name)) return reply(422, {});
      return reply(201, shown(this.addRelease(wanted.tag_name)));
    }
    if (request.method === 'PATCH' && url.pathname.startsWith(`${base}/releases/`)) {
      const release = this.releases.find((item) => item.id === Number(last));
      return reply(200, shown(Object.assign(release, JSON.parse(body))));
    }
    const upload = url.pathname.match(/^\/upload\/(\d+)\/assets$/);
    if (request.method === 'POST' && upload) {
      const release = this.releases.find((item) => item.id === Number(upload[1]));
      return reply(201, this.addAsset(release, url.searchParams.get('name'), body));
    }
    return reply(404, {});
  }

  async start() {
    this.server = http.createServer((request, response) => {
      this.handle(request, response).catch((error) => {
        response.writeHead(500);
        response.end(String(error));
      });
    });
    await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.base = `http://127.0.0.1:${this.server.address().port}`;
  }

  /**
   * Run the real, unmodified backup script. Only its two addresses are changed:
   * web requests go to the local server and Git goes to the local primary.
   */
  backup(runId) {
    const bin = path.join(this.dir, 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.mkdirSync(path.join(this.dir, 'runner'), { recursive: true });
    const curl = spawnSync('bash', ['-c', 'command -v curl'], { encoding: 'utf8' }).stdout.trim();
    fs.writeFileSync(
      path.join(bin, 'curl'),
      `#!/usr/bin/env bash\nexec ${curl} "\${@/#https:\\/\\/api.github.com/${this.base}}"\n`,
      { mode: 0o755 },
    );
    return runScript(this, 'backup-archive-repository.sh', [], {
      PATH: bin + path.delimiter + process.env.PATH,
      GITHUB_RUN_ID: runId,
      ARCHIVE_SSH_KEY_PATH: 'unused',
      GIT_SSH_COMMAND: 'false',
      ARCHIVE_READ_TOKEN: this.credential,
      RECOVERY_WRITE_TOKEN: this.credential,
      GIT_CONFIG_COUNT: '2',
      GIT_CONFIG_KEY_0: `url.file://${this.primary}.insteadOf`,
      GIT_CONFIG_VALUE_0: 'https://github.com/conz20/Brightdesk-Archives.git',
      GIT_CONFIG_KEY_1: `url.${this.primary}.insteadOf`,
      GIT_CONFIG_VALUE_1: 'git@github.com:conz20/Brightdesk-Archives.git',
    });
  }

  /** Run the real controller. Each run gets its own run ID, as on GitHub. */
  run(overrides = {}) {
    this.runNumber += 1;
    return runScript(this, 'reconcile-archive-copy.sh', [], {
      GITHUB_RUN_ID: String(900 + this.runNumber),
      RECOVERY_API_BASE: this.base,
      RECOVERY_COPY_TOKEN: this.credential,
      ARCHIVE_SSH_URL: this.primary,
      ...realEngine,
      ...overrides,
    });
  }

  async close() {
    if (this.server) {
      this.server.closeAllConnections();
      await new Promise((resolve) => this.server.close(resolve));
    }
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

// The recovery workflow builds the Archives Rust engine and sets this, so the same
// tests then also prove that the real engine agrees with every decision.
const realEngine = process.env.BRIGHTDESK_TEST_RECOVERY_ENGINE
  ? { REQUIRE_RECOVERY_ENGINE: 'true', RECOVERY_ENGINE_BIN: process.env.BRIGHTDESK_TEST_RECOVERY_ENGINE }
  : {};

/** Run one archive script as a GitHub job would. */
function runScript(world, name, args, overrides) {
  const env = {
    ...cleanEnv,
    NO_PROXY: '127.0.0.1',
    no_proxy: '127.0.0.1',
    RUNNER_TEMP: path.join(world.dir, 'runner'),
    GITHUB_STEP_SUMMARY: path.join(world.dir, 'summary.md'),
    GITHUB_RUN_ID: '1',
    GITHUB_RUN_ATTEMPT: '1',
    ...overrides,
  };
  return new Promise((resolve, reject) => {
    const script = path.join(root, 'scripts', 'brightdesk-archive', name);
    const child = spawn('bash', [script, ...args], { cwd: root, timeout: 180000, env });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output, runId: env.GITHUB_RUN_ID }));
  });
}

/** A Git LFS pointer file and its payload. */
function lfsFile(text) {
  const data = Buffer.from(text);
  const oid = sha256(data);
  return {
    oid,
    data,
    pointer: `version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${data.length}\n`,
  };
}

/** Start a world, run the test body, and always clean up. */
function inWorld(body) {
  return async () => {
    const world = new World();
    try {
      await world.start();
      await body(world);
    } finally {
      await world.close();
    }
  };
}

module.exports = { inWorld, lfsFile, git, runScript, sha256, stamp, STATE_REF, FILE };
