'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  getAppImageIntegrationPaths,
  getAppImageIntegrationStatus,
  integrateAppImage,
  removeAppImageIntegration,
  APPIMAGE_MIME_TYPES
} = require('../src/linux-appimage-integration');

async function createFixture() {
  const homeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-appimage-integration-'));
  const appImagePath = path.join(homeDir, 'Brightdesk Pages 50% test.AppImage');
  await fs.writeFile(appImagePath, '#!/bin/sh\nexit 0\n', 'utf8');
  await fs.chmod(appImagePath, 0o755);
  return { homeDir, appImagePath };
}

test('Pages integrates an AppImage for the current user without setting file defaults', async () => {
  const fixture = await createFixture();
  const iconSvg = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  try {
    const result = await integrateAppImage({
      ...fixture,
      iconSvg,
      refreshDesktopDatabase: async () => true
    });
    const paths = getAppImageIntegrationPaths(fixture.homeDir);
    const desktop = await fs.readFile(paths.desktopEntryPath, 'utf8');
    const icon = await fs.readFile(paths.iconPath, 'utf8');
    assert.equal(result.integrated, true);
    assert.match(desktop, /X-Brightdesk-Managed=org\.brightdesk\.pages/);
    assert.match(desktop, /Name=Brightdesk Pages/);
    assert.ok(desktop.includes('Exec="' + fixture.appImagePath.replace(/%/g, '%%') + '" %F'));
    assert.match(desktop, /MimeType=.*application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
    assert.match(desktop, /text\/plain/);
    assert.match(desktop, /text\/markdown/);
    assert.match(desktop, /text\/html/);
    assert.match(desktop, /application\/vnd\.brightdesk\.project\+json/);
    assert.doesNotMatch(desktop, /mimeapps\.list|DefaultApplications|xdg-mime default/i);
    assert.match(icon, /Brightdesk Pages local AppImage integration icon/);
    assert.match(icon, /<svg/);
    assert.deepEqual(APPIMAGE_MIME_TYPES, [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/markdown',
      'text/html',
      'application/vnd.brightdesk.project+json'
    ]);
    const status = await getAppImageIntegrationStatus(fixture);
    assert.equal(status.available, true);
    assert.equal(status.integrated, true);
    assert.equal(status.needsUpdate, false);
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});

test('Pages integration updates only its own managed desktop entry when the AppImage moves', async () => {
  const fixture = await createFixture();
  const iconSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  try {
    await integrateAppImage({ ...fixture, iconSvg, refreshDesktopDatabase: async () => true });
    const movedAppImagePath = path.join(fixture.homeDir, 'Brightdesk Pages moved.AppImage');
    await fs.copyFile(fixture.appImagePath, movedAppImagePath);
    await fs.chmod(movedAppImagePath, 0o755);
    const status = await getAppImageIntegrationStatus({ ...fixture, appImagePath: movedAppImagePath });
    assert.equal(status.integrated, true);
    assert.equal(status.needsUpdate, true);
    await integrateAppImage({ ...fixture, appImagePath: movedAppImagePath, iconSvg, refreshDesktopDatabase: async () => true });
    const paths = getAppImageIntegrationPaths(fixture.homeDir);
    const desktop = await fs.readFile(paths.desktopEntryPath, 'utf8');
    assert.ok(desktop.includes(movedAppImagePath));
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});

test('Pages refuses to overwrite an unrelated desktop entry or icon', async () => {
  const fixture = await createFixture();
  const iconSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  try {
    const paths = getAppImageIntegrationPaths(fixture.homeDir);
    await fs.mkdir(path.dirname(paths.desktopEntryPath), { recursive: true });
    await fs.writeFile(paths.desktopEntryPath, '[Desktop Entry]\nName=Someone else\n', 'utf8');
    await assert.rejects(
      integrateAppImage({ ...fixture, iconSvg, refreshDesktopDatabase: async () => true }),
      /already exists and is not managed by Brightdesk Pages/
    );
    assert.equal(await fs.readFile(paths.desktopEntryPath, 'utf8'), '[Desktop Entry]\nName=Someone else\n');
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});

test('Pages refuses non-executable or missing AppImage paths', async () => {
  const fixture = await createFixture();
  const nonExecutable = path.join(fixture.homeDir, 'not-executable');
  try {
    await fs.writeFile(nonExecutable, 'not executable', 'utf8');
    await assert.rejects(
      integrateAppImage({ appImagePath: nonExecutable, homeDir: fixture.homeDir, iconSvg: '<svg/>' }),
      /must be an executable file/
    );
    await assert.rejects(
      integrateAppImage({ appImagePath: path.join(fixture.homeDir, 'missing.AppImage'), homeDir: fixture.homeDir, iconSvg: '<svg/>' }),
      /could not be found/
    );
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});

test('Pages removal deletes only its marked desktop entry and icon', async () => {
  const fixture = await createFixture();
  const iconSvg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  try {
    await integrateAppImage({ ...fixture, iconSvg, refreshDesktopDatabase: async () => true });
    const result = await removeAppImageIntegration({ homeDir: fixture.homeDir, refreshDesktopDatabase: async () => true });
    const paths = getAppImageIntegrationPaths(fixture.homeDir);
    assert.equal(result.removed, true);
    await assert.rejects(fs.access(paths.desktopEntryPath));
    await assert.rejects(fs.access(paths.iconPath));
    const repeated = await removeAppImageIntegration({ homeDir: fixture.homeDir, refreshDesktopDatabase: async () => true });
    assert.equal(repeated.removed, false);
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});

test('Pages removal preserves unrelated desktop entries', async () => {
  const fixture = await createFixture();
  try {
    const paths = getAppImageIntegrationPaths(fixture.homeDir);
    await fs.mkdir(path.dirname(paths.desktopEntryPath), { recursive: true });
    await fs.writeFile(paths.desktopEntryPath, '[Desktop Entry]\nName=Someone else\n', 'utf8');
    await assert.rejects(
      removeAppImageIntegration({ homeDir: fixture.homeDir, refreshDesktopDatabase: async () => true }),
      /not managed by Brightdesk Pages/
    );
    assert.equal(await fs.readFile(paths.desktopEntryPath, 'utf8'), '[Desktop Entry]\nName=Someone else\n');
  } finally {
    await fs.rm(fixture.homeDir, { recursive: true, force: true });
  }
});
