'use strict';

// Behaviour tests for bringing saved material back from the private emergency
// copy to primary Archives. Everything here runs the real controller against
// real Git repositories, real bundles, real Git LFS and a local web server.

// The controller runs only on GitHub's Linux machines and uses their GNU tools.
const test = process.platform === 'linux' ? require('node:test') : require('node:test').skip;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { inWorld, lfsFile, git, sha256, stamp, STATE_REF, FILE } = require('./helpers/archive-copy-fixture');

const PAGES = 'refs/archive/Brightdesk-Pages/';
const NOTES = 'refs/archive/Brightdesk-Notes/';
const NOTES_MAIN = NOTES + 'heads/main';
const saved = (prefix, day, name = 'heads/main') => `${prefix}snapshots/${stamp(day)}/${name}`;
const OLD = saved(PAGES, '22');
const NEW = saved(PAGES, '30');

/** One saved version held by both sides, so a run has a healthy starting point. */
function healthy(world) {
  const sha = world.commit({ 'a.txt': 'one\n' });
  const refs = { [`${PAGES}heads/main`]: sha, [NEW]: sha };
  world.setState();
  world.setPrimary(refs);
  return { sha, refs };
}

/** The same, with one extra version that only the newest recovery point holds. */
function oneMissing(world, options) {
  const { sha, refs } = healthy(world);
  const point = world.publish('30', { ...refs, [NOTES_MAIN]: sha }, options);
  return { sha, refs, point };
}

function assertUnchanged(world, before) {
  assert.deepEqual(world.dataRefs(), before, 'primary Archives must be left exactly as it was');
}

const succeeded = (result) => assert.equal(result.status, 0, result.output);
const failed = (result) => assert.notEqual(result.status, 0, result.output);
const sources = (world) =>
  world.recovery().last_reconciliation.source_recovery_points.map((point) => point.release_tag);
const failure = (world) => world.recovery().last_retrieval_failure;
const spoil = (files) => {
  files[FILE.bundle][400] ^= 0xff;
};

// ---------------------------------------------------------------- history ---

test(
  'returns a version listed in Version History that only an older recovery point still holds',
  inWorld(async (world) => {
    const lost = world.commit({ 'a.txt': 'old\n' });
    const current = world.commit({ 'a.txt': 'new\n' }, lost);
    const now = { [`${PAGES}heads/main`]: current, [NEW]: current };
    world.setState({
      history: {
        'Brightdesk-Pages': [
          [OLD, lost],
          [NEW, current],
        ],
      },
    });
    world.setPrimary(now);
    const older = world.publish('24', { [OLD]: lost });
    const newest = world.publish('30', now);

    succeeded(await world.run());

    assert.deepEqual(world.dataRefs(), { ...now, [OLD]: lost });
    const result = world.recovery().last_reconciliation;
    assert.equal(result.status, 'completed');
    assert.deepEqual(sources(world), [older.tag_name]);
    assert.deepEqual(result.source_recovery_points[0].items, [{ ref: OLD, commit_sha: lost, saved_as: OLD }]);
    assert.ok(
      world.releases.includes(older) && world.releases.includes(newest),
      'every recovery point must still exist',
    );
  }),
);

test(
  'checks the newest recovery point first and downloads no older one when nothing else is needed',
  inWorld(async (world) => {
    const { sha, refs } = healthy(world);
    const older = world.publish('24', refs);
    world.publish('30', { ...refs, [NOTES_MAIN]: sha });

    succeeded(await world.run());

    assert.equal(world.dataRefs()[NOTES_MAIN], sha);
    // Only the contents list at the start of an older bundle is read.
    const ids = older.assets.filter((asset) => asset.name !== FILE.bundle).map((asset) => `/assets/${asset.id}`);
    assert.ok(!world.requests.some((line) => ids.some((id) => line.endsWith(id))), 'the older copy was not needed');
  }),
);

test(
  'a damaged newest recovery point is refused, a sound older one is used, and the run still reports the damage',
  inWorld(async (world) => {
    const { sha, refs } = healthy(world);
    const good = world.publish('29', { ...refs, [NOTES_MAIN]: sha });
    const bad = world.publish('30', { ...refs, [NOTES_MAIN]: sha }, { damage: { files: spoil } });

    const result = await world.run();

    failed(result);
    assert.match(result.output, /newest recovery point/i);
    assert.equal(world.dataRefs()[NOTES_MAIN], sha, 'the sound older copy still recovers the material');
    assert.deepEqual(world.recovery().last_reconciliation.rejected_recovery_points, [
      { release_tag: bad.tag_name, reason: 'bundle_checksum' },
    ]);
    assert.deepEqual(sources(world), [good.tag_name]);
  }),
);

