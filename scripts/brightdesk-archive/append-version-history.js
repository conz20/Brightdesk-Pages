'use strict';

const fs = require('node:fs');
const { isDeepStrictEqual } = require('node:util');

const API = 'https://api.github.com';
const ARCHIVE = 'conz20/Brightdesk-Archives';
const REGISTER_PATH = 'VERSION-REGISTER.json';
const REGISTER_URL = '/repos/' + ARCHIVE + '/contents/' + REGISTER_PATH;
const WORKING_REPOSITORIES = Object.freeze([
  'Brightdesk-suite',
  'Brightdesk-Pages',
  'Brightdesk-Sheets',
  'Brightdesk-Decks',
  'Brightdesk-Notes',
  'Brightdesk-Database',
  'Brightdesk-Forms',
  'Brightdesk-AI',
  'Brightdesk-Lists',
  'Brightdesk-Planner',
  'Brightdesk-To-Do',
  'Brightdesk-Workspace',
  'Brightdesk-Fonts',
  'Brightdesk-Localization',
  'Brightdesk-Engine',
  'Brightdesk-Design-System',
  'Brightdesk-Common-Libs',
  'Brightdesk-Common-Actions',
  'Brightdesk-Developer-Tools',
  'Brightdesk-Extensions',
  'Brightdesk-Wiki',
  'Brightdesk-Release-Tools',
  'Brightdesk-Resource-Delivery',
  'Brightdesk-Services',
  'Brightdesk-Type-Preview',
  'Brightdesk-Assets',
  'Brightdesk-Printing',
  'Brightdesk-Voice',
]);

function validSha(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value);
}

function validateRegister(register) {
  if (!register || register.schema_version !== 2 || !Array.isArray(register.repositories)) {
    throw new Error('Archive Version Register has an unsupported schema.');
  }
  const names = register.repositories.map(item => item?.name);
  const expected = [...WORKING_REPOSITORIES].sort();
  if (names.length !== 28 || new Set(names).size !== 28 ||
      JSON.stringify([...names].sort()) !== JSON.stringify(expected)) {
    throw new Error('Archive Version Register must contain exactly the 28 working repositories.');
  }
  for (const item of register.repositories) {
    if (item.full_name !== 'conz20/' + item.name || !Array.isArray(item.history)) {
      throw new Error('Archive Version Register contains an invalid working repository record.');
    }
  }
}

function validateSnapshotEvent(input) {
  if (!input || !WORKING_REPOSITORIES.includes(input.name)) {
    throw new Error('Snapshot repository is not one of the 28 working repositories.');
  }
  if (!validSha(input.main_sha)) {
    throw new Error('Snapshot main SHA must be an exact 40-character commit SHA.');
  }
  if (typeof input.timestamp !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(input.timestamp) ||
      !Number.isFinite(Date.parse(input.timestamp))) {
    throw new Error('Snapshot timestamp must be a valid UTC timestamp.');
  }
  if (typeof input.snapshot_namespace !== 'string' ||
      !/^\d{8}T\d{6}Z-run\d+-attempt\d+$/.test(input.snapshot_namespace)) {
    throw new Error('Snapshot namespace is invalid.');
  }
  if (!/^\d+$/.test(String(input.run_id ?? '')) ||
      !/^\d+$/.test(String(input.attempt ?? '')) ||
      !input.snapshot_namespace.endsWith('-run' + input.run_id + '-attempt' + input.attempt)) {
    throw new Error('Snapshot run ID and attempt do not match its namespace.');
  }
  if (!Number.isSafeInteger(input.ref_count) || input.ref_count < 2) {
    throw new Error('Snapshot verified ref count must include the main branch and immutable snapshot refs.');
  }
  if (!Number.isSafeInteger(input.lfs_count) || input.lfs_count < 0) {
    throw new Error('Snapshot Git LFS count must be a non-negative integer.');
  }
  const proof = input.verification;
  if (!proof || proof.source_git_fsck !== true ||
      proof.archive_ref_sha_readback !== true ||
      proof.archive_object_integrity !== true ||
      proof.archive_snapshot_sha_readback !== true ||
      proof.git_lfs_payload_readback !== true) {
    throw new Error('A snapshot requires all archive verification gates to pass.');
  }

  const archiveRef = 'refs/archive/' + input.name +
    '/snapshots/' + input.snapshot_namespace + '/heads/main';
  const snapshotNamespace = 'refs/archive/' + input.name +
    '/snapshots/' + input.snapshot_namespace;
  const eventId = 'backup-' + input.name + '-' + input.snapshot_namespace;
  const lfsStatus = input.lfs_count > 0 ? 'passed' : 'not_present';

  return {
    event_id: eventId,
    event_type: 'backup_snapshot_verified',
    timestamp_utc: input.timestamp,
    version_id: 'snapshot-' + input.snapshot_namespace,
    source_repository: 'conz20/' + input.name,
    source_branch: 'main',
    source_commit_sha: input.main_sha.toLowerCase(),
    commit_sha: input.main_sha.toLowerCase(),
    source_archive_ref: archiveRef,
    archive_ref: archiveRef,
    snapshot_namespace: snapshotNamespace,
    workflow_run_id: String(input.run_id),
    workflow_run_attempt: String(input.attempt),
    verified_ref_count: input.ref_count,
    verified_lfs_object_count: input.lfs_count,
    verification: {
      source_git_fsck: 'passed',
      archive_ref_sha_readback: 'passed',
      archive_object_integrity: 'passed',
      archive_snapshot_sha_readback: 'passed',
      git_lfs_payload_readback: lfsStatus,
    },
    eligible_for_restore: true,
    status: 'verified_backup_snapshot',
  };
}

