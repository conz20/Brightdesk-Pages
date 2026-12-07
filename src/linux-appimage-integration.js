'use strict';

const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const DESKTOP_MARKER = 'X-Brightdesk-Managed=org.brightdesk.pages';
const ICON_MARKER = '<!-- Brightdesk Pages local AppImage integration icon -->';
const APPIMAGE_MIME_TYPES = Object.freeze([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/html',
  'application/vnd.brightdesk.project+json'
]);

function getAppImageIntegrationPaths(homeDir = os.homedir()) {
  const home = path.resolve(homeDir);
  return {
    applicationsDirectory: path.join(home, '.local', 'share', 'applications'),
    iconsDirectory: path.join(home, '.local', 'share', 'icons', 'hicolor', 'scalable', 'apps'),
    desktopEntryPath: path.join(home, '.local', 'share', 'applications', 'org.brightdesk.pages.desktop'),
    iconPath: path.join(home, '.local', 'share', 'icons', 'hicolor', 'scalable', 'apps', 'org.brightdesk.pages.svg')
  };
}

async function readOptionalText(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function validateAppImagePath(candidate) {
  if (
    typeof candidate !== 'string' ||
    !candidate ||
    candidate.length > 4096 ||
    /[\u0000-\u001F\u007F]/.test(candidate)
  ) {
    throw new Error('The AppImage path is not valid.');
  }

  let resolved;
  try {
    resolved = await fs.realpath(path.resolve(candidate));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      throw new Error('The AppImage could not be found. Keep the AppImage in its current location or choose it again by launching it.');
    }
    throw error;
  }

  const stat = await fs.stat(resolved);
  if (!stat.isFile()) throw new Error('The AppImage path must point to a file.');
  try {
    await fs.access(resolved, constants.X_OK);
  } catch {
    throw new Error('The AppImage must be an executable file.');
  }
  return resolved;
}

function quoteDesktopExecArgument(value) {
  const slash = String.fromCharCode(92);
  const quote = String.fromCharCode(34);
  const backtick = String.fromCharCode(96);
  let escaped = String(value);
  escaped = escaped.split(slash).join(slash + slash);
  escaped = escaped.split(quote).join(slash + quote);
  escaped = escaped.split('$').join(slash + '$');
  escaped = escaped.split(backtick).join(slash + backtick);
  escaped = escaped.split('%').join('%%');
  return quote + escaped + quote;
}

function createDesktopEntry(appImagePath) {
  const executable = quoteDesktopExecArgument(appImagePath);
  return [
    '[Desktop Entry]',
    'Version=1.0',
    'Type=Application',
    'Name=Brightdesk Pages',
    'GenericName=Word Processor',
    'Comment=Write and edit documents on this device',
    'Exec=' + executable + ' %F',
    'TryExec=' + executable,
    'Icon=org.brightdesk.pages',
    'Terminal=false',
    'Categories=Office;WordProcessor;',
    'MimeType=' + APPIMAGE_MIME_TYPES.join(';') + ';',
    DESKTOP_MARKER,
    ''
  ].join(String.fromCharCode(10));
}

function addIconMarker(iconSvg) {
  if (typeof iconSvg !== 'string' || !iconSvg.includes('<svg')) {
    throw new Error('The Brightdesk Pages application icon is not a valid SVG resource.');
  }
  if (iconSvg.includes(ICON_MARKER)) return iconSvg;
  const declarationEnd = iconSvg.startsWith('<?xml') ? iconSvg.indexOf('?>') + 2 : 0;
  if (declarationEnd === 1) throw new Error('The Brightdesk Pages SVG declaration is invalid.');
  const prefix = declarationEnd > 0 ? iconSvg.slice(0, declarationEnd) + String.fromCharCode(10) : '';
  const body = declarationEnd > 0 ? iconSvg.slice(declarationEnd).replace(/^\s+/, '') : iconSvg;
  return prefix + ICON_MARKER + String.fromCharCode(10) + body;
}