test(
  'a damaged older recovery point is skipped and the next one down supplies the version',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const lost = world.commit({ 'a.txt': 'lost\n' });
    world.setState({ history: { 'Brightdesk-Pages': [[OLD, lost]] } });
    const oldest = world.publish('23', { [OLD]: lost });
    world.publish('25', { [OLD]: lost }, { damage: { files: spoil } });
    world.publish('30', refs);

    const result = await world.run();

    assert.equal(world.dataRefs()[OLD], lost, result.output);
    assert.deepEqual(sources(world), [oldest.tag_name]);
  }),
);

test(
  'the same version in several recovery points is returned once',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const lost = world.commit({ 'a.txt': 'lost\n' });
    world.setState({ history: { 'Brightdesk-Pages': [[OLD, lost]] } });
    world.publish('23', { [OLD]: lost });
    world.publish('24', { [OLD]: lost });
    world.publish('30', refs);

    succeeded(await world.run());

    assert.deepEqual(world.dataRefs(), { ...refs, [OLD]: lost });
    assert.equal(sources(world).length, 1);
  }),
);

test(
  'a version no recovery point holds is reported as incomplete, never as success',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const gone = world.commit({ 'a.txt': 'gone\n' });
    world.setState({ history: { 'Brightdesk-Pages': [[OLD, gone]] } });
    world.publish('24', refs);
    world.publish('30', refs);

    const result = await world.run();

    failed(result);
    assert.doesNotMatch(result.output, /finished: (completed|already_in_sync)/);
    assert.equal(world.recovery().last_reconciliation.status, 'incomplete');
    assert.equal(world.recovery().last_reconciliation.unresolved_item_count, 1);
    assert.equal(world.recovery().last_retrieval_request.status, 'incomplete');
    assert.ok(!result.output.includes(stamp('22')), 'public logs must not name private versions');
  }),
);

test(
  'an item the owner asks for in primary Archives is found in an older recovery point and the request is cleared',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const wanted = world.commit({ 'a.txt': 'wanted\n' });
    const ref = 'refs/brightdesk-recovery/rehearsal/item-1';
    world.setState({
      recovery: { pending_requests: [{ ref, commit_sha: wanted }] },
    });
    world.publish('24', { [ref]: wanted });
    world.publish('30', refs);

    succeeded(await world.run());

    assert.equal(world.dataRefs()[ref], wanted);
    assert.deepEqual(world.recovery().pending_requests, []);
  }),
);

test(
  'a requested branch version that nothing holds stays on the request list and is reported',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const request = { ref: NOTES_MAIN, commit_sha: world.commit({ 'a.txt': 'nowhere\n' }) };
    world.setState({ recovery: { pending_requests: [request] } });
    world.publish('30', refs);

    failed(await world.run());

    assert.equal(world.recovery().last_reconciliation.status, 'incomplete');
    assert.deepEqual(world.recovery().pending_requests, [request]);
  }),
);

test(
  'finds recovery points beyond the first page of releases',
  inWorld(async (world) => {
    const { sha } = oneMissing(world);
    for (let run = 0; run < 130; run += 1) world.addRelease('brightdesk-archive-receipt-' + stamp('31', run));

    succeeded(await world.run());

    assert.equal(world.dataRefs()[NOTES_MAIN], sha);
  }),
);

test(
  'notices a lost version that Version History never listed, when only an older recovery point holds it',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const branch = saved(PAGES, '22', 'heads/feat/side-branch');
    const lost = world.commit({ 'a.txt': 'side branch\n' });
    const records = 'refs/brightdesk-records/Brightdesk-Notes/latest';
    const older = world.publish('24', { ...refs, [branch]: lost, [records]: lost, 'refs/heads/feat/old': lost });
    world.publish('30', refs);

    succeeded(await world.run());

    assert.deepEqual(
      world.dataRefs(),
      { ...refs, [branch]: lost, [records]: lost },
      'saved versions return; an old working branch of Archives itself does not',
    );
    assert.deepEqual(sources(world), [older.tag_name]);
  }),
);

