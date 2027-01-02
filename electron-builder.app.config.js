'use strict';

const path = require('node:path');

const appId = process.env.BRIGHTDESK_APP_ID;
const appNames = {
  pages: 'Pages',
  sheets: 'Sheets',
  slides: 'Decks',
  notes: 'Notes',
  database: 'Database',
  forms: 'Forms',
  lists: 'Lists',
  planner: 'Planner',
  todo: 'To Do',
  loop: 'Workspace'
};
const appSlugs = {
  pages: 'Pages',
  sheets: 'Sheets',
  slides: 'Decks',
  notes: 'Notes',
  database: 'Database',
  forms: 'Forms',
  lists: 'Lists',
  planner: 'Planner',
  todo: 'To-Do',
  loop: 'Workspace'
};

if (!appNames[appId]) {
  throw new Error('Set BRIGHTDESK_APP_ID to one of: pages, sheets, slides, notes, database, forms, lists, planner, todo, loop.');
}

const appName = appNames[appId];
const appSlug = appSlugs[appId];
const hasAppleCertificate = Boolean(process.env.CSC_LINK || process.env.CSC_NAME);

// Pages offers to open these. It does not become the program for files that already have one.
const pagesFileTypes = [
  { ext: 'docx', name: 'Word document', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  { ext: 'doc', name: 'Word 97-2003 document', mimeType: 'application/msword' },
  { ext: 'txt', name: 'Text document', mimeType: 'text/plain' },
  { ext: 'md', name: 'Markdown document', mimeType: 'text/markdown' },
  { ext: 'tex', name: 'LaTeX document', mimeType: 'text/x-tex' },
  { ext: 'html', name: 'HTML document', mimeType: 'text/html' },
  { ext: 'bdesk', name: 'Brightdesk project', mimeType: 'application/x-brightdesk-project' }
];

// The macOS install window and the details for Linux software centres belong to Pages only.
const macWindow = appId === 'pages' ? require('./installer/mac-window/layout') : null;
const storeDetails = `org.brightdesk.${appId}.metainfo.xml`;

module.exports = {
  // Shows the Mac installer's end screen in the person's own language (see the script).
  artifactBuildCompleted: require('./scripts/mac-installer-languages.js').artifactBuildCompleted,
  appId: `org.brightdesk.${appId}`,
  productName: 'Brightdesk ' + appName,
  extraMetadata: { brightdeskAppId: appId, productName: 'Brightdesk ' + appName, desktopName: `org.brightdesk.${appId}.desktop` },
  asar: true,
  files: ['src/**/*', 'vendor/wordcraft-core/assets/fonts/*.ttf', 'vendor/wordcraft-core/assets/fonts/OFL-*.txt', 'vendor/brightdesk-fonts/assets/fonts/*.ttf', 'vendor/brightdesk-fonts/licenses/OFL-*.txt', 'package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'TERMS_AND_CONDITIONS.txt', 'vendor/wordcraft-core/LICENSE-APACHE', 'vendor/wordcraft-core/LICENSE-MIT', 'vendor/wordcraft-core/NOTICE', 'vendor/wordcraft-core/ATTRIBUTION.md'],
  beforePack: async () => {
    if (appId === 'pages') await require('./scripts/prepare-speech-model').prepareSpeechModel();
    const { prepareNativeHost } = require('@brightdesk/voice/prepare-native-host');
    const voiceRuntimeDirectory = path.resolve(__dirname, 'release/voice-native-host');
    await prepareNativeHost({ destinationDirectory: voiceRuntimeDirectory });
    require('./scripts/verify-native-voice-runtime').verifyNativeVoiceRuntime({
      directory: voiceRuntimeDirectory,
      platform: process.platform
    });
  },
  extraResources: [
    ...(appId === 'pages' ? [
      { from: 'release/document-engine', to: 'document-engine', filter: ['**/*'] },
      { from: 'release/speech-model', to: 'speech-model', filter: ['**/*'] }
    ] : []),
    { from: 'release/voice-native-host', to: 'native-host', filter: ['**/*'] }
  ],
  directories: { output: path.join('release', 'apps', appId) },
  publish: [],
  win: {
    icon: 'installer/icons/icon.ico',
    target: ['nsis'],
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}'
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    menuCategory: 'Brightdesk',
    shortcutName: 'Brightdesk ' + appName,
    license: 'TERMS_AND_CONDITIONS.txt',
    ...(appId === 'pages' ? { include: 'installer/pages-file-types.nsh' } : {})
  },
  mac: {
    // Until there is an Apple certificate, the product signs itself. With only the signature Electron came with,
    // macOS cannot remember that the person allowed the microphone, and asks again and again.
    // What is in Resources keeps its own signature: the voice files are checked against fixed checksums.
    ...(hasAppleCertificate ? {} : { identity: '-', hardenedRuntime: false, signIgnore: ['\\.app/Contents/Resources/'] }),
    x64ArchFiles: 'Contents/Resources/native-host/dictation/**',
    ...(appId === 'pages' ? {
      fileAssociations: pagesFileTypes.map(({ ext, name }) => ({ ext, name, role: 'Editor', rank: ext === 'bdesk' ? 'Default' : 'Alternate' }))
    } : {}),
    icon: 'installer/icons/icon.icns',
    target: ['dmg', 'pkg', 'zip'],
    category: 'public.app-category.productivity',
    entitlements: 'installer/entitlements.mac.plist',
    entitlementsInherit: 'installer/entitlements.mac.plist',
    extendInfo: { NSMicrophoneUsageDescription: 'Brightdesk Pages accesses the microphone only after you explicitly start dictation or local voice conversion.' },
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}'
  },
  dmg: {
    license: 'TERMS_AND_CONDITIONS.txt',
    ...(macWindow
      ? {
          // The sharper background@2x.png beside it is found by itself.
          background: 'installer/mac-window/background.png',
          iconSize: macWindow.iconSize,
          contents: [{ ...macWindow.program }, { ...macWindow.applications, type: 'link', path: '/Applications' }]
        }
      : {})
  },
  pkg: {
    license: 'TERMS_AND_CONDITIONS.txt',
    welcome: 'installer/mac-welcome.txt',
    conclusion: 'installer/mac-conclusion.txt',
    installLocation: '/Applications',
    // Otherwise macOS may put it over a copy it finds elsewhere, such as in Downloads, and leave Applications empty.
    isRelocatable: false
  },
  deb: {
    ...(macWindow ? { fpm: [`${path.join(__dirname, 'installer/linux', storeDetails)}=/usr/share/metainfo/${storeDetails}`] } : {})
  },
  linux: {
    ...(appId === 'pages' ? { fileAssociations: pagesFileTypes } : {}),
    icon: 'installer/icons/linux',
    syncDesktopName: true,
    syncDesktopName: true,
    target: ['AppImage', 'deb'],
    category: 'Office',
    artifactName: 'brightdesk-' + appSlug.toLowerCase() + '-${version}-${arch}.${ext}'
  }
};