function appendSnapshotEvents(register, inputs) {
  validateRegister(register);
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error('At least one verified snapshot event is required.');
  }

  const next = JSON.parse(JSON.stringify(register));
  let appended = 0;
  let skipped = 0;
  const normalized = inputs.map(validateSnapshotEvent);

  for (const event of normalized) {
    const repositoryName = event.source_repository.slice('conz20/'.length);
    const repository = next.repositories.find(item => item.name === repositoryName);
    const existing = repository.history.find(item => item.event_id === event.event_id);

    if (existing) {
      if (!isDeepStrictEqual(existing, event)) {
        throw new Error('A conflicting history event already exists for this snapshot.');
      }
      skipped += 1;
      continue;
    }

    repository.history.push(event);
    repository.last_verified_backup = event.timestamp_utc;
    repository.last_verified_backup_commit_sha = event.source_commit_sha;
    repository.last_verified_backup_archive_ref = event.archive_ref;
    repository.last_verified_backup_run_id = event.workflow_run_id;
    repository.last_verified_backup_attempt = event.workflow_run_attempt;
    repository.last_verified_backup_snapshot_namespace = event.snapshot_namespace;
    repository.version_history_status = 'active';
    appended += 1;
  }

  if (appended > 0) {
    next.updated_at_utc = normalized.reduce((latest, item) =>
      item.timestamp_utc > latest ? item.timestamp_utc : latest, next.updated_at_utc || '');
  }
  return { register: next, appended, skipped, events: normalized };
}

async function apiRequest(token, path, options = {}) {
  const response = await fetch(API + path, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  let payload = {};
  try { payload = await response.json(); } catch { /* The error below is deliberately generic. */ }
  if (!response.ok) {
    const error = new Error('Archive Version Register request failed with HTTP ' + response.status + '.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function readRegister(token, request) {
  const result = await request(token, REGISTER_URL + '?ref=main');
  if (result.encoding !== 'base64' || !result.content || !validSha(result.sha)) {
    throw new Error('Archive Version Register was not returned as a verifiable Base64 content file.');
  }
  let register;
  try {
    register = JSON.parse(Buffer.from(result.content.replace(/\n/g, ''), 'base64').toString('utf8'));
  } catch {
    throw new Error('Archive Version Register is not valid JSON.');
  }
  validateRegister(register);
  return { register, blobSha: result.sha };
}

async function persistSnapshotEvents({ token, events, request = apiRequest, attempts = 3 } = {}) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Archive Contents write token is required.');
  }
  if (!Array.isArray(events) || events.length === 0) {
    throw new Error('At least one verified snapshot event is required.');
  }
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 5) {
    throw new Error('Conflict retry count must be between one and five.');
  }

  const normalized = events.map(validateSnapshotEvent);
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const current = await readRegister(token, request);
    const updated = appendSnapshotEvents(current.register, events);
    if (updated.appended === 0) {
      return { appended: 0, skipped: updated.skipped, commit_sha: null };
    }

    const content = Buffer.from(JSON.stringify(updated.register, null, 2) + '\n', 'utf8').toString('base64');
    try {
      await request(token, REGISTER_URL, {
        method: 'PUT',
        body: {
          message: 'backup(archive): append verified Version History snapshot events',
          content,
          sha: current.blobSha,
          branch: 'main',
        },
      });
    } catch (error) {
      if ((error.status === 409 || error.status === 422) && attempt < attempts) continue;
      throw error;
    }

    const readback = await readRegister(token, request);
    for (const event of normalized) {
      const repositoryName = event.source_repository.slice('conz20/'.length);
      const repository = readback.register.repositories.find(item => item.name === repositoryName);
      const stored = repository.history.find(item => item.event_id === event.event_id);
      if (!stored || !isDeepStrictEqual(stored, event)) {
        throw new Error('Archive Version History read-back did not contain every exact event.');
      }
    }

    return { appended: updated.appended, skipped: updated.skipped, commit_sha: null };
  }
  throw new Error('Archive Version Register changed repeatedly; refusing to overwrite concurrent updates.');
}

async function main() {
  const token = process.env.ARCHIVE_WRITE_TOKEN;
  const eventFile = process.argv[2];
  if (!eventFile) throw new Error('A verified snapshot event file is required.');
  const payload = JSON.parse(fs.readFileSync(eventFile, 'utf8'));
  const events = Array.isArray(payload) ? payload : [payload];
  const result = await persistSnapshotEvents({ token, events });
  console.log('Archive Version History: ' + result.appended +
    ' new verified snapshot event(s); ' + result.skipped + ' already recorded.');
}

if (require.main === module) {
  main().catch(error => {
    console.error('Archive Version History update failed: ' + error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  WORKING_REPOSITORIES,
  validateSnapshotEvent,
  validateRegister,
  appendSnapshotEvents,
  persistSnapshotEvents,
};