test(
  'when copies disagree about a lost version and no record settles it, nothing is chosen and a person is told',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    world.publish('23', { [OLD]: world.commit({ 'a.txt': 'one answer\n' }) });
    world.publish('24', { [OLD]: world.commit({ 'a.txt': 'another answer\n' }) });
    world.publish('30', refs);

    failed(await world.run());

    assertUnchanged(world, refs);
    assert.equal(world.recovery().last_reconciliation.status, 'incomplete');
    assert.equal(world.recovery().last_reconciliation.disputed_item_count, 1);
  }),
);

test(
  'when copies disagree, Version History decides which one is right',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const right = world.commit({ 'a.txt': 'right\n' });
    world.setState({ history: { 'Brightdesk-Pages': [[OLD, right]] } });
    world.publish('23', { [OLD]: right });
    world.publish('24', { [OLD]: world.commit({ 'a.txt': 'wrong\n' }) });
    world.publish('30', refs);

    succeeded(await world.run());

    assert.deepEqual(world.dataRefs(), { ...refs, [OLD]: right });
  }),
);

// ------------------------------------------------- primary stays in charge ---

test(
  'a branch that moved on since the last backup is not a conflict and adds nothing, day after day',
  inWorld(async (world) => {
    const first = world.commit({ 'a.txt': '1\n' });
    const second = world.commit({ 'a.txt': '2\n' }, first);
    const records = 'refs/brightdesk-records/Brightdesk-Pages/latest';
    world.setState();
    world.setPrimary({
      [`${PAGES}heads/main`]: second,
      [OLD]: first,
      [NEW]: second,
      'refs/heads/main': second,
      [records]: second,
    });
    world.publish('29', {
      [`${PAGES}heads/main`]: first,
      [OLD]: first,
      'refs/heads/main': first,
      [records]: first,
    });
    const before = world.dataRefs();

    for (let day = 0; day < 2; day += 1) {
      succeeded(await world.run());
      assertUnchanged(world, before);
      assert.equal(world.recovery().last_reconciliation.status, 'already_in_sync');
    }
  }),
);

test(
  'a genuinely different saved version is kept beside the original once, however often recovery runs',
  inWorld(async (world) => {
    const mine = world.commit({ 'a.txt': 'primary\n' });
    const theirs = world.commit({ 'a.txt': 'copy\n' });
    world.setState();
    world.setPrimary({ [OLD]: mine });
    world.publish('30', { [OLD]: theirs });

    succeeded(await world.run());

    const after = world.dataRefs();
    assert.equal(after[OLD], mine, 'the original is never replaced');
    const extra = Object.entries(after).filter(([name]) => name !== OLD);
    assert.equal(extra.length, 1);
    assert.equal(extra[0][1], theirs);
    const time = stamp('22').split('-run')[0];
    assert.match(
      extra[0][0],
      new RegExp(`^${PAGES}snapshots/${time}-run\\d+-attempt1/heads/main$`),
      'it keeps its own saved time so Version History can still place it',
    );

    world.publish('31', { [OLD]: theirs });
    succeeded(await world.run());
    assertUnchanged(world, after);
  }),
);

test(
  'a branch replaced by a folder of the same name cannot block the rest of the recovery',
  inWorld(async (world) => {
    const old = world.commit({ 'a.txt': 'old\n' });
    const now = world.commit({ 'a.txt': 'now\n' });
    world.setState();
    world.setPrimary({ [`${PAGES}heads/work/new`]: now });
    world.publish('30', { [`${PAGES}heads/work`]: old, [NOTES_MAIN]: old });

    succeeded(await world.run());

    const refs = world.dataRefs();
    assert.equal(refs[`${PAGES}heads/work/new`], now);
    assert.equal(refs[NOTES_MAIN], old, 'unrelated material is still returned');
    assert.ok(
      Object.entries(refs).some(
        ([ref, sha]) => sha === old && ref.startsWith(`${PAGES}snapshots/`) && ref.endsWith('/heads/work'),
      ),
      'the blocked version is kept as a snapshot',
    );
  }),
);

test(
  'a deleted working branch of Archives itself is kept safe without reappearing as a branch',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const work = world.commit({ 'a.txt': 'feature\n' });
    world.publish('30', { ...refs, 'refs/heads/feat/finished': work });

    succeeded(await world.run());

    assert.deepEqual(world.dataRefs(), {
      ...refs,
      [`refs/brightdesk-recovery/from-copy/heads/feat/finished/${work}`]: work,
    });
  }),
);

