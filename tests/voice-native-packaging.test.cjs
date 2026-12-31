'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  EXPECTED_ONEDNN_REVISION,
  EXPECTED_RUNTIME_REVISION,
  verifyDictationPack, verifyNativeVoiceRuntime
} = require('../scripts/verify-native-voice-runtime');

function makeRuntime(platform = 'linux', extraFiles = []) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brightdesk-pages-voice-'));
  const executable = platform === 'win32' ? 'brightdesk-voice-native-host.exe' : 'brightdesk-voice-native-host';
  const library = platform === 'win32' ? 'dnnl.dll' : platform === 'darwin' ? 'libdnnl.3.dylib' : 'libdnnl.so.3';
  const rows = [
    [executable, 'native host binary'],
    [library, 'oneDNN CPU runtime'],
    ['LICENSE-ONEDNN.txt', 'Apache License 2.0'],
    ['THIRD-PARTY-PROGRAMS-ONEDNN.txt', 'oneDNN notices'],
    ...extraFiles
  ].map(([name, data]) => {
    fs.writeFileSync(path.join(directory, name), data);
    return { name, sha256: crypto.createHash('sha256').update(data).digest('hex') };
  });
  fs.writeFileSync(path.join(directory, 'voice-runtime-manifest.json'), JSON.stringify({
    version: 1, runtimeRevision: EXPECTED_RUNTIME_REVISION,
    oneDNNRevision: EXPECTED_ONEDNN_REVISION, platform,
    arch: platform === 'darwin' ? 'universal2' : 'x64', files: rows
  }));
  return directory;
}

test('accepts complete Windows, macOS and Linux native runtime resource sets', () => {
  for (const platform of ['win32', 'darwin', 'linux']) {
    const directory = makeRuntime(platform);
    try {
      const result = verifyNativeVoiceRuntime({ directory, platform });
      assert.equal(result.fileCount, 4);
      assert.equal(result.oneDNNRevision, EXPECTED_ONEDNN_REVISION);
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  }
});

test('rejects a modified oneDNN runtime library', () => {
  const directory = makeRuntime('linux');
  try {
    fs.appendFileSync(path.join(directory, 'libdnnl.so.3'), 'modified');
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /SHA-256/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('rejects bundled voice model weights', () => {
  const directory = makeRuntime('linux', [['included.vfrm', 'model weights']]);
  try {
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /Model weights must not be bundled/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('rejects a runtime built from a different RVC revision', () => {
  const directory = makeRuntime('linux');
  try {
    const manifestPath = path.join(directory, 'voice-runtime-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.runtimeRevision = '0'.repeat(40);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.throws(() => verifyNativeVoiceRuntime({ directory, platform: 'linux' }), /does not match the pinned build/);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('the packaged runtime must carry the Brightdesk Voice dictation pack',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bd-pack-'));try{assert.throws(()=>verifyDictationPack({directory:dir}),/missing its runtime folder/);fs.mkdirSync(path.join(dir,'dictation','runtime'),{recursive:true});fs.mkdirSync(path.join(dir,'dictation','model'));assert.throws(()=>verifyDictationPack({directory:dir}),/runtime folder is empty/);fs.writeFileSync(path.join(dir,'dictation','runtime','libmoonshine.so'),'x');assert.throws(()=>verifyDictationPack({directory:dir}),/model folder is empty/);fs.writeFileSync(path.join(dir,'dictation','model','encoder_model.ort'),'x');assert.equal(verifyDictationPack({directory:dir}).directory,path.join(dir,'dictation'));assert.throws(()=>verifyDictationPack({directory:'relative'}),/absolute/);}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('CI checks the packaged dictation pack on every platform',()=>{assert.match(fs.readFileSync(path.join(__dirname,'..','.github','workflows','desktop-installers.yml'),'utf8'),/verify\-native\-voice\-runtime\.js\ "release\/apps\/pages\/\$\{\{\ matrix\.resources_dir\ \}\}\/native\-host"\ \-\-dictation/);});

test('the universal Mac build accepts the Apple Silicon only Voice dictation runtime',()=>{
  const configs=['electron-builder.app.config.js','package.json'];
  for(const config of configs){
    assert.ok(fs.readFileSync(path.join(__dirname,'..',config),'utf8').includes("Contents/Resources/native-host/dictation/**"),config);
  }
});
