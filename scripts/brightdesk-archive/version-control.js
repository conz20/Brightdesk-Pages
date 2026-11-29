#!/usr/bin/env node
'use strict';

const API = 'https://api.github.com';
const ARCHIVE = 'conz20/Brightdesk-Archives';
const REGISTER_PATH = 'VERSION-REGISTER.json';
const SAFE_PREFIX = 'refs/tags/brightdesk-safe';
const PREFERRED_PREFIX = 'refs/tags/brightdesk-preferred';
const PRESERVE_PREFIX = 'refs/tags/brightdesk-pre-restore';
const RESTORE_PREFIX = 'refs/heads/brightdesk-restore';

function validSha(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value);
}

function validId(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9.-]{0,63}$/i.test(value);
}

function validArchiveCommitRef(value, repository) {
  if (typeof value !== 'string' || typeof repository !== 'string') return false;
  const prefix = `refs/archive/${repository}/`;
  if (!value.startsWith(prefix)) return false;

  const relative = value.slice(prefix.length);
  const stableBranch = relative.startsWith('heads/') && relative.length > 'heads/'.length;
  const snapshotBranch = /^snapshots\/[^/]+\/heads\/.+$/.test(relative);
  if (!stableBranch && !snapshotBranch) return false;

  const forbidden = ['~', '^', ':', '?', '*', '['];
  if (value.includes('..') || value.includes('@{') || value.includes('//') ||
      value.endsWith('/') || value.endsWith('.') ||
      Array.from(value).some(character => character.charCodeAt(0) < 0x21 ||
        character.charCodeAt(0) === 0x7f || character === String.fromCharCode(92) || forbidden.includes(character))) return false;
  const segments = value.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || segment.endsWith('.lock'))) {
    return false;
  }
  return true;
}

function validArchivedMainRef(value, repository) {
  if (!validArchiveCommitRef(value, repository)) return false;
  const prefix = `refs/archive/${repository}/`;
  const relative = value.slice(prefix.length);
  return relative === 'heads/main' || /^snapshots\/[^/]+\/heads\/main$/.test(relative);
}

function validateInput(input) {
  const errors = [];
  const allowedOperations = ['save-safe', 'set-preferred', 'prepare-restore'];
  if (!allowedOperations.includes(input.operation)) errors.push('Unsupported version operation.');
  if (typeof input.repository !== 'string' || !/^Brightdesk-(suite|Pages|Sheets|Decks|Notes|Database|Forms|AI|Lists|Planner|To-Do|Workspace|Fonts|Localization|Engine|Design-System|Common-Libs|Common-Actions|Developer-Tools|Extensions|Wiki|Release-Tools|Services|Type-Preview|Assets|Printing|Voice)$/.test(input.repository)) {
    errors.push('Repository is not one of the 27 approved working repositories.');
  }
  if (!validSha(input.commit_sha)) errors.push('commit_sha must be an exact 40-character Git commit SHA.');
  if (!validId(input.version_id)) errors.push('version_id must use letters, numbers, dots or hyphens and start with a letter or number.');
  if (!input.reason || !String(input.reason).trim()) errors.push('A reason is required.');
  if (!/^\d+$/.test(String(input.run_id || ''))) errors.push('A GitHub Actions run ID is required.');
  if (!/^\d+$/.test(String(input.run_attempt || ''))) errors.push('A GitHub Actions run attempt is required.');
  if (!input.now || Number.isNaN(Date.parse(input.now))) errors.push('A valid timestamp is required.');
  if (!validArchiveCommitRef(input.archive_ref, input.repository)) {
    errors.push('archive_ref must be a branch or saved branch snapshot inside the selected repository archive namespace.');
  }

  if (input.operation === 'save-safe') {
    if (input.owner_confirmation !== 'yes') errors.push('Owner must explicitly confirm that this exact commit passed tests and review.');
    if (!input.actor || input.actor !== 'conz20') errors.push('Only the repository owner may approve a protected safe checkpoint.');
    try {
      const url = new URL(input.evidence_url);
      if (url.protocol !== 'https:' || url.hostname !== 'github.com' || !url.pathname.startsWith('/conz20/' + input.repository + '/')) {
        errors.push('Evidence must be a GitHub URL for the selected source repository.');
      }
    } catch {
      errors.push('A valid GitHub test/review evidence URL is required for a safe checkpoint.');
    }
  }

  if (input.operation === 'prepare-restore' && !validSha(input.preserve_current_sha)) {
    errors.push('prepare-restore requires the exact current source SHA to preserve before restoring.');
  }
  if (input.operation === 'prepare-restore' && !validArchivedMainRef(input.preserve_current_ref, input.repository)) {
    errors.push('prepare-restore requires the matching archived main reference for the current source SHA.');
  }

  return { ok: errors.length === 0, errors };
}

