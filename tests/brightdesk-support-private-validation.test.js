import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const workflowPath = '.github/workflows/brightdesk-exact-head-support-pr-validation.yml';
const scriptPath = 'scripts/brightdesk-private-runner/run-support-project-check.sh';
const requestPath = '.github/requests/brightdesk-support-pr-validation.json';

const workflow = fs.readFileSync(workflowPath, 'utf8');
const script = fs.readFileSync(scriptPath, 'utf8');
const request = JSON.parse(fs.readFileSync(requestPath, 'utf8'));

test('support validation request contains only the approved thirteen supporting repositories', () => {
  const approved = new Set([
    'Brightdesk-AI', 'Brightdesk-Fonts', 'Brightdesk-Localization',
    'Brightdesk-Engine', 'Brightdesk-Common-Libs', 'Brightdesk-Common-Actions',
    'Brightdesk-Developer-Tools', 'Brightdesk-Release-Tools', 'Brightdesk-Services',
    'Brightdesk-Type-Preview', 'Brightdesk-Printing', 'Brightdesk-Voice',
    'Brightdesk-Resource-Delivery'
  ]);
  assert.equal(request.schema, 1);
  assert.equal(request.projects.length, 15);
  const keys = new Set();
  for (const item of request.projects) {
    assert.ok(approved.has(item.project), item.project);
    assert.ok(Number.isSafeInteger(item.pr) && item.pr > 0);
    assert.match(item.head_sha, /^[a-f0-9]{40}$/);
    assert.match(item.base_sha, /^[a-f0-9]{40}$/);
    assert.ok(['linux', 'mac', 'win'].includes(item.platform), item.platform);
    const key = item.project + ':' + item.platform;
    assert.ok(!keys.has(key), key);
    keys.add(key);
  }
  assert.equal(request.projects.filter(x => x.project === 'Brightdesk-Printing').length, 2);
  assert.deepEqual(request.projects.filter(x => x.project === 'Brightdesk-Resource-Delivery').map(x => x.platform), ['linux']);
  const resourceDelivery = request.projects.find(x => x.project === 'Brightdesk-Resource-Delivery');
  assert.equal(resourceDelivery.pr, 1);
  assert.equal(resourceDelivery.head_sha, '44acb68d1e9a9c2cf2835c809ffbf0f4d481ceca');
  assert.equal(resourceDelivery.base_sha, 'a01e62e450f72ba02033ba1e52db21f77f845740');
  const localization = request.projects.find(x => x.project === 'Brightdesk-Localization');
  assert.equal(localization.pr, 14);
  assert.equal(localization.head_sha, '5736d8885f06af50c2a30e50748a8c96b200ba42');
  assert.equal(localization.base_sha, 'f0d13de7b9e4a4ae18f0be7f54174550140189fc');
  assert.deepEqual(request.projects.filter(x => x.project === 'Brightdesk-AI').map(x => x.platform).sort(), ['linux', 'mac']);
});

test('support checker uses an explicit project command allowlist', () => {
  for (const project of [
    'Brightdesk-AI', 'Brightdesk-Fonts', 'Brightdesk-Localization',
    'Brightdesk-Engine', 'Brightdesk-Common-Libs', 'Brightdesk-Common-Actions',
    'Brightdesk-Developer-Tools', 'Brightdesk-Release-Tools', 'Brightdesk-Services',
    'Brightdesk-Type-Preview', 'Brightdesk-Printing', 'Brightdesk-Voice',
    'Brightdesk-Resource-Delivery'
  ]) assert.ok(script.includes(project), project);
  assert.ok(script.includes('Brightdesk-AI:linux'));
  assert.ok(script.includes('Brightdesk-Resource-Delivery:linux'));
  const resourceDeliveryCase = script.split('Brightdesk-Resource-Delivery)')[1]?.split(';;')[0] ?? '';
  assert.match(resourceDeliveryCase, /npm run verify/);
  assert.doesNotMatch(script, /eval\s|bash\s+-c|sh\s+-c/);
  for (const command of [
    'npm run check:node', 'npm run check', 'npm run verify',
    'npm run check:catalogue', 'npm run check:resources',
    'npm run validate:readme-visuals', 'npm run native:build',
    'npm run native:build:macos', 'npm run native:test:macos',
    'npm run build:macos-discovery', 'npm run build:windows-discovery',
    'npm run validate:languages', 'npm run validate:model-packs',
    'cargo test --workspace --locked', 'cargo clippy'
  ]) assert.ok(script.includes(command), command);
});

