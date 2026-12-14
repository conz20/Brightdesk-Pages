'use strict';

(function attachPagesFontStyleSafety(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskPagesFontStyleSafety = api;
})(typeof globalThis === 'object' ? globalThis : this, function createPagesFontStyleSafety() {
  const VARIATION_AXIS = '(?:opsz|wdth|slnt|ital|GRAD)';
  const VARIATION_SETTINGS = new RegExp(
    '^"' + VARIATION_AXIS + '"\\s*-?\\d+(?:\\.\\d+)?' +
    '(?:\\s*,\\s*"' + VARIATION_AXIS + '"\\s*-?\\d+(?:\\.\\d+)?)*$'
  );

  function isSafePagesInlineStyle(value, safeFontFamilies, safeFontSizes) {
    if (typeof value !== 'string' || value.length > 512) return false;
    if (!safeFontFamilies || typeof safeFontFamilies !== 'object' || !(safeFontSizes instanceof Set)) return false;
    const declarations = value.split(';').map(item => item.trim()).filter(Boolean);
    if (!declarations.length || declarations.length > 5) return false;
    const seen = new Set();

    return declarations.every(declaration => {
      const separator = declaration.indexOf(':');
      if (separator < 1) return false;
      const property = declaration.slice(0, separator).trim().toLowerCase();
      const rawValue = declaration.slice(separator + 1).trim();
      const normalValue = rawValue.replace(/\s+/g, ' ').toLowerCase();
      if (seen.has(property)) return false;
      seen.add(property);

      if (property === 'font-family') {
        return Object.values(safeFontFamilies).some(font =>
          font.replace(/\s+/g, ' ').toLowerCase() === normalValue
        );
      }
      if (property === 'font-size') {
        const match = /^(\d{1,2})pt$/.exec(normalValue);
        return safeFontSizes.has(normalValue)
          || Boolean(match && Number(match[1]) >= 8 && Number(match[1]) <= 96);
      }
      if (property === 'font-weight') {
        const weight = Number(normalValue);
        return /^\d{1,4}(?:\.\d+)?$/.test(normalValue)
          && Number.isFinite(weight) && weight >= 1 && weight <= 1000;
      }
      if (property === 'font-style') return ['normal', 'italic', 'oblique'].includes(normalValue);
      if (property === 'font-variation-settings') {
        if (!VARIATION_SETTINGS.test(rawValue)) return false;
        const values = [...rawValue.matchAll(/"(opsz|wdth|slnt|ital|GRAD)"\\s*(-?\\d+(?:\\.\\d+)?)/g)];
        const tags = values.map(match => match[1]);
        return values.length > 0 && new Set(tags).size === tags.length
          && values.every(match => Number.isFinite(Number(match[2])) && Math.abs(Number(match[2])) <= 1000);
      }
      return false;
    });
  }

  return Object.freeze({ isSafePagesInlineStyle });
});
