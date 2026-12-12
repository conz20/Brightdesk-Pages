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
const buildPlatform = process.env.BRIGHTDESK_BUILD_PLATFORM;
const nativeHelperResources = [];
if (appId === 'pages' && buildPlatform === 'win') {
  nativeHelperResources.push({
    from: path.join('src', 'native', 'windows', 'printer-capabilities.ps1'),
    to: path.join('native', 'windows', 'printer-capabilities.ps1')
  });
}
if (appId === 'pages' && buildPlatform === 'mac') {
  nativeHelperResources.push({
    from: path.join('release', 'native', 'macos', 'brightdesk-printer-capabilities'),
    to: path.join('native', 'macos', 'brightdesk-printer-capabilities')
  });
}

const pagesDocumentAssociations = [
  {
    ext: 'docx',
    name: 'Word document',
    description: 'Microsoft Word document',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  { ext: 'txt', name: 'Plain text document', description: 'Plain text document', mimeType: 'text/plain' },
  { ext: 'md', name: 'Markdown document', description: 'Markdown text document', mimeType: 'text/markdown' },
  { ext: 'html', name: 'HTML document', description: 'HTML document', mimeType: 'text/html' },
  { ext: 'bdesk', name: 'Brightdesk Pages project', description: 'Brightdesk project containing a Pages document', mimeType: 'application/vnd.brightdesk.project+json' }
];
const macPagesFileAssociations = pagesDocumentAssociations.map(({ ext, name }) => ({
  ext,
  name,
  role: 'Editor',
  rank: 'Alternate'
}));
const linuxPagesFileAssociations = pagesDocumentAssociations.map(({ ext, name, description, mimeType }) => ({
  ext,
  name,
  description,
  mimeType
}));

module.exports = {
  appId: `org.brightdesk.${appId}`,
  productName: 'Brightdesk ' + appName,
  extraMetadata: { brightdeskAppId: appId, productName: 'Brightdesk ' + appName, desktopName: `org.brightdesk.${appId}.desktop` },
  asar: true,
  files: ['src/**/*', '!src/native/**', 'package.json', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'TERMS_AND_CONDITIONS.txt'],
  extraResources: nativeHelperResources,
  directories: { output: path.join('release', 'apps', appId) },
  publish: [],
  win: {
    target: ['nsis'],
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}'
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    license: 'TERMS_AND_CONDITIONS.txt',
    ...(appId === 'pages' ? {
      perMachine: false,
      allowElevation: false,
      include: path.join(__dirname, 'build', 'pages-file-associations.nsh')
    } : {})
  },
  mac: {
    target: ['dmg', 'pkg', 'zip'],
    category: 'public.app-category.productivity',
    artifactName: 'Brightdesk-' + appSlug + '-${version}-${arch}.${ext}',
    ...(appId === 'pages' ? { fileAssociations: macPagesFileAssociations } : {})
  },
  pkg: {
    license: 'TERMS_AND_CONDITIONS.txt',
    welcome: 'installer/mac-welcome.txt',
    conclusion: 'installer/mac-conclusion.txt',
    installLocation: '/Applications'
  },
  linux: {
    syncDesktopName: true,
    target: ['AppImage', 'deb'],
    category: 'Office',
    artifactName: 'brightdesk-' + appSlug.toLowerCase() + '-${version}-${arch}.${ext}',
    ...(appId === 'pages' ? { fileAssociations: linuxPagesFileAssociations } : {})
  }
};
