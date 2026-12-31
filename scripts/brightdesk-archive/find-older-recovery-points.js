#!/usr/bin/env node
"use strict";

/*
 * Finds save points that primary Brightdesk-Archives no longer has but an
 * earlier recovery point in the private emergency copy still holds.
 *
 * Read-only: it never writes to either repository. A Git bundle starts with a
 * plain list of everything inside it, so only that list is downloaded, not the
 * whole copy. The list only chooses which copy to try. The chosen copy is then
 * downloaded in full and verified by reconcile-archive-copy.sh.
 *
 * Output is counts only, because workflow logs in this repository are public.
 */

const fs = require("node:fs");
const path = require("node:path");

const COPY_REPOSITORY = "conz20/Brightdesk-Archives-Copy";
const STATE_REF = "refs/heads/brightdesk-archive-state";
const RELEASE_TAG =
  /^brightdesk-archive-recovery-[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$/;
const BUNDLE = "Brightdesk-Archives.bundle";
const MAX_LIST_BYTES = 256 * 1024 * 1024;
const TIMEOUT_MS = 180000;
const ATTEMPTS = 3;

class Stop extends Error {}

function readOptions(argv) {
  const options = { exclude: new Set(), inventoryOnly: false };
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (name === "--inventory-only") options.inventoryOnly = true;
    else if (name === "--exclude") options.exclude.add(argv[++index]);
    else if (name === "--primary-refs") options.primaryRefs = argv[++index];
    else if (name === "--cache") options.cache = argv[++index];
    else if (name === "--out") options.out = argv[++index];
    else throw new Stop(`Unknown option ${name}.`);
  }
  if (
    !options.cache ||
    !options.out ||
    (!options.primaryRefs && !options.inventoryOnly)
  ) {
    throw new Stop(
      "The older-copy search was started without all of its files.",
    );
  }
  return options;
}

