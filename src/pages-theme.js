// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const THEMES = Object.freeze(['light', 'dark', 'system']);

function normalizeTheme(value) {
  return THEMES.includes(value) ? value : 'light';
}

// "system" means: match the computer's own light or dark setting.
function resolveTheme(value, systemPrefersDark) {
  const choice = normalizeTheme(value);
  if (choice === 'system') return systemPrefersDark ? 'dark' : 'light';
  return choice;
}

const api = { THEMES, normalizeTheme, resolveTheme };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagesTheme = api;
})();