function applyVersionOperation(register, input) {
  const validation = validateInput(input);
  if (!validation.ok) throw new Error(validation.errors.join(' '));
  if (!register || register.schema_version !== 1 || !Array.isArray(register.repositories)) {
    throw new Error('The archive version register has an unsupported or invalid schema.');
  }

  const next = JSON.parse(JSON.stringify(register));
  const repository = next.repositories.find(item => item.full_name === 'conz20/' + input.repository);
  if (!repository) throw new Error('The selected repository is missing from VERSION-REGISTER.json.');
  repository.safe_versions ||= [];
  repository.history ||= [];

  const versionId = input.version_id;
  const eventId = [input.run_id, input.run_attempt, input.operation, versionId].join('-');
  if (repository.history.some(event => event.version_id === versionId)) {
    throw new Error('That version ID already exists in this repository history. Choose a new unique ID.');
  }
  if (repository.history.some(event => event.event_id === eventId)) {
    throw new Error('This workflow event is already recorded.');
  }

  const sha = input.commit_sha.toLowerCase();
  const result = { register: next, ref: null, preserve_ref: null, source_archive_ref: input.archive_ref };

  if (input.operation === 'save-safe') {
    if (repository.safe_versions.some(item => item.id === versionId)) {
      throw new Error('That safe checkpoint ID already exists. Create a new ID; safe checkpoints are never overwritten.');
    }
    const ref = SAFE_PREFIX + '/' + input.repository + '/' + versionId;
    result.ref = { ref, sha };
    repository.safe_versions.push({
      id: versionId,
      commit_sha: sha,
      source_archive_ref: input.archive_ref,
      ref,
      approved_at_utc: input.now,
      approval_reason: String(input.reason).trim(),
      evidence_url: input.evidence_url,
      evidence_status: 'owner_supplied_reference_not_independently_audited',
      owner_approved_by: input.actor,
    });
    repository.status = 'version_control_started';
    repository.history.push({
      event_id: eventId,
      event_type: 'safe_version_saved',
      timestamp_utc: input.now,
      version_id: versionId,
      commit_sha: sha,
      source_archive_ref: input.archive_ref,
      ref,
      reason: String(input.reason).trim(),
      evidence_url: input.evidence_url,
      owner_approved_by: input.actor,
      status: 'saved_to_archive_ref_evidence_reference_not_independently_audited',
    });
  } else if (input.operation === 'set-preferred') {
    const ref = PREFERRED_PREFIX + '/' + input.repository + '/' + versionId;
    result.ref = { ref, sha };
    const previous = repository.preferred_version_id || null;
    repository.preferred_version_id = versionId;
    repository.preferred_version_sha = sha;
    repository.preferred_version_ref = ref;
    repository.preferred_version_archive_ref = input.archive_ref;
    repository.preferred_selected_at_utc = input.now;
    repository.status = 'version_control_started';
    repository.history.push({
      event_id: eventId,
      event_type: 'preferred_version_selected',
      timestamp_utc: input.now,
      previous_preferred_version_id: previous,
      version_id: versionId,
      commit_sha: sha,
      source_archive_ref: input.archive_ref,
      ref,
      reason: String(input.reason).trim(),
      status: 'saved_to_archive_ref',
    });
  } else if (input.operation === 'prepare-restore') {
    const preserveRef = PRESERVE_PREFIX + '/' + input.repository + '/' + versionId;
    const restoreRef = RESTORE_PREFIX + '/' + input.repository + '/' + versionId;
    result.preserve_ref = { ref: preserveRef, sha: input.preserve_current_sha.toLowerCase() };
    result.ref = { ref: restoreRef, sha };
    repository.history.push({
      event_id: eventId,
      event_type: 'restore_prepared',
      timestamp_utc: input.now,
      version_id: versionId,
      commit_sha: sha,
      source_archive_ref: input.archive_ref,
      restore_ref: restoreRef,
      preserved_current_sha: input.preserve_current_sha.toLowerCase(),
      preserved_current_ref: input.preserve_current_ref,
      preserve_ref: preserveRef,
      reason: String(input.reason).trim(),
      status: 'prepared_not_applied_to_source',
    });
  }

  next.updated_at_utc = input.now;
  return result;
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
  const raw = await response.text();
  let payload = {};
  try { payload = raw ? JSON.parse(raw) : {}; } catch { /* Keep response parsing failure generic. */ }
  if (!response.ok) {
    const error = new Error('GitHub API returned HTTP ' + response.status + ': ' + (payload.message || 'request failed'));
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function verifyArchiveCommitRef(token, repository, ref, sha, purpose, request = apiRequest) {
  if (!validArchiveCommitRef(ref, repository)) {
    throw new Error(purpose + ' reference is outside the selected repository archive namespace.');
  }
  const suffix = ref.replace(/^refs\//, '').split('/').map(encodeURIComponent).join('/');
  const matches = await request(token, '/repos/' + ARCHIVE + '/git/matching-refs/' + suffix);
  if (!Array.isArray(matches)) {
    throw new Error(purpose + ' archive reference lookup returned an invalid response.');
  }
  const exactMatches = matches.filter(item => item?.ref === ref);
  if (exactMatches.length !== 1) {
    throw new Error(purpose + ' archive reference does not resolve to exactly one matching ref.');
  }
  const result = exactMatches[0];
  if (result.object?.type !== 'commit' ||
      String(result.object?.sha || '').toLowerCase() !== sha.toLowerCase()) {
    throw new Error(purpose + ' archive reference does not resolve to the supplied commit SHA.');
  }
  return result;
}

async function verifyArchivedMainRef(token, repository, ref, sha, request = apiRequest) {
  if (!validArchivedMainRef(ref, repository)) {
    throw new Error('The pre-restore reference must be the selected repository main branch or a saved main-branch snapshot.');
  }
  return verifyArchiveCommitRef(token, repository, ref, sha, 'Pre-restore main', request);
}

async function ensureRef(token, ref, sha) {
  const suffix = ref.replace(/^refs\//, '').split('/').map(encodeURIComponent).join('/');
  try {
    const existing = await apiRequest(token, '/repos/' + ARCHIVE + '/git/ref/' + suffix);
    if (String(existing.object?.sha || '').toLowerCase() !== sha.toLowerCase()) {
      throw new Error('The archive ref already exists at a different SHA. It will not be overwritten: ' + ref);
    }
    return 'already_present';
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  try {
    await apiRequest(token, '/repos/' + ARCHIVE + '/git/refs', {
      method: 'POST',
      body: { ref, sha },
    });
    return 'created';
  } catch (error) {
    // A racing or retried request is safe only if the ref now resolves to this exact SHA.
    if (error.status !== 422) throw error;
    const existing = await apiRequest(token, '/repos/' + ARCHIVE + '/git/ref/' + suffix);
    if (String(existing.object?.sha || '').toLowerCase() !== sha.toLowerCase()) throw error;
    return 'already_present';
  }
}

async function readRegister(token) {
  const result = await apiRequest(token, '/repos/' + ARCHIVE + '/contents/' + REGISTER_PATH + '?ref=main');
  if (result.encoding !== 'base64' || !result.content || !result.sha) {
    throw new Error('VERSION-REGISTER.json was not returned as a verifiable Base64 content file.');
  }
  const content = Buffer.from(result.content.replace(/\n/g, ''), 'base64').toString('utf8');
  let register;
  try { register = JSON.parse(content); } catch { throw new Error('VERSION-REGISTER.json is not valid JSON.'); }
  return { register, blobSha: result.sha };
}

async function writeRegister(token, register, blobSha, input) {
  const content = Buffer.from(JSON.stringify(register, null, 2) + '\n', 'utf8').toString('base64');
  return apiRequest(token, '/repos/' + ARCHIVE + '/contents/' + REGISTER_PATH, {
    method: 'PUT',
    body: {
      message: 'archive: ' + input.operation + ' for ' + input.repository,
      content,
      sha: blobSha,
      branch: 'main',
    },
  });
}

async function main() {
  const token = process.env.ARCHIVE_WRITE_TOKEN;
  if (!token) throw new Error('ARCHIVE_WRITE_TOKEN is required. No operation was performed.');
  if (process.env.GITHUB_ACTOR !== 'conz20') throw new Error('Only conz20 may run archive version-control operations. No operation was performed.');
  const input = {
    operation: process.env.INPUT_OPERATION,
    repository: process.env.INPUT_REPOSITORY,
    commit_sha: process.env.INPUT_COMMIT_SHA,
    version_id: process.env.INPUT_VERSION_ID,
    reason: process.env.INPUT_REASON,
    evidence_url: process.env.INPUT_EVIDENCE_URL || '',
    preserve_current_sha: process.env.INPUT_PRESERVE_CURRENT_SHA || '',
    preserve_current_ref: process.env.INPUT_PRESERVE_CURRENT_REF || '',
    archive_ref: process.env.INPUT_ARCHIVE_REF || '',
    run_id: process.env.GITHUB_RUN_ID,
    run_attempt: process.env.GITHUB_RUN_ATTEMPT,
    owner_confirmation: process.env.INPUT_OWNER_CONFIRMATION || '',
    actor: process.env.GITHUB_ACTOR || '',
    now: new Date().toISOString(),
  };

  const validation = validateInput(input);
  if (!validation.ok) throw new Error(validation.errors.join(' '));

  await verifyArchiveCommitRef(token, input.repository, input.archive_ref, input.commit_sha, 'Selected version');
  if (input.operation === 'prepare-restore') {
    await verifyArchivedMainRef(token, input.repository, input.preserve_current_ref, input.preserve_current_sha);
  }

  const { register, blobSha } = await readRegister(token);
  const result = applyVersionOperation(register, input);

  if (result.preserve_ref) {
    const preservedResult = await ensureRef(token, result.preserve_ref.ref, result.preserve_ref.sha);
    console.log('Pre-restore safety ref: ' + result.preserve_ref.ref + ' (' + preservedResult + ')');
  }
  const refResult = await ensureRef(token, result.ref.ref, result.ref.sha);
  const update = await writeRegister(token, result.register, blobSha, input);

  console.log('Operation: ' + input.operation);
  console.log('Repository: conz20/' + input.repository);
  console.log('Reference: ' + result.ref.ref + ' (' + refResult + ')');
  console.log('Commit SHA: ' + input.commit_sha.toLowerCase());
  if (result.preserve_ref) console.log('Current source tip preserved: ' + result.preserve_ref.sha);
  console.log('Register commit: ' + (update.commit?.sha || 'created'));
  if (input.operation === 'prepare-restore') {
    console.log('Restore branch is prepared in Brightdesk-Archives only. No source repository branch or main branch was changed.');
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('Brightdesk archive version operation failed: ' + error.message);
    process.exitCode = 1;
  });
}

module.exports = { applyVersionOperation, validateInput, verifyArchiveCommitRef, verifyArchivedMainRef };
