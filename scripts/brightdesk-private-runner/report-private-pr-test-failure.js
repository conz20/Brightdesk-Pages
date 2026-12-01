'use strict';

const fs = require('node:fs');
const { cleanTestName, parseTapFailureNames } = require('./private-test-diagnostics');

const MARKER_PREFIX = '<!-- brightdesk-private-pr-test-diagnostic:';
const ALLOWED_PROJECTS = new Set([
  'Brightdesk-Sheets',
  'Brightdesk-Decks',
  'Brightdesk-Notes',
  'Brightdesk-Database',
  'Brightdesk-Forms',
  'Brightdesk-Lists',
  'Brightdesk-Planner',
  'Brightdesk-To-Do',
  'Brightdesk-Workspace'
]);

function diagnosticError(code) {
  const error = new Error("Private PR diagnostic operation failed.");
  error.diagnosticCode = code;
  return error;
}

function safeDiagnosticCode(error) {
  const code = error && typeof error.diagnosticCode === 'string'
    ? error.diagnosticCode
    : 'unexpected_failure';
  return /^(?:missing_local_log|log_read_failed|missing_token|invalid_owner|invalid_project|invalid_pr_number|invalid_diagnostic_issue_number|read_comments_network|read_comments_invalid_json|read_comments_invalid_response|write_comment_network|unexpected_failure|read_comments_http_[1-5][0-9]{2}|write_comment_http_[1-5][0-9]{2})$/.test(code)
    ? code
    : 'unexpected_failure';
}

function escapeMarkdown(value) {
  return String(value).replace(/[\\\\`*_{}\[\]()#+.!|<>~-]/g, '\\\\$&');
}

function buildPrivatePrDiagnostic({ project, prNumber, failedNames }) {
  if (!ALLOWED_PROJECTS.has(project)) throw new Error('Only approved private product repositories can receive diagnostics.');
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) throw new Error('A valid private product PR number is required.');
  const names = Array.isArray(failedNames)
    ? [...new Set(failedNames.map(cleanTestName).filter(Boolean))].slice(0, 30)
    : [];
  const marker = `${MARKER_PREFIX}${project}#${prNumber} -->`;
  const detail = names.length
    ? ['Failing test cases (names only):', '', ...names.map(name => `- ${escapeMarkdown(name)}`)].join('\n')
    : 'Automated tests failed, but the TAP reporter did not identify individual failing test names. Raw output remains only on the temporary GitHub-hosted runner.';
  const body = [
    marker,
    '## Latest private hosted-CI diagnostic',
    '',
    `- Product: ${project}`,
    `- Pull request: #${prNumber}`,
    '',
    detail,
    '',
    'Assertion messages, source contents, local paths, URLs, credentials and stack traces are intentionally withheld.'
  ].join('\n');
  return body.slice(0,6000);
}

async function upsertPrivatePrDiagnostic({
  token, owner='conz20', project, prNumber, diagnosticIssueNumber, failedNames,
  fetchImpl=fetch, apiUrl='https://api.github.com'
}) {
  if (!token) throw diagnosticError('missing_token');
  if (!/^[A-Za-z0-9-]+$/.test(owner)) throw diagnosticError('invalid_owner');
  if (!ALLOWED_PROJECTS.has(project)) throw diagnosticError('invalid_project');
  if (!Number.isSafeInteger(prNumber) || prNumber < 1) throw diagnosticError('invalid_pr_number');
  if (!Number.isSafeInteger(diagnosticIssueNumber) || diagnosticIssueNumber < 1) throw diagnosticError('invalid_diagnostic_issue_number');

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
  const base = `${apiUrl}/repos/${owner}/${project}`;
  let listResponse;
  try {
    listResponse = await fetchImpl(`${base}/issues/${diagnosticIssueNumber}/comments?per_page=100`, { headers });
  } catch {
    throw diagnosticError('read_comments_network');
  }
  if (!listResponse.ok) {
    const status = Number.isInteger(listResponse.status) && listResponse.status >= 100 && listResponse.status <= 599
      ? listResponse.status
      : null;
    throw diagnosticError(status ? `read_comments_http_${status}` : 'read_comments_invalid_response');
  }
  let comments;
  try {
    comments = await listResponse.json();
  } catch {
    throw diagnosticError('read_comments_invalid_json');
  }
  if (!Array.isArray(comments)) throw diagnosticError('read_comments_invalid_response');

  const body = buildPrivatePrDiagnostic({ project, prNumber, failedNames });
  const marker = `${MARKER_PREFIX}${project}#${prNumber} -->`;
  const existing = comments.find(comment => String(comment.body || '').includes(marker));
  const url = existing
    ? `${base}/issues/comments/${existing.id}`
    : `${base}/issues/${diagnosticIssueNumber}/comments`;
  let response;
  try {
    response = await fetchImpl(url, {
      method: existing ? 'PATCH' : 'POST',
      headers,
      body: JSON.stringify({ body })
    });
  } catch {
    throw diagnosticError('write_comment_network');
  }
  if (!response.ok) {
    const status = Number.isInteger(response.status) && response.status >= 100 && response.status <= 599
      ? response.status
      : null;
    throw diagnosticError(status ? `write_comment_http_${status}` : 'unexpected_failure');
  }
  return existing ? 'updated' : 'created';
}

if (require.main === module) {
  const failSafely = error => {
    process.stderr.write(
      'Private PR diagnostic could not be saved (' + safeDiagnosticCode(error) +
      '); raw test output remains private.\\n'
    );
    process.exitCode = 1;
  };

  try {
    const logPath = process.env.BRIGHTDESK_FAILURE_LOG_FILE;
    if (!logPath || !fs.existsSync(logPath)) throw diagnosticError('missing_local_log');
    const project = process.env.BRIGHTDESK_PROJECT;
    const prNumber = Number(process.env.BRIGHTDESK_PR_NUMBER);
    const diagnosticIssueNumber = Number(process.env.BRIGHTDESK_DIAGNOSTIC_ISSUE_NUMBER);
    const owner = process.env.GITHUB_REPOSITORY_OWNER || 'conz20';
    let tapOutput;
    try {
      tapOutput = fs.readFileSync(logPath, 'utf8');
    } catch {
      throw diagnosticError('log_read_failed');
    }
    upsertPrivatePrDiagnostic({
      token: process.env.GITHUB_TOKEN,
      owner,
      project,
      prNumber,
      diagnosticIssueNumber,
      failedNames: parseTapFailureNames(tapOutput)
    }).then(() => {
      process.stdout.write('Names-only private PR diagnostic saved.\\n');
    }).catch(failSafely);
  } catch (error) {
    failSafely(error);
  }
}

module.exports = {
  MARKER_PREFIX,
  ALLOWED_PROJECTS,
  buildPrivatePrDiagnostic,
  upsertPrivatePrDiagnostic,
  safeDiagnosticCode
};