test(
  'refs outside the 28 working repositories are never returned',
  inWorld(async (world) => {
    const { sha, refs } = healthy(world);
    world.publish('30', {
      ...refs,
      'refs/archive/AI-Feature-Hider/heads/main': sha,
      'refs/archive/__diagnostics__/deploy-key-1-1': sha,
      'refs/pull/1/head': sha,
    });

    succeeded(await world.run());

    assertUnchanged(world, refs);
  }),
);

test(
  'an older status branch from the copy never rolls primary back',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    world.publish('30', refs);
    const newer = world.setState({ recovery: { marker: 'newer' } });

    succeeded(await world.run());

    assert.equal(world.recovery().marker, 'newer');
    git(['merge-base', '--is-ancestor', newer, STATE_REF], world.primary);
    assertUnchanged(world, refs);
  }),
);

test(
  'recovery leaves Version History and Safe designations byte-for-byte unchanged',
  inWorld(async (world) => {
    oneMissing(world);
    const register = () => git(['rev-parse', `${STATE_REF}:VERSION-REGISTER.json`], world.primary);
    const before = register();

    succeeded(await world.run());

    assert.equal(register(), before);
  }),
);

test(
  'a ref that appears in primary during recovery is left alone and the run fails safely',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const base = world.commit({ 'a.txt': 'base\n' });
    const theirs = world.commit({ 'a.txt': 'theirs\n' }, base);
    world.publish('30', { ...refs, [NOTES_MAIN]: theirs });
    // The controller's listing cannot see this ref, but its push can: exactly what
    // happens when another writer adds it in between. `base` is an ancestor, so an
    // ordinary push would silently move it forward.
    world.setPrimary({ [NOTES_MAIN]: base });
    git(['config', 'uploadpack.hideRefs', NOTES_MAIN], world.primary);

    failed(await world.run());

    assert.equal(world.dataRefs()[NOTES_MAIN], base, 'the concurrent write wins');
  }),
);

// -------------------------------------------------------------- Git LFS ---

const viaFile = (world) => ({ ARCHIVE_SSH_URL: 'file://' + world.primary });

test(
  'returns genuine Git LFS files in several parts and primary can serve them afterwards',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const files = [lfsFile('first large file\n'.repeat(400)), lfsFile('second large file\n'.repeat(400))];
    const sha = world.commit({
      'one.bin': files[0].pointer,
      'two.bin': files[1].pointer,
    });
    const point = world.publish(
      '30',
      { ...refs, [NOTES_MAIN]: sha },
      {
        lfs: Object.fromEntries(files.map((file) => [file.oid, file.data])),
        partBytes: 5000,
      },
    );
    assert.ok(point.assets.filter((asset) => asset.name.includes('LFS.part')).length > 2);

    succeeded(await world.run(viaFile(world)));

    assert.equal(world.dataRefs()[NOTES_MAIN], sha);
    for (const { oid, data } of files) {
      const stored = path.join(world.primary, 'lfs', 'objects', oid.slice(0, 2), oid.slice(2, 4), oid);
      assert.deepEqual(fs.readFileSync(stored), data);
    }
    assert.equal(world.recovery().last_reconciliation.git_lfs_transfer, 'passed');
  }),
);

test(
  'when primary cannot store the large files, no version that needs them is added',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const file = lfsFile('large\n'.repeat(100));
    const sha = world.commit({ 'one.bin': file.pointer });
    world.publish('30', { ...refs, [NOTES_MAIN]: sha }, { lfs: { [file.oid]: file.data } });
    fs.writeFileSync(path.join(world.primary, 'lfs'), 'not a folder');

    failed(await world.run(viaFile(world)));

    assertUnchanged(world, refs);
    assert.equal(world.recovery().last_retrieval_request.status, 'failed');
  }),
);