test('support checker keeps raw private output on the temporary runner', () => {
  assert.match(script, /RUNNER_TEMP/);
  assert.match(script, />> ["']?\$LOG_FILE/);
  assert.match(script, /Detailed output was kept only on the temporary runner/);
  assert.doesNotMatch(script, /cat\s+["']?\$LOG_FILE|tee\s+["']?\$LOG_FILE|upload-artifact/);
});

test('support workflow is owner-main-triggered and uses only read-only repository tokens', () => {
  assert.match(workflow, /push:\s*\n\s*branches:\s*\[main\]/);
  assert.ok(workflow.includes('validate-support-policy-prs'));
  assert.match(workflow, /'Brightdesk-Resource-Delivery': \['linux'\]/);
  assert.match(workflow, /include\.length !== 15/);
  assert.ok(workflow.includes('if: github.actor == github.repository_owner'));
  assert.ok(workflow.includes('ref: ${{ github.sha }}'), 'controller must use the exact owner push commit');
  assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(workflow, /actions\/create-github-app-token/);
  assert.match(workflow, /permission-contents:\s*read/);
  assert.doesNotMatch(workflow, /permission-(?:issues|contents):\s*write|upload-artifact|workflow_dispatch/);
});

test('support workflow pins and verifies exact private PR heads before running checks', () => {
  assert.match(workflow, /head_sha/);
  assert.match(workflow, /base_sha/);
  assert.match(workflow, /git -C source rev-parse HEAD/);
  assert.match(workflow, /merge-base --is-ancestor/);
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /git -C source diff --unified=0/);
  assert.match(workflow, /while IFS= read -r workflow_file/);
  assert.ok(workflow.includes('case "$workflow_file" in'));
  assert.match(workflow, /runs-on:.*self-hosted/);
});

test('Pages maintainer guide documents the support validation trust and privacy boundary', () => {
  const guide = fs.readFileSync('docs/MAINTAINER-OPERATIONS.md', 'utf8');
  assert.match(guide, /exact-head private support PR validation/i);
  assert.match(guide, /Contents: read-only/i);
  assert.match(guide, /raw private logs/i);
});


test('support validation installs the exact Node and Rust toolchains pinned by each source repository', () => {
  assert.match(workflow, /id: source-toolchains/);
  assert.match(workflow, /node-version: \$\{\{ steps\.source-toolchains\.outputs\.node_version \}\}/);
  assert.match(workflow, /toolchain: \$\{\{ steps\.source-toolchains\.outputs\.rust_toolchain \}\}/);
  const validateJob = workflow.split('\n  validate:\n')[1] ?? '';
  assert.match(workflow, /node-version: 26\.14\.0/); // controller runtime has its own pin.
  assert.doesNotMatch(validateJob, /node-version: 26\.14\.0/);
  assert.doesNotMatch(validateJob, /toolchain: 1\.100\.1/);
  assert.match(script, /expected_node_version/);
  assert.doesNotMatch(script, /node_version.*26\.14\.0/);
});

test('support validation only applies the self-hosted workflow gate to workflows changed by the PR', () => {
  assert.match(workflow, /changed_files=.*git -C source diff --name-only/);
  assert.match(workflow, /\.github\/workflows\/\*\.yml/);
  assert.match(workflow, /git -C source diff --unified=0/);
  assert.match(workflow, /grep -E .*runs-on:.*self-hosted/);
  assert.doesNotMatch(workflow, /grep -R -E/);
});

test('AI ecosystem audit is explicitly skipped when the broad read-only credential is unavailable', () => {
  assert.match(script, /BRIGHTDESK_ECOSYSTEM_READ/);
  assert.match(script, /cross-repository audit was not run/);
  assert.match(script, /npm run audit/);
});


test('support checker accepts dependency-free Node packages without a lockfile but rejects unlocked dependencies', () => {
  assert.ok(script.includes('if [[ -f "$PROJECT_DIR/package-lock.json" ]]'));
  assert.ok(script.includes('dependencies'));
  assert.ok(script.includes('devDependencies'));
  assert.ok(script.includes('optionalDependencies'));
  assert.ok(script.includes('dependency manifest without lock file'));
  assert.ok(!script.includes('|| ! -f "$PROJECT_DIR/package-lock.json"'));
});

test('support workflow builds the changed workflow list safely and avoids command substitution syntax errors', () => {
  assert.ok(workflow.includes('while IFS= read -r workflow_file; do'));
  assert.ok(workflow.includes('case "$workflow_file" in'));
  assert.ok(workflow.includes('done <<< "$changed_files"'));
  assert.ok(!workflow.includes('workflow_files=()'));
  assert.ok(!workflow.includes('workflow_files[@]'));
  assert.ok(workflow.includes("grep -E '^[+][^+].*runs-on:.*self-hosted'"));
});


test('support workflow handles an empty changed-workflow list with a direct read loop', () => {
  assert.ok(workflow.includes('while IFS= read -r workflow_file; do'));
  assert.ok(workflow.includes('case "$workflow_file" in'));
  assert.ok(workflow.includes('done <<< "$changed_files"'));
  assert.ok(workflow.includes("grep -E '^[+][^+].*runs-on:.*self-hosted'"));
  assert.ok(!workflow.includes('workflow_files=()'));
  assert.ok(!workflow.includes('workflow_files[@]'));
});

test('Release Tools support check uses its fixture-based test suite instead of calling the argument-required audit CLI without inputs', () => {
  const releaseToolsCase = script.split('Brightdesk-Release-Tools)')[1]?.split(';;')[0] ?? '';
  assert.match(releaseToolsCase, /npm test/);
  assert.doesNotMatch(releaseToolsCase, /npm run audit/);
});


test('Brightdesk-AI and Brightdesk-Engine support validation matches their current Rust 1.100.1 pins', () => {
  assert.match(workflow, /rust_toolchain" != "1\.100\.1"/);
  assert.match(workflow, /Brightdesk-AI and Brightdesk-Engine support validation requires their current pinned Rust toolchain 1\.100\.1/);
  assert.doesNotMatch(workflow, /rust_toolchain" != "1\.99\.1"/);
});


test('support checker publishes only sanitized Node test failure names, never private test output', () => {
  assert.match(script, /Failed Node\.js test names \(sanitized\)/);
  assert.match(script, /grep -E .*not ok/);
  assert.match(script, /Sanitised failed test title/);
  const logTitleIndex = script.indexOf("printf 'Sanitised failed test title: %s\\n'");
  const summaryRedirectIndex = script.indexOf('} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"');
  assert.ok(logTitleIndex >= 0 && logTitleIndex < summaryRedirectIndex);
  assert.match(script, /run_safely "Node.js regression tests" node --test --test-reporter=tap/);
  assert.doesNotMatch(script, /cat\s+["']?\$LOG_FILE|tee\s+["']?\$LOG_FILE|upload-artifact/);
});