async function assertManagedOrMissing(filePath, marker) {
  const current = await readOptionalText(filePath);
  if (current !== null && !current.includes(marker)) {
    throw new Error('A desktop integration file already exists and is not managed by Brightdesk Pages: ' + filePath);
  }
  return current;
}

async function writeAtomically(filePath, content) {
  const temporaryPath = filePath + '.' + process.pid + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    await fs.writeFile(temporaryPath, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

function refreshDesktopDatabase(applicationsDirectory) {
  return new Promise(resolve => {
    execFile(
      'update-desktop-database',
      [applicationsDirectory],
      { timeout: 5000, windowsHide: true },
      error => resolve(!error)
    );
  });
}

async function getAppImageIntegrationStatus({ appImagePath, homeDir = os.homedir() } = {}) {
  if (!appImagePath) {
    return { available: false, integrated: false, needsUpdate: false, reason: 'Desktop integration is available when Pages is running from an AppImage.' };
  }

  let resolvedAppImagePath;
  try {
    resolvedAppImagePath = await validateAppImagePath(appImagePath);
  } catch (error) {
    return { available: false, integrated: false, needsUpdate: false, reason: error.message };
  }

  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  const desktopManaged = desktop !== null && desktop.includes(DESKTOP_MARKER);
  const iconManaged = icon !== null && icon.includes(ICON_MARKER);
  const desktopConflict = desktop !== null && !desktopManaged;
  const iconConflict = icon !== null && !iconManaged;
  const conflict = desktopConflict || iconConflict;
  const expectedExec = 'Exec=' + quoteDesktopExecArgument(resolvedAppImagePath) + ' %F';

  return {
    available: true,
    integrated: desktopManaged && iconManaged,
    needsUpdate: desktopManaged && (!desktop.includes(expectedExec) || !iconManaged),
    conflict,
    reason: conflict ? 'A desktop integration file already exists and is not managed by Brightdesk Pages.' : null,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath
  };
}

async function integrateAppImage({
  appImagePath,
  homeDir = os.homedir(),
  iconSvg,
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const resolvedAppImagePath = await validateAppImagePath(appImagePath);
  const paths = getAppImageIntegrationPaths(homeDir);
  const managedIcon = addIconMarker(iconSvg);
  await fs.mkdir(paths.applicationsDirectory, { recursive: true, mode: 0o700 });
  await fs.mkdir(paths.iconsDirectory, { recursive: true, mode: 0o700 });

  await Promise.all([
    assertManagedOrMissing(paths.desktopEntryPath, DESKTOP_MARKER),
    assertManagedOrMissing(paths.iconPath, ICON_MARKER)
  ]);

  await writeAtomically(paths.iconPath, managedIcon);
  await writeAtomically(paths.desktopEntryPath, createDesktopEntry(resolvedAppImagePath));
  const databaseRefreshed = await refresh(paths.applicationsDirectory).catch(() => false);

  return {
    integrated: true,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath,
    databaseRefreshed
  };
}

async function removeAppImageIntegration({
  homeDir = os.homedir(),
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  if (desktop !== null && !desktop.includes(DESKTOP_MARKER)) {
    throw new Error('The desktop entry is not managed by Brightdesk Pages and was left unchanged.');
  }

  let desktopRemoved = false;
  let iconRemoved = false;
  if (desktop !== null) {
    await fs.unlink(paths.desktopEntryPath);
    desktopRemoved = true;
  }
  if (icon !== null && icon.includes(ICON_MARKER)) {
    await fs.unlink(paths.iconPath);
    iconRemoved = true;
  }
  const databaseRefreshed = desktopRemoved
    ? await refresh(paths.applicationsDirectory).catch(() => false)
    : false;

  return {
    removed: desktopRemoved || iconRemoved,
    desktopRemoved,
    iconRemoved,
    databaseRefreshed
  };
}

module.exports = {
  APPIMAGE_MIME_TYPES,
  getAppImageIntegrationPaths,
  getAppImageIntegrationStatus,
  integrateAppImage,
  removeAppImageIntegration
};
).join(slash + '
  return '"' + escaped + '"';
}

function createDesktopEntry(appImagePath) {
  const executable = quoteDesktopExecArgument(appImagePath);
  return [
    '[Desktop Entry]',
    'Version=1.0',
    'Type=Application',
    'Name=Brightdesk Pages',
    'GenericName=Word Processor',
    'Comment=Write and edit documents on this device',
    'Exec=' + executable + ' %F',
    'TryExec=' + executable,
    'Icon=org.brightdesk.pages',
    'Terminal=false',
    'Categories=Office;WordProcessor;',
    'MimeType=' + APPIMAGE_MIME_TYPES.join(';') + ';',
    DESKTOP_MARKER,
    ''
  ].join(String.fromCharCode(10));
}

function addIconMarker(iconSvg) {
  if (typeof iconSvg !== 'string' || !iconSvg.includes('<svg')) {
    throw new Error('The Brightdesk Pages application icon is not a valid SVG resource.');
  }
  if (iconSvg.includes(ICON_MARKER)) return iconSvg;
  const declarationEnd = iconSvg.startsWith('<?xml') ? iconSvg.indexOf('?>') + 2 : 0;
  if (declarationEnd === 1) throw new Error('The Brightdesk Pages SVG declaration is invalid.');
  const prefix = declarationEnd > 0 ? iconSvg.slice(0, declarationEnd) + String.fromCharCode(10) : '';
  const body = declarationEnd > 0 ? iconSvg.slice(declarationEnd).replace(/^\s+/, '') : iconSvg;
  return prefix + ICON_MARKER + String.fromCharCode(10) + body;
}

async function assertManagedOrMissing(filePath, marker) {
  const current = await readOptionalText(filePath);
  if (current !== null && !current.includes(marker)) {
    throw new Error('A desktop integration file already exists and is not managed by Brightdesk Pages: ' + filePath);
  }
  return current;
}

async function writeAtomically(filePath, content) {
  const temporaryPath = filePath + '.' + process.pid + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    await fs.writeFile(temporaryPath, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

function refreshDesktopDatabase(applicationsDirectory) {
  return new Promise(resolve => {
    execFile(
      'update-desktop-database',
      [applicationsDirectory],
      { timeout: 5000, windowsHide: true },
      error => resolve(!error)
    );
  });
}

async function getAppImageIntegrationStatus({ appImagePath, homeDir = os.homedir() } = {}) {
  if (!appImagePath) {
    return { available: false, integrated: false, needsUpdate: false, reason: 'Desktop integration is available when Pages is running from an AppImage.' };
  }

  let resolvedAppImagePath;
  try {
    resolvedAppImagePath = await validateAppImagePath(appImagePath);
  } catch (error) {
    return { available: false, integrated: false, needsUpdate: false, reason: error.message };
  }

  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  const desktopManaged = desktop !== null && desktop.includes(DESKTOP_MARKER);
  const iconManaged = icon !== null && icon.includes(ICON_MARKER);
  const desktopConflict = desktop !== null && !desktopManaged;
  const iconConflict = icon !== null && !iconManaged;
  const conflict = desktopConflict || iconConflict;
  const expectedExec = 'Exec=' + quoteDesktopExecArgument(resolvedAppImagePath) + ' %F';

  return {
    available: true,
    integrated: desktopManaged && iconManaged,
    needsUpdate: desktopManaged && (!desktop.includes(expectedExec) || !iconManaged),
    conflict,
    reason: conflict ? 'A desktop integration file already exists and is not managed by Brightdesk Pages.' : null,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath
  };
}

async function integrateAppImage({
  appImagePath,
  homeDir = os.homedir(),
  iconSvg,
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const resolvedAppImagePath = await validateAppImagePath(appImagePath);
  const paths = getAppImageIntegrationPaths(homeDir);
  const managedIcon = addIconMarker(iconSvg);
  await fs.mkdir(paths.applicationsDirectory, { recursive: true, mode: 0o700 });
  await fs.mkdir(paths.iconsDirectory, { recursive: true, mode: 0o700 });

  await Promise.all([
    assertManagedOrMissing(paths.desktopEntryPath, DESKTOP_MARKER),
    assertManagedOrMissing(paths.iconPath, ICON_MARKER)
  ]);

  await writeAtomically(paths.iconPath, managedIcon);
  await writeAtomically(paths.desktopEntryPath, createDesktopEntry(resolvedAppImagePath));
  const databaseRefreshed = await refresh(paths.applicationsDirectory).catch(() => false);

  return {
    integrated: true,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath,
    databaseRefreshed
  };
}

async function removeAppImageIntegration({
  homeDir = os.homedir(),
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  if (desktop !== null && !desktop.includes(DESKTOP_MARKER)) {
    throw new Error('The desktop entry is not managed by Brightdesk Pages and was left unchanged.');
  }

  let desktopRemoved = false;
  let iconRemoved = false;
  if (desktop !== null) {
    await fs.unlink(paths.desktopEntryPath);
    desktopRemoved = true;
  }
  if (icon !== null && icon.includes(ICON_MARKER)) {
    await fs.unlink(paths.iconPath);
    iconRemoved = true;
  }
  const databaseRefreshed = desktopRemoved
    ? await refresh(paths.applicationsDirectory).catch(() => false)
    : false;

  return {
    removed: desktopRemoved || iconRemoved,
    desktopRemoved,
    iconRemoved,
    databaseRefreshed
  };
}

module.exports = {
  APPIMAGE_MIME_TYPES,
  getAppImageIntegrationPaths,
  getAppImageIntegrationStatus,
  integrateAppImage,
  removeAppImageIntegration
};
)
    .split(backtick).join(slash + backtick)
    .split('%').join('%%');
  return '"' + escaped + '"';
}

function createDesktopEntry(appImagePath) {
  const executable = quoteDesktopExecArgument(appImagePath);
  return [
    '[Desktop Entry]',
    'Version=1.0',
    'Type=Application',
    'Name=Brightdesk Pages',
    'GenericName=Word Processor',
    'Comment=Write and edit documents on this device',
    'Exec=' + executable + ' %F',
    'TryExec=' + executable,
    'Icon=org.brightdesk.pages',
    'Terminal=false',
    'Categories=Office;WordProcessor;',
    'MimeType=' + APPIMAGE_MIME_TYPES.join(';') + ';',
    DESKTOP_MARKER,
    ''
  ].join(String.fromCharCode(10));
}

function addIconMarker(iconSvg) {
  if (typeof iconSvg !== 'string' || !iconSvg.includes('<svg')) {
    throw new Error('The Brightdesk Pages application icon is not a valid SVG resource.');
  }
  if (iconSvg.includes(ICON_MARKER)) return iconSvg;
  const declarationEnd = iconSvg.startsWith('<?xml') ? iconSvg.indexOf('?>') + 2 : 0;
  if (declarationEnd === 1) throw new Error('The Brightdesk Pages SVG declaration is invalid.');
  const prefix = declarationEnd > 0 ? iconSvg.slice(0, declarationEnd) + String.fromCharCode(10) : '';
  const body = declarationEnd > 0 ? iconSvg.slice(declarationEnd).replace(/^\s+/, '') : iconSvg;
  return prefix + ICON_MARKER + String.fromCharCode(10) + body;
}

async function assertManagedOrMissing(filePath, marker) {
  const current = await readOptionalText(filePath);
  if (current !== null && !current.includes(marker)) {
    throw new Error('A desktop integration file already exists and is not managed by Brightdesk Pages: ' + filePath);
  }
  return current;
}

async function writeAtomically(filePath, content) {
  const temporaryPath = filePath + '.' + process.pid + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    await fs.writeFile(temporaryPath, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

function refreshDesktopDatabase(applicationsDirectory) {
  return new Promise(resolve => {
    execFile(
      'update-desktop-database',
      [applicationsDirectory],
      { timeout: 5000, windowsHide: true },
      error => resolve(!error)
    );
  });
}

async function getAppImageIntegrationStatus({ appImagePath, homeDir = os.homedir() } = {}) {
  if (!appImagePath) {
    return { available: false, integrated: false, needsUpdate: false, reason: 'Desktop integration is available when Pages is running from an AppImage.' };
  }

  let resolvedAppImagePath;
  try {
    resolvedAppImagePath = await validateAppImagePath(appImagePath);
  } catch (error) {
    return { available: false, integrated: false, needsUpdate: false, reason: error.message };
  }

  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  const desktopManaged = desktop !== null && desktop.includes(DESKTOP_MARKER);
  const iconManaged = icon !== null && icon.includes(ICON_MARKER);
  const desktopConflict = desktop !== null && !desktopManaged;
  const iconConflict = icon !== null && !iconManaged;
  const conflict = desktopConflict || iconConflict;
  const expectedExec = 'Exec=' + quoteDesktopExecArgument(resolvedAppImagePath) + ' %F';

  return {
    available: true,
    integrated: desktopManaged && iconManaged,
    needsUpdate: desktopManaged && (!desktop.includes(expectedExec) || !iconManaged),
    conflict,
    reason: conflict ? 'A desktop integration file already exists and is not managed by Brightdesk Pages.' : null,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath
  };
}

async function integrateAppImage({
  appImagePath,
  homeDir = os.homedir(),
  iconSvg,
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const resolvedAppImagePath = await validateAppImagePath(appImagePath);
  const paths = getAppImageIntegrationPaths(homeDir);
  const managedIcon = addIconMarker(iconSvg);
  await fs.mkdir(paths.applicationsDirectory, { recursive: true, mode: 0o700 });
  await fs.mkdir(paths.iconsDirectory, { recursive: true, mode: 0o700 });

  await Promise.all([
    assertManagedOrMissing(paths.desktopEntryPath, DESKTOP_MARKER),
    assertManagedOrMissing(paths.iconPath, ICON_MARKER)
  ]);

  await writeAtomically(paths.iconPath, managedIcon);
  await writeAtomically(paths.desktopEntryPath, createDesktopEntry(resolvedAppImagePath));
  const databaseRefreshed = await refresh(paths.applicationsDirectory).catch(() => false);

  return {
    integrated: true,
    appImagePath: resolvedAppImagePath,
    desktopEntryPath: paths.desktopEntryPath,
    databaseRefreshed
  };
}

async function removeAppImageIntegration({
  homeDir = os.homedir(),
  refreshDesktopDatabase: refresh = refreshDesktopDatabase
} = {}) {
  const paths = getAppImageIntegrationPaths(homeDir);
  const [desktop, icon] = await Promise.all([
    readOptionalText(paths.desktopEntryPath),
    readOptionalText(paths.iconPath)
  ]);
  if (desktop !== null && !desktop.includes(DESKTOP_MARKER)) {
    throw new Error('The desktop entry is not managed by Brightdesk Pages and was left unchanged.');
  }

  let desktopRemoved = false;
  let iconRemoved = false;
  if (desktop !== null) {
    await fs.unlink(paths.desktopEntryPath);
    desktopRemoved = true;
  }
  if (icon !== null && icon.includes(ICON_MARKER)) {
    await fs.unlink(paths.iconPath);
    iconRemoved = true;
  }
  const databaseRefreshed = desktopRemoved
    ? await refresh(paths.applicationsDirectory).catch(() => false)
    : false;

  return {
    removed: desktopRemoved || iconRemoved,
    desktopRemoved,
    iconRemoved,
    databaseRefreshed
  };
}

module.exports = {
  APPIMAGE_MIME_TYPES,
  getAppImageIntegrationPaths,
  getAppImageIntegrationStatus,
  integrateAppImage,
  removeAppImageIntegration
};
