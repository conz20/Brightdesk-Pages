'use strict';

// Runs the real check script on small made-up projects. npm, cargo and sudo only write down what they are asked.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'brightdesk-private-runner', 'run-private-project-check.sh');
const voice = { '@brightdesk/voice': '1.0.0' };
const packages = 'sudo apt-get install --yes --no-install-recommends pkg-config libasound2-dev cmake ninja-build';

function check({ scripts = {}, dependencies = {}, rust = true, system = 'Linux', mode = ['test'], failing = '' }) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-check-'));
  try {
    const project = path.join(folder, 'project');
    const tools = path.join(folder, 'tools');
    fs.mkdirSync(path.join(project, 'rust'), { recursive: true });
    fs.mkdirSync(tools);
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ engines: { node: process.versions.node }, scripts, dependencies }));
    fs.writeFileSync(path.join(project, 'package-lock.json'), '{}');
    if (rust) fs.writeFileSync(path.join(project, 'rust', 'Cargo.toml'), '');
    const list = path.join(folder, 'asked.txt');
    for (const tool of ['npm', 'cargo', 'sudo']) {
      fs.writeFileSync(path.join(tools, tool), `#!/bin/sh\necho "${tool} $*" >> "${list}"\n[ "${tool} $*" != "${failing}" ]\n`, { mode: 0o755 });
    }
    const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, ...rest } = process.env;
    const [name, ...more] = mode;
    const { status, stdout } = spawnSync('bash', [script, name, project, 'Made-up', ...more], {
      encoding: 'utf8',
      env: { ...rest, PATH: `${tools}${path.delimiter}${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}`, RUNNER_TEMP: folder, RUNNER_OS: system }
    });
    return { status, stdout, asked: fs.readFileSync(list, 'utf8').trim().split('\n') };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
const onlyWithBash = { skip: process.platform === 'win32' };

test('a product with a Rust engine is built with its own step name', onlyWithBash, () => {
  const { status, asked } = check({ scripts: { 'rust:build': 'x' }, dependencies: voice });
  assert.equal(status, 0);
  assert.ok(asked.includes('npm run rust:build'));
  assert.ok(!asked.includes('npm run native:build'));
  assert.ok(!asked.some(line => line.startsWith('sudo')), 'its Rust engine needs no voice packages');
  assert.ok(asked.indexOf('npm run rust:build') < asked.indexOf('npm test -- --test-reporter=tap'));
});

test('the Suite gets the voice packages before its build, on Linux only', onlyWithBash, () => {
  const suite = { scripts: { 'native:build': 'x' }, dependencies: voice };
  const { status, asked } = check(suite);
  assert.equal(status, 0);
  assert.ok(asked.includes(packages));
  assert.ok(asked.indexOf(packages) < asked.indexOf('npm run native:build'));
  assert.ok(!check({ ...suite, system: 'macOS' }).asked.some(line => line.startsWith('sudo')));
});

test('a product without Rust is not asked to build it', onlyWithBash, () => {
  const { status, asked } = check({ rust: false, dependencies: voice });
  assert.equal(status, 0);
  assert.ok(!asked.some(line => /:build|sudo|cargo/.test(line)));
});

test('an installer gets the voice packages first, when it holds the voice helper', onlyWithBash, () => {
  const installer = { rust: false, mode: ['build', 'linux', 'verify:linux'] };
  const { status, asked } = check({ ...installer, dependencies: voice });
  assert.equal(status, 0);
  assert.ok(asked.includes(packages));
  assert.ok(asked.indexOf(packages) < asked.indexOf('npm run dist:linux'));
  assert.ok(!check(installer).asked.some(line => line.startsWith('sudo')));
});

test('a build that fails still fails the check and says at which step', onlyWithBash, () => {
  const { status, stdout, asked } = check({ scripts: { 'rust:build': 'x' }, failing: 'npm run rust:build' });
  assert.equal(status, 1);
  assert.match(stdout, /failed at Rust Node-API addon build on Linux/);
  assert.ok(!asked.includes('npm test -- --test-reporter=tap'));
});
