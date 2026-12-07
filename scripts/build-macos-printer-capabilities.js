'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

if (process.platform !== 'darwin') {
  throw new Error('Build the Brightdesk Pages macOS printer helper on a macOS host.');
}

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src', 'native', 'macos', 'printer-capabilities.c');
const outputDirectory = path.join(root, 'release', 'native', 'macos');
const output = path.join(outputDirectory, 'brightdesk-printer-capabilities');

if (!fs.existsSync(source)) throw new Error('The macOS printer capability source file is missing.');
fs.mkdirSync(outputDirectory, { recursive: true });

const args = [
  '--sdk', 'macosx', 'clang',
  '-std=c11', '-O2', '-Wall', '-Wextra',
  '-arch', 'arm64', '-arch', 'x86_64',
  '-mmacosx-version-min=12.0',
  source, '-lcups', '-o', output
];
const result = spawnSync('xcrun', args, { cwd: root, stdio: 'inherit', shell: false });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error('The universal macOS printer capability helper build failed.');
fs.chmodSync(output, 0o755);
process.stdout.write('Built the universal Brightdesk Pages printer capability helper.\n');