const lfsDamage = {
  'a missing part': ['asset_missing', { drop: [FILE.part(1)] }],
  'a truncated part': [
    'lfs_part_size',
    {
      damage: {
        files: (files) => {
          files[FILE.part(0)] = files[FILE.part(0)].subarray(1);
        },
      },
    },
  ],
  'an altered part': [
    'lfs_part_checksum',
    {
      damage: {
        files: (files) => {
          files[FILE.part(0)] = Buffer.from(files[FILE.part(0)]);
          files[FILE.part(0)][600] ^= 1;
        },
      },
    },
  ],
  'a repeated part': [
    'manifest_invalid',
    {
      damage: {
        manifest: ({ git_lfs: lfs }) => {
          lfs.chunks[1] = { ...lfs.chunks[0] };
        },
      },
    },
  ],
  'a wrong combined checksum': [
    'lfs_archive_checksum',
    {
      damage: {
        manifest: ({ git_lfs: lfs }) => {
          lfs.archive_sha256 = 'a'.repeat(64);
        },
      },
    },
  ],
  'a wrong object count': [
    'lfs_objects',
    {
      damage: {
        manifest: ({ git_lfs: lfs }) => {
          lfs.object_count = 5;
        },
      },
    },
  ],
};
for (const [name, [reason, options]] of Object.entries(lfsDamage)) {
  test(
    `refuses Git LFS material with ${name}`,
    inWorld(async (world) => {
      const { refs } = healthy(world);
      const file = lfsFile('large\n'.repeat(3000));
      const sha = world.commit({ 'one.bin': file.pointer });
      world.publish(
        '30',
        { ...refs, [NOTES_MAIN]: sha },
        { lfs: { [file.oid]: file.data }, partBytes: 5000, ...options },
      );

      failed(await world.run(viaFile(world)));

      assertUnchanged(world, refs);
      assert.equal(failure(world).rejected_recovery_points[0].reason, reason);
    }),
  );
}

test(
  'refuses a large file whose content does not match its name',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const file = lfsFile('large\n'.repeat(100));
    const sha = world.commit({ 'one.bin': file.pointer });
    world.publish('30', { ...refs, [NOTES_MAIN]: sha }, { lfs: { [file.oid]: Buffer.from('something else') } });

    failed(await world.run());

    assertUnchanged(world, refs);
    assert.equal(failure(world).rejected_recovery_points[0].reason, 'lfs_objects');
  }),
);

test(
  'refuses a recovery point whose versions need large files it does not contain',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    const sha = world.commit({
      'one.bin': lfsFile('large\n'.repeat(100)).pointer,
    });
    world.publish('30', { ...refs, [NOTES_MAIN]: sha });

    failed(await world.run());

    assertUnchanged(world, refs);
    assert.equal(failure(world).rejected_recovery_points[0].reason, 'lfs_missing');
  }),
);

// ---------------------------------------------------- damaged packages ---

const fake = Buffer.from('not a bundle');
const manifestWith = (change) => ({ damage: { manifest: change } });
const damaged = {
  'no manifest': ['asset_missing', { drop: [FILE.manifest] }],
  'no bundle': ['asset_missing', { drop: [FILE.bundle] }],
  'a manifest that is not JSON': [
    'manifest_invalid',
    {
      damage: {
        files: (files) => {
          files[FILE.manifest] = '{';
        },
      },
    },
  ],
  'the wrong source repository': [
    'manifest_invalid',
    manifestWith((m) => {
      m.source_repository = 'conz20/Other';
    }),
  ],
  'the wrong destination repository': [
    'manifest_invalid',
    manifestWith((m) => {
      m.private_recovery_repository = 'conz20/Other';
    }),
  ],
  'a check that did not pass': [
    'manifest_invalid',
    manifestWith((m) => {
      m.verification.bundle_verify = 'failed';
    }),
  ],
  'a wrong bundle size': [
    'bundle_size',
    manifestWith((m) => {
      m.bundle_bytes += 1;
    }),
  ],
  'a wrong bundle checksum': [
    'bundle_checksum',
    manifestWith((m) => {
      m.bundle_sha256 = 'b'.repeat(64);
    }),
  ],
  'a checksum file that disagrees': [
    'checksum_file',
    {
      damage: {
        files: (files) => {
          files[FILE.checksum] = 'x\n';
        },
      },
    },
  ],
  'a wrong ref count': [
    'ref_count',
    manifestWith((m) => {
      m.git_ref_count += 1;
    }),
  ],
  'a missing recorded commit': [
    'archive_head',
    manifestWith((m) => {
      m.archive_head = 'c'.repeat(40);
    }),
  ],
  // Every outer checksum agrees here, so only Git itself can spot the damage.
  'a bundle Git cannot read': [
    'bundle_invalid',
    {
      damage: {
        manifest: (m) => {
          m.bundle_bytes = fake.length;
          m.bundle_sha256 = sha256(fake);
        },
        files: (files) => {
          files[FILE.bundle] = fake;
          files[FILE.checksum] = `${sha256(fake)}  ${FILE.bundle}\n`;
        },
      },
    },
  ],
};
for (const [name, [reason, options]] of Object.entries(damaged)) {
  test(
    `refuses a recovery point with ${name} and changes no saved version`,
    inWorld(async (world) => {
      const { refs } = oneMissing(world, options);

      failed(await world.run());

      assertUnchanged(world, refs);
      assert.equal(world.recovery().last_retrieval_request.status, 'failed');
      assert.equal(failure(world).reason, 'no_usable_recovery_point');
      assert.equal(failure(world).rejected_recovery_points[0].reason, reason);
      assert.equal(world.recovery().last_reconciliation, undefined, 'a failure is never recorded as a result');
      assert.equal(world.receipts().length, 0);
    }),
  );
}

