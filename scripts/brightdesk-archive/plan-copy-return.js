'use strict';

// Decides what reconcile-archive-copy.sh may bring back from the private
// emergency copy. It only reads lists of refs and writes a plan: no network, no
// Git commands. Primary Archives always wins; nothing here replaces a ref.

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { WORKING_REPOSITORIES } = require('./append-version-history');

const STATE_REF = 'refs/heads/brightdesk-archive-state';
const FROM_COPY = 'refs/brightdesk-recovery/from-copy/';
const SHA = /^[0-9a-f]{40}$/;
const STAMP = /^(\d{8}T\d{6}Z)-run\d+-attempt\d+$/;

/** Read `<sha> <ref>` lines, as printed by ls-remote, for-each-ref and list-heads. */
function parseRefs(text) {
  const refs = new Map();
  for (const line of text.split('\n')) {
    const match = line.match(/^([0-9a-f]{40})[ \t](refs\/.+)$/);
    if (match) refs.set(match[2], match[1]);
  }
  return refs;
}

function isSafeRef(ref) {
  return (
    typeof ref === 'string' &&
    ref.length < 1000 &&
    !/[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{|\.$/.test(ref) &&
    ref.split('/').every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'))
  );
}

/** Split `refs/archive/<repository>/...` into the parts the rules below need. */
function archiveParts(ref) {
  const match = ref.match(/^refs\/archive\/([^/]+)\/(.+)$/);
  if (!match || !WORKING_REPOSITORIES.includes(match[1])) return null;
  const [, repository, rest] = match;
  if (/^(heads|tags)\/./.test(rest)) return { repository, name: rest, time: null };
  const snapshot = rest.match(/^snapshots\/([^/]+)\/((?:heads|tags)\/.+)$/);
  const stamp = snapshot && snapshot[1].match(STAMP);
  return stamp ? { repository, name: snapshot[2], time: stamp[1] } : null;
}

/** Only saved Brightdesk material may return. The status branch never does. */
function isInScope(ref) {
  if (!isSafeRef(ref) || ref === STATE_REF) return false;
  if (ref.startsWith('refs/archive/')) return archiveParts(ref) !== null;
  return /^refs\/(heads|tags|brightdesk-records|brightdesk-recovery)\/./.test(ref);
}

const isRestorableInPlace = (ref) => !ref.startsWith('refs/heads/') || ref === 'refs/heads/main';

/**
 * Where a version is kept when its own name is taken. The name depends only on
 * the ref and commit, so repeating a recovery can never save it twice. Archive
 * versions stay in the snapshot namespace so Version History tools find them.
 */
function preservedName(ref, sha, fallbackTime) {
  const parts = archiveParts(ref);
  if (!parts) return FROM_COPY + ref.slice('refs/'.length) + '/' + sha;
  const digest = createHash('sha256')
    .update(ref + '\0' + sha)
    .digest('hex')
    .slice(0, 14);
  const stamp = `${parts.time || fallbackTime}-run${BigInt('0x' + digest)}-attempt1`;
  return `refs/archive/${parts.repository}/snapshots/${stamp}/${parts.name}`;
}

/** Commits that primary holds as dated snapshots, by repository and branch name. */
class Held {
  constructor(refs) {
    this.commits = new Set();
    for (const [ref, sha] of refs) this.add(ref, sha);
  }

  add(ref, sha) {
    const parts = archiveParts(ref);
    if (parts && parts.time) this.commits.add([parts.repository, parts.name, sha].join(' '));
  }

  has(ref, sha) {
    const parts = archiveParts(ref);
    return Boolean(parts && !parts.time && this.commits.has([parts.repository, parts.name, sha].join(' ')));
  }
}

function parents(ref) {
  const found = [];
  for (let end = ref.lastIndexOf('/'); end > 'refs/'.length; end = ref.lastIndexOf('/', end - 1)) {
    found.push(ref.slice(0, end));
  }
  return found;
}

/**
 * Compare one recovery point with primary.
 *   required    when given, only these `{ ref, commit_sha }` items are considered
 *   superseded  refs whose copy is an ancestor of what primary already has
 * Returns the refs to create, and `ancestry`: refs whose history the caller must
 * compare before planning again.
 */
function plan({ primary, copy, required = null, superseded = new Set(), time }) {
  if (!/^\d{8}T\d{6}Z$/.test(time)) throw new Error('A valid recovery time is required.');
  const held = new Held(primary);
  const taken = new Set(primary.keys());
  const folders = new Set([...primary.keys()].flatMap(parents));
  const result = {
    items: [],
    ancestry: [],
    already_preserved: 0,
    superseded: 0,
  };

  const asked = new Set((required || []).map((item) => item.ref + ' ' + (item.commit_sha || 'any')));
  const wanted = (ref, sha) => !required || asked.has(ref + ' ' + sha) || asked.has(ref + ' any');
  const create = (ref, sha, savedAs, kind) => {
    result.items.push({ ref, commit_sha: sha, saved_as: savedAs, kind });
    taken.add(savedAs);
    for (const folder of parents(savedAs)) folders.add(folder);
    held.add(savedAs, sha);
  };
  const preserve = (ref, sha, kind) => {
    const name = preservedName(ref, sha, time);
    const current = primary.get(name);
    if (current === sha) result.already_preserved += 1;
    else if (current) throw new Error('A recovery ref already holds different content.');
    else create(ref, sha, name, kind);
  };

  // Snapshots first: once they are planned, a branch whose value they hold needs
  // no second copy.
  const isSnapshot = (ref) => Boolean(archiveParts(ref)?.time);
  const candidates = [...copy]
    .filter(([ref, sha]) => isInScope(ref) && wanted(ref, sha))
    .sort(([a], [b]) => isSnapshot(b) - isSnapshot(a) || (a < b ? -1 : 1));

  for (const [ref, sha] of candidates) {
    const current = primary.get(ref);
    if (current === sha) continue;
    if (!current) {
      // Git cannot hold both "work" and "work/new".
      const blocked = folders.has(ref) || parents(ref).some((folder) => taken.has(folder));
      if (!blocked && isRestorableInPlace(ref)) create(ref, sha, ref, 'restored');
      else if (held.has(ref, sha)) result.superseded += 1;
      else preserve(ref, sha, 'restored');
    } else if (superseded.has(ref) || held.has(ref, sha)) {
      result.superseded += 1; // Primary simply moved on after this backup.
    } else {
      if (/^refs\/(heads|brightdesk-records)\//.test(ref)) result.ancestry.push(ref);
      preserve(ref, sha, 'conflict');
    }
  }
  return result;
}

/** Versions primary's own records say it should hold, plus the owner's requests. */
function requiredItems(register, manifest) {
  const items = new Map();
  let invalid = 0;
  const add = (ref, sha) => {
    const commit = sha ? String(sha).toLowerCase() : null;
    if (!isInScope(ref) || (commit && !SHA.test(commit))) invalid += 1;
    else items.set(ref + ' ' + commit, { ref, commit_sha: commit });
  };
  for (const repository of register.repositories || []) {
    for (const event of repository.history || []) {
      if (event.archive_ref && event.commit_sha) add(event.archive_ref, event.commit_sha);
    }
  }
  for (const request of manifest.archive_self_recovery.pending_requests || []) {
    add(request?.ref, request?.commit_sha);
  }
  return { items: [...items.values()], invalid };
}

/**
 * Add saved versions that no record mentions but an older recovery point lists and
 * primary lacks. `lists` runs newest first. Branches and tags of Archives itself
 * are left out: people delete those on purpose. A dated version never changes, so
 * if copies disagree about one and no record settles it, it is disputed.
 */
function addOlderItems(required, primary, lists) {
  const settled = new Set(required.map((item) => item.ref));
  const found = new Map();
  const disputed = new Set();
  for (const list of lists) {
    for (const [ref, sha] of list) {
      if (primary.has(ref) || settled.has(ref) || !isInScope(ref) || /^refs\/(heads|tags)\//.test(ref)) continue;
      const known = found.get(ref);
      const isDated = Boolean(archiveParts(ref)?.time) || ref.startsWith('refs/brightdesk-recovery/');
      if (!known) found.set(ref, sha);
      else if (known !== sha && isDated) disputed.add(ref);
    }
  }
  for (const ref of disputed) found.delete(ref);
  const items = [...found].map(([ref, sha]) => ({ ref, commit_sha: sha }));
  return { items: [...required, ...items], disputed: disputed.size };
}

/** The required items that primary still does not hold, under any safe name. */
function unsatisfied(items, primary) {
  const held = new Held(primary);
  const names = [...primary.keys()];
  return items.filter(({ ref, commit_sha: sha }) => {
    if (!sha) {
      const kept = FROM_COPY + ref.slice('refs/'.length) + '/';
      return !primary.has(ref) && !names.some((name) => name.startsWith(kept));
    }
    if (primary.get(ref) === sha || held.has(ref, sha)) return false;
    const parts = archiveParts(ref);
    if (parts && !parts.time) return true; // Its only other home is a snapshot, checked above.
    return primary.get(preservedName(ref, sha, '')) !== sha;
  });
}

function main([command, ...args]) {
  const text = (file) => fs.readFileSync(file, 'utf8');
  const json = (file) => JSON.parse(text(file));
  const print = (value) => process.stdout.write(JSON.stringify(value) + '\n');
  if (command === 'required') {
    print(requiredItems(json(args[0]), json(args[1])));
  } else if (command === 'unsatisfied') {
    print(unsatisfied(json(args[0]), parseRefs(text(args[1]))));
  } else if (command === 'older') {
    const [primary, required, ...lists] = args;
    print(
      addOlderItems(
        json(required),
        parseRefs(text(primary)),
        lists.map((file) => parseRefs(text(file))),
      ),
    );
  } else if (command === 'plan') {
    const [primary, copy, time, required, superseded] = args;
    print(
      plan({
        primary: parseRefs(text(primary)),
        copy: parseRefs(text(copy)),
        time,
        required: required === '-' ? null : json(required),
        superseded: new Set(text(superseded).split('\n').filter(Boolean)),
      }),
    );
  } else {
    throw new Error('Unknown planning command.');
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    // The message may be shown publicly, so it never quotes a ref or a file.
    const known = error instanceof SyntaxError ? 'an input file is not valid JSON.' : error.message;
    console.error('Recovery planning failed: ' + known);
    process.exitCode = 1;
  }
}

module.exports = {
  parseRefs,
  isInScope,
  preservedName,
  plan,
  requiredItems,
  addOlderItems,
  unsatisfied,
};
