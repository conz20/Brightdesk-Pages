'use strict';

const LOCAL_SYSTEM_ONLY_FONT_FAMILIES = Object.freeze([
  'Aptos',
  'Aptos Display',
  'Aptos Mono',
  'Aptos Narrow',
  'Aptos Serif'
]);

const LOCAL_SYSTEM_ONLY_KEYS = new Set(
  LOCAL_SYSTEM_ONLY_FONT_FAMILIES.map(family => family.toLocaleLowerCase('en-US'))
);

function installedFamilyKeys(systemFontCollection) {
  if (
    !systemFontCollection ||
    systemFontCollection.available !== true ||
    systemFontCollection.status !== 'available' ||
    systemFontCollection.source !== 'system' ||
    !Array.isArray(systemFontCollection.families)
  ) {
    return new Set();
  }

  const names = new Set();
  for (const family of systemFontCollection.families) {
    if (!family || typeof family.familyName !== 'string' || !family.familyName.trim()) continue;
    names.add(family.familyName.trim().toLocaleLowerCase('en-US'));
  }
  return names;
}

/**
 * Keep the approved Pages font catalogue as the sanitisation/formatting allow-list,
 * but only expose proprietary local-system families after the OS collector reports
 * those exact installed family names.
 */
function isLocalSystemOnlyFontFamily(familyName) {
  return typeof familyName === 'string' && LOCAL_SYSTEM_ONLY_KEYS.has(familyName.trim().toLocaleLowerCase('en-US'));
}

function selectableFontFamilyEntries(approvedFamilies, systemFontCollection) {
  if (!approvedFamilies || typeof approvedFamilies !== 'object' || Array.isArray(approvedFamilies)) {
    return [];
  }

  const installed = installedFamilyKeys(systemFontCollection);
  return Object.entries(approvedFamilies).filter(([familyName]) => {
    const key = String(familyName).trim().toLocaleLowerCase('en-US');
    return !LOCAL_SYSTEM_ONLY_KEYS.has(key) || installed.has(key);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LOCAL_SYSTEM_ONLY_FONT_FAMILIES,
    isLocalSystemOnlyFontFamily,
    selectableFontFamilyEntries
  };
} else if (typeof window !== 'undefined') {
  window.BrightdeskPagesFontCatalogue = Object.freeze({
    LOCAL_SYSTEM_ONLY_FONT_FAMILIES,
    isLocalSystemOnlyFontFamily,
    selectableFontFamilyEntries
  });
}