test(
  'the Archives Rust engine has the final say before anything is returned',
  inWorld(async (world) => {
    const { sha, refs } = oneMissing(world);
    const engine = path.join(world.dir, 'engine');
    const answer = (accepted) =>
      fs.writeFileSync(
        engine,
        `#!/bin/sh\ncat >/dev/null\necho '{"type":"result","status":"passed","report":{"package_accepted":${accepted}}}'\n`,
        { mode: 0o755 },
      );
    const live = {
      REQUIRE_RECOVERY_ENGINE: 'true',
      RECOVERY_ENGINE_BIN: engine,
    };

    failed(await world.run(live));
    assertUnchanged(world, refs);

    answer(false);
    failed(await world.run(live));
    assertUnchanged(world, refs);
    assert.equal(failure(world).rejected_recovery_points[0].reason, 'engine_rejected');

    answer(true);
    succeeded(await world.run(live));
    assert.equal(world.dataRefs()[NOTES_MAIN], sha);
  }),
);

// ------------------------------------------------- access and conditions ---

test(
  'stops when the emergency copy is not private',
  inWorld(async (world) => {
    const { refs } = oneMissing(world);
    world.visibility = 'public';

    failed(await world.run());

    assertUnchanged(world, refs);
    assert.equal(failure(world).reason, 'copy_not_private');
    assert.ok(!world.requests.some((line) => line.includes('/assets/')), 'nothing may be downloaded');
  }),
);

test(
  'stops when the emergency copy cannot be reached or has no recovery point',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    world.addRelease('brightdesk-archive-receipt-' + stamp('31', 1));
    failed(await world.run());
    assert.equal(failure(world).reason, 'no_recovery_point');

    world.fail = () => 404;
    failed(await world.run());
    assert.equal(failure(world).reason, 'copy_unreachable');
    assertUnchanged(world, refs);
  }),
);

test(
  'stops when primary Archives cannot be reached or its status is missing or invalid',
  inWorld(async (world) => {
    const { refs } = oneMissing(world);

    failed(await world.run({ ARCHIVE_SSH_URL: path.join(world.dir, 'nowhere.git') }));

    world.setPrimary({
      [STATE_REF]: world.commit({
        'ARCHIVE-MANIFEST.json': '{"repository_count":3}\n',
      }),
    });
    failed(await world.run());
    assertUnchanged(world, refs);

    world.dropPrimary(STATE_REF);
    failed(await world.run());
    assertUnchanged(world, refs);
    assert.equal(world.primaryRefs()[STATE_REF], undefined, 'an old status branch must not be put back silently');
  }),
);

test(
  'a return that primary refuses is recorded as a failure',
  inWorld(async (world) => {
    const { refs } = oneMissing(world);
    fs.writeFileSync(
      path.join(world.primary, 'hooks', 'update'),
      '#!/bin/sh\ncase "$1" in refs/archive/*) echo "refused $1" >&2; exit 1;; esac\n',
      { mode: 0o755 },
    );

    const result = await world.run();

    failed(result);
    assertUnchanged(world, refs);
    assert.equal(failure(world).reason, 'return_refused');
    assert.ok(!result.output.includes('Brightdesk-Notes'), 'public logs must not name private refs');
  }),
);

test(
  'a returned version that does not read back exactly is a failure',
  inWorld(async (world) => {
    oneMissing(world);
    fs.writeFileSync(
      path.join(world.primary, 'hooks', 'post-update'),
      `#!/bin/sh\ncase "$*" in *${NOTES_MAIN}*) git update-ref -d ${NOTES_MAIN};; esac\n`,
      { mode: 0o755 },
    );

    failed(await world.run());

    assert.equal(failure(world).reason, 'readback_mismatch');
  }),
);

