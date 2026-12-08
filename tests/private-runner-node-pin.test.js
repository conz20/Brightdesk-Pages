'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const runner = fs.readFileSync(
  path.join(root, 'scripts', 'brightdesk-private-runner', 'run-private-project-check.sh'),
  'utf8'
);

test('private runner accepts an exact product-pinned Node.js version instead of hardcoding Node 24', () => {
  assert.match(runner, /\^\\d\+\\\.\\d\+\\\.\\d\+\$/);
  assert.doesNotMatch(runner, /\^24\\\./);
  assert.match(runner, /process\.versions\.node !== expected/);
});

test('private maintenance workflow still enforces the portfolio Node.js 26.14.0 pin before the runner', () => {
  const workflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-private-maintenance.yml'),
    'utf8'
  );
  assert.match(workflow, /\^26\\\.14\\\.0\$/);
  assert.match(workflow, /The product must declare Node\.js 26\.14\.0 exactly/);
});

test('private foundation checks respect each repository exact Node.js manifest pin', () => {
  const workflow = fs.readFileSync(
    path.join(root, '.github', 'workflows', 'brightdesk-private-maintenance.yml'),
    'utf8'
  );
  const foundationJob = workflow
    .split(/\n  daily-private-foundation-tests:\n/)[1]
    ?.split(/\n  weekly-private-installer-builds:\n/)[0];

  assert.ok(foundationJob, 'private foundation validation job must exist');
  assert.ok(
    foundationJob.includes('[[ ! "$node_version" =~ ^[0-9]+\\.[0-9]+\\.[0-9]+$ ]]'),
    'foundation validation must accept the exact three-part Node.js version declared by each project'
  );
  assert.match(foundationJob, /node-version: \$\{\{ steps\.node-version\.outputs\.value \}\}/);
});