async function request(url, accept) {
  let problem;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${process.env.RECOVERY_COPY_TOKEN}`,
          Accept: accept,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      problem = "The emergency copy could not be reached.";
    }
    if (response?.ok) return response;
    if (response) {
      await response.body?.cancel();
      problem = `The emergency copy refused a request (HTTP ${response.status}).`;
      if (response.status < 500 && response.status !== 429) break;
    }
    if (attempt < ATTEMPTS)
      await new Promise((resolve) => {
        setTimeout(resolve, attempt * 500);
      });
  }
  throw new Stop(problem);
}

const api = () =>
  `${process.env.RECOVERY_API_BASE || "https://api.github.com"}/repos/${COPY_REPOSITORY}`;

async function listReleases() {
  const json = "application/vnd.github+json";
  const { visibility } = await (await request(api(), json)).json();
  if (visibility !== "private")
    throw new Stop("The emergency copy is not confirmed private.");
  const found = new Map();
  for (let page = 1; ; page += 1) {
    const items = await (
      await request(`${api()}/releases?per_page=100&page=${page}`, json)
    ).json();
    if (!Array.isArray(items))
      throw new Stop("The emergency copy returned an unexpected release list.");
    if (items.length === 0) break;
    for (const item of items) {
      if (
        item.draft === false &&
        item.prerelease === true &&
        RELEASE_TAG.test(item.tag_name)
      )
        found.set(item.id, item);
    }
  }
  const when = (item) => item.published_at || item.created_at;
  return [...found.values()].sort((a, b) => (when(a) < when(b) ? 1 : -1));
}

/** The references listed at the start of a Git bundle (format 2 or 3). */
function parseBundleList(text) {
  const [signature, ...lines] = text.split("\n");
  if (!/^# v[23] git bundle$/.test(signature))
    throw new Stop("Not a Git bundle.");
  const refs = {};
  for (const line of lines) {
    if (line.startsWith("@")) continue;
    // A leading "-" means the bundle needs history that is stored elsewhere.
    if (line.startsWith("-"))
      throw new Stop("The Git bundle is not complete on its own.");
    const match = /^([0-9a-f]{40}) (\S+)$/.exec(line);
    if (!match) throw new Stop("The list inside the Git bundle is damaged.");
    refs[match[2]] = match[1];
  }
  return refs;
}

async function readBundleList(release) {
  const asset = (release.assets || []).find((item) => item.name === BUNDLE);
  if (!asset) throw new Stop("The recovery point has no Git bundle.");
  const response = await request(
    `${api()}/releases/assets/${asset.id}`,
    "application/octet-stream",
  );
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  let lastByte = -1;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done)
        throw new Stop("The Git bundle ended before its list was complete.");
      const chunk = Buffer.from(value);
      // The list ends at the first empty line, which may be split over chunks.
      const end =
        lastByte === 10 && chunk[0] === 10 ? 0 : chunk.indexOf("\n\n");
      if (end !== -1) {
        chunks.push(chunk.subarray(0, end));
        break;
      }
      chunks.push(chunk);
      size += chunk.length;
      lastByte = chunk[chunk.length - 1];
      if (size > MAX_LIST_BYTES)
        throw new Stop("The list inside the Git bundle is too large.");
    }
  } catch (error) {
    if (error instanceof Stop) throw error;
    throw new Stop("The transfer was interrupted.");
  } finally {
    await reader.cancel().catch(() => {});
  }
  return parseBundleList(
    Buffer.concat(chunks).toString("utf8").replace(/\n$/, ""),
  );
}

async function savedList(release, cache) {
  const file = path.join(cache, `${Number(release.id)}.json`);
  if (!fs.existsSync(file)) {
    let entry;
    try {
      entry = { refs: await readBundleList(release) };
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      entry = { unreadable: true };
    }
    fs.writeFileSync(file, JSON.stringify(entry));
  }
  return JSON.parse(fs.readFileSync(file, "utf8")).refs;
}

function workingRepositories() {
  const sync = fs.readFileSync(path.join(__dirname, "sync.sh"), "utf8");
  const names = (/^repos=\(([\s\S]*?)^\)/m.exec(sync)?.[1] || "")
    .split(/\s+/)
    .filter(Boolean);
  if (names.length !== 28 || names.includes("Brightdesk-Archives")) {
    throw new Stop(
      "The list of 28 backed-up repositories could not be confirmed.",
    );
  }
  return new Set(names);
}

/**
 * "fixed": a dated save point or preserved version, which never changes.
 * "latest": the newest saved copy of a branch, tag or record. Primary never
 * removes these on purpose, so a missing one is a loss.
 * "own": a branch or tag of Archives itself, which people do delete on purpose.
 */
function kindOf(ref, repositories) {
  if (/^refs\/(heads|tags)\//.test(ref))
    return ref === STATE_REF ? null : "own";
  if (ref.startsWith("refs/brightdesk-recovery/from-copy/")) return "fixed";
  const record = /^refs\/brightdesk-records\/([^/]+)\/latest$/.exec(ref);
  if (record) return repositories.has(record[1]) ? "latest" : null;
  const saved = /^refs\/archive\/([^/]+)\/(heads|tags|snapshots)\/./.exec(ref);
  if (!saved || !repositories.has(saved[1])) return null;
  return saved[2] === "snapshots" ? "fixed" : "latest";
}

/** Git cannot hold both "work" and "work/new"; true if `ref` meets such a name. */
function blockedBy(ref, primary, parents) {
  if (parents.has(ref)) return true;
  for (
    let end = ref.lastIndexOf("/");
    end > 0;
    end = ref.lastIndexOf("/", end - 1)
  ) {
    if (primary.has(ref.slice(0, end))) return true;
  }
  return false;
}

function readPrimary(file) {
  const primary = new Map();
  for (const line of fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)) {
    const [sha, ref] = line.split("\t");
    primary.set(ref, sha);
  }
  if (primary.size === 0)
    throw new Stop("Primary Archives returned an empty list.");
  return primary;
}

function choose(points, primary, repositories, exclude) {
  const parents = new Set();
  for (const ref of primary.keys()) {
    for (
      let end = ref.lastIndexOf("/");
      end > 0;
      end = ref.lastIndexOf("/", end - 1)
    )
      parents.add(ref.slice(0, end));
  }
  const missing = new Map();
  const fixed = new Map();
  const conflicts = new Set();
  const own = new Set();
  // Newest first, so the first copy that holds an item is the newest one.
  for (const { release, refs } of points) {
    for (const [ref, sha] of Object.entries(refs)) {
      const kind = kindOf(ref, repositories);
      if (kind === "own" && !primary.has(ref)) own.add(ref);
      if (kind === "fixed") {
        const known = primary.get(ref) ?? fixed.get(ref);
        if (known !== undefined && known !== sha) conflicts.add(ref);
        fixed.set(ref, known ?? sha);
      }
      if (
        (kind === "fixed" || kind === "latest") &&
        !primary.has(ref) &&
        !blockedBy(ref, primary, parents)
      ) {
        const usable = !exclude.has(release.tag_name);
        const entry = missing.get(ref);
        if (!entry) missing.set(ref, { sha, release: usable ? release : null });
        else if (!entry.release && usable) missing.set(ref, { sha, release });
      }
    }
  }
  for (const ref of conflicts) missing.delete(ref);
  const available = [...missing].filter(([, entry]) => entry.release);
  const order = points.map(({ release }) => release.id);
  const first = order.find((id) =>
    available.some(([, entry]) => entry.release.id === id),
  );
  const release = points.find((point) => point.release.id === first)?.release;
  return {
    missing: missing.size,
    unavailable: missing.size - available.length,
    conflicts: conflicts.size,
    own_removed: own.size,
    selected: release
      ? {
          tag: release.tag_name,
          refs: available
            .filter(([, entry]) => entry.release.id === release.id)
            .map(([ref, { sha }]) => `${sha}\t${ref}`),
        }
      : null,
  };
}

async function main() {
  const options = readOptions(process.argv.slice(2));
  if (!process.env.RECOVERY_COPY_TOKEN)
    throw new Stop("Access to the emergency copy is not configured.");
  fs.mkdirSync(options.cache, { recursive: true });
  const releases = await listReleases();
  if (releases.length === 0)
    throw new Stop("No published emergency recovery point was found.");
  const points = [];
  for (const release of releases) {
    const refs = await savedList(release, options.cache);
    if (refs) points.push({ release, refs });
  }
  const plan = { recovery_points: releases.length, readable: points.length };
  if (!options.inventoryOnly) {
    Object.assign(
      plan,
      choose(
        points,
        readPrimary(options.primaryRefs),
        workingRepositories(),
        options.exclude,
      ),
    );
  }
  fs.writeFileSync(options.out, JSON.stringify(plan));
}

main().catch((error) => {
  const message =
    error instanceof Stop
      ? error.message
      : "The older-copy search failed unexpectedly.";
  console.error(`::error::${message}`);
  process.exitCode = 1;
});
