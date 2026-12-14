(function exposePagesFontAvailability(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskPagesFontAvailability = api;
}(typeof globalThis === 'undefined' ? null : globalThis, function createPagesFontAvailability() {
  'use strict';

  const APTOS_FONT_FAMILIES = Object.freeze([
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  const PROVIDERS = Object.freeze({
    windows: 'windows-directwrite',
    macos: 'macos-coretext',
    linux: 'linux-fontconfig'
  });
  const APTOS_LOOKUP = new Map(APTOS_FONT_FAMILIES.map(name => [name.toLocaleLowerCase('en-US'), name]));

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function getInstalledAptosFamilies(collection) {
    if (!isRecord(collection)
      || collection.available !== true
      || collection.status !== 'available'
      || collection.source !== 'system'
      || typeof collection.platform !== 'string'
      || collection.provider !== PROVIDERS[collection.platform]
      || !Array.isArray(collection.families)) {
      return [];
    }

    const found = new Set();
    for (const family of collection.families) {
      if (!isRecord(family)) continue;
      const familyKeys = Object.keys(family).sort();
      if (familyKeys.length !== 2 || familyKeys[0] !== 'faces' || familyKeys[1] !== 'familyName') continue;
      if (typeof family.familyName !== 'string' || !Array.isArray(family.faces) || family.faces.length === 0) continue;
      if (!family.faces.every(face => isRecord(face)
        && typeof face.faceName === 'string'
        && typeof face.style === 'string'
        && Number.isInteger(face.weight)
        && typeof face.italic === 'boolean'
        && typeof face.oblique === 'boolean'
        && Array.isArray(face.axes))) continue;

      const canonicalName = APTOS_LOOKUP.get(family.familyName.trim().toLocaleLowerCase('en-US'));
      if (canonicalName) found.add(canonicalName);
    }

    return APTOS_FONT_FAMILIES.filter(name => found.has(name));
  }

  function getSelectableFontEntries(fontMap, collection) {
    if (!isRecord(fontMap)) return [];
    const installed = new Set(getInstalledAptosFamilies(collection));
    return Object.entries(fontMap).filter(([name]) => (
      !APTOS_LOOKUP.has(name.toLocaleLowerCase('en-US')) || installed.has(name)
    ));
  }

  function isSelectableFont(name, fontMap, installedAptosFamilies = []) {
    if (typeof name !== 'string' || !isRecord(fontMap) || !Object.hasOwn(fontMap, name)) return false;
    const canonicalName = APTOS_LOOKUP.get(name.toLocaleLowerCase('en-US'));
    if (!canonicalName) return true;
    return Array.isArray(installedAptosFamilies) && installedAptosFamilies.includes(canonicalName);
  }

  return Object.freeze({
    APTOS_FONT_FAMILIES,
    getInstalledAptosFamilies,
    getSelectableFontEntries,
    isSelectableFont
  });
}));
