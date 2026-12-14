'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const PLANS = Object.freeze({
  win: { host: 'win32', targets: ['x86_64-pc-windows-msvc'], directory: 'windows-x64', binary: 'brightdesk-document-engine.exe' },
  mac: { host: 'darwin', targets: ['aarch64-apple-darwin', 'x86_64-apple-darwin'], directory: 'macos-universal', binary: 'brightdesk-document-engine' },
  linux: { host: 'linux', targets: ['x86_64-unknown-linux-gnu'], directory: 'linux-x64', binary: 'brightdesk-document-engine' }
});

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: options.env,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' failed with exit code ' + String(result.status ?? 1));
  }
}

function getBuildPlan(platform) {
  const plan = PLANS[platform];
  if (!plan) throw new Error('Choose win, mac or linux.');
  return plan;
}

function ensureNativeExecutable(filePath, platform, chmod = fs.chmodSync) {
  if (platform !== 'win') chmod(filePath, 0o755);
}

function buildDocumentEngine(platform, rootDir = path.resolve(__dirname, '..')) {
  const plan = getBuildPlan(platform);
  if (process.platform !== plan.host) {
    throw new Error('Build the native document engine on its matching ' + platform + ' runner.');
  }

  const workspace = path.join(rootDir, 'vendor', 'wordcraft-core');
  const manifest = path.join(workspace, 'Cargo.toml');
  const env = {
    ...process.env,
    CRAFT_I18N_DIR: path.join(workspace, 'craft-i18n'),
    CRAFT_PROOF_EMBED: 'all',
    CRAFT_I18N_REQUIRED: '1',
    CARGO_TERM_COLOR: 'always'
  };

  for (const target of plan.targets) {
    run('rustup', ['target', 'add', target], { cwd: rootDir, env });
    run('cargo', [
      'build',
      '--manifest-path', manifest,
      '--package', 'brightdesk-document-engine',
      '--bin', 'brightdesk-document-engine',
      '--release',
      '--locked',
      '--target', target
    ], { cwd: rootDir, env });
  }

  const targetBinary = target => path.join(workspace, 'target', target, 'release', plan.binary);
  const destinationDirectory = path.join(rootDir, 'release', 'document-engine', plan.directory);
  fs.mkdirSync(destinationDirectory, { recursive: true });
  const destination = path.join(destinationDirectory, plan.binary);

  if (platform === 'mac') {
    run('lipo', ['-create', targetBinary(plan.targets[0]), targetBinary(plan.targets[1]), '-output', destination], { cwd: rootDir, env });
    run('lipo', ['-info', destination], { cwd: rootDir, env });
  } else {
    fs.copyFileSync(targetBinary(plan.targets[0]), destination);
  }
  ensureNativeExecutable(destination, platform);
  const info = fs.statSync(destination);
  if (!info.isFile() || info.size < 1024) {
    throw new Error('The Brightdesk document-engine binary was not produced correctly.');
  }
  process.stdout.write('Built Brightdesk document engine: ' + destination + '\n');
  return destination;
}

if (require.main === module) {
  const platform = process.argv[2];
  try {
    buildDocumentEngine(platform);
  } catch (error) {
    process.stderr.write('Document-engine build failed: ' + error.message + '\n');
    process.exit(1);
  }
}

module.exports = { PLANS, buildDocumentEngine, getBuildPlan, ensureNativeExecutable };