test(
  'a status update that collides with another writer is retried without losing either change',
  inWorld(async (world) => {
    oneMissing(world);
    // Another writer adds a commit in the moment before our first status push.
    const other = git(
      ['commit-tree', `${world.stateSha}^{tree}`, '-p', world.stateSha, '-m', 'other writer'],
      world.source,
    );
    world.setPrimary({ 'refs/keep/other': other });
    const marker = path.join(world.dir, 'collided');
    fs.writeFileSync(
      path.join(world.primary, 'hooks', 'pre-receive'),
      `#!/bin/sh\nunset GIT_QUARANTINE_PATH\n[ -e '${marker}' ] && exit 0\ntouch '${marker}'\ngit update-ref ${STATE_REF} ${other}\n`,
      { mode: 0o755 },
    );

    succeeded(await world.run());

    git(['merge-base', '--is-ancestor', other, STATE_REF], world.primary);
    assert.equal(world.recovery().last_reconciliation.status, 'completed');
  }),
);

// ------------------------------------------- requests and receipts ---

test(
  'primary records the request and result, and the copy holds a matching private receipt',
  inWorld(async (world) => {
    const { point } = oneMissing(world);

    const result = await world.run();

    succeeded(result);
    const { last_retrieval_request: request, last_reconciliation: outcome } = world.recovery();
    const id = `copy-return-${result.runId}-1`;
    assert.equal(request.request_id, id);
    assert.equal(request.status, 'completed');
    assert.equal(outcome.request_id, id);
    assert.equal(outcome.recovery_release_tag, point.tag_name);
    assert.equal(outcome.acknowledgement.status, 'confirmed');
    assert.deepEqual(
      world.receipts().map((item) => item.tag_name),
      [outcome.acknowledgement.receipt_tag],
    );
    const receipt = JSON.parse(world.receipts()[0].assets[0].data);
    assert.equal(receipt.request_id, id);
    assert.equal(receipt.status, 'completed');
    assert.equal(receipt.restored_ref_count, 1);

    succeeded(await world.run());
    assert.notEqual(world.recovery().last_retrieval_request.request_id, id, 'every request has its own ID');
    assert.equal(
      world.recovery().last_reconciliation.recovery_release_tag,
      point.tag_name,
      'a receipt is never mistaken for a recovery point',
    );
  }),
);

test(
  'a failed receipt is reported, and the next run completes that same receipt without restoring twice',
  inWorld(async (world) => {
    const { sha } = oneMissing(world);
    world.fail = (method, url) => (method === 'POST' && url.startsWith('/upload/') ? 500 : 0);

    failed(await world.run());

    const pending = world.recovery().last_reconciliation;
    assert.equal(pending.acknowledgement.status, 'pending');
    assert.equal(world.dataRefs()[NOTES_MAIN], sha, 'the returned version stays');
    const after = world.dataRefs();

    world.fail = () => 0;
    succeeded(await world.run());

    assertUnchanged(world, after);
    const earlier = world.receipts().filter((item) => item.tag_name === pending.acknowledgement.receipt_tag);
    assert.equal(earlier.length, 1, 'the earlier receipt is completed, not duplicated');
    assert.equal(JSON.parse(earlier[0].assets[0].data).request_id, pending.request_id);
    assert.equal(world.receipts().length, 2);
  }),
);

test(
  'a receipt that does not read back exactly is a failure',
  inWorld(async (world) => {
    const { refs } = healthy(world);
    world.publish('30', refs);
    const add = world.addAsset.bind(world);
    world.addAsset = (release, name, data) => add(release, name, name.includes('receipt') ? 'changed' : data);

    failed(await world.run());

    assert.equal(world.recovery().last_reconciliation.acknowledgement.status, 'pending');
  }),
);

test(
  'read-only verification needs no primary access and changes neither side',
  inWorld(async (world) => {
    oneMissing(world);
    const before = world.primaryRefs();

    succeeded(
      await world.run({
        RECOVERY_VERIFY_ONLY: 'true',
        ARCHIVE_SSH_URL: path.join(world.dir, 'nowhere.git'),
      }),
    );

    assert.deepEqual(world.primaryRefs(), before);
    assert.ok(
      world.requests.every((line) => line.startsWith('GET ')),
      'the copy may only be read',
    );
  }),
);
