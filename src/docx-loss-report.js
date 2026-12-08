'use strict';

const MAX_DOCX_LOSS_FINDINGS = 32;
const MAX_FINDING_TEXT = 1000;
const MAX_NEXT_ACTION_TEXT = 500;
const MAX_PART_NAME = 256;
const ALLOWED_OPERATIONS = new Set(['inspect', 'preview', 'edit', 'export']);
const ALLOWED_PRESERVATION_STATUS = new Set(['not-guaranteed-by-conversion']);

function normaliseDisplayText(value, limit) {
  return value
    .replace(/https?:\/\/\S+/gi, '[external link]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function normaliseAffectedPart(value) {
  if (value === null) return null;
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PART_NAME ||
      /[\u0000-\u001f\u007f:\\]/.test(value) || value.startsWith('/') || value.endsWith('/')) {
    return undefined;
  }
  const segments = value.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) return undefined;
  return value;
}

function normaliseFinding(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (typeof value.code !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(value.code)) return null;
  if (!['warning', 'error'].includes(value.severity)) return null;
  if (typeof value.category !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(value.category)) return null;
  if (!ALLOWED_PRESERVATION_STATUS.has(value.preservationStatus)) return null;
  if (!Array.isArray(value.affectedOperations) || value.affectedOperations.length === 0 ||
      value.affectedOperations.length > ALLOWED_OPERATIONS.size ||
      value.affectedOperations.some(item => !ALLOWED_OPERATIONS.has(item)) ||
      new Set(value.affectedOperations).size !== value.affectedOperations.length) return null;

  const affectedPart = normaliseAffectedPart(value.affectedPart);
  if (affectedPart === undefined) return null;
  if (typeof value.message !== 'string' || typeof value.safeNextAction !== 'string') return null;
  const message = normaliseDisplayText(value.message, MAX_FINDING_TEXT);
  const safeNextAction = normaliseDisplayText(value.safeNextAction, MAX_NEXT_ACTION_TEXT);
  if (!message || !safeNextAction) return null;

  return {
    code: value.code,
    severity: value.severity,
    affectedPart,
    category: value.category,
    preservationStatus: value.preservationStatus,
    affectedOperations: [...value.affectedOperations],
    message,
    safeNextAction
  };
}

function normaliseDocxLossReport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      value.schemaVersion !== 1 || !Array.isArray(value.findings) ||
      value.findings.length > MAX_DOCX_LOSS_FINDINGS) return null;
  const findings = [];
  for (const item of value.findings) {
    const finding = normaliseFinding(item);
    if (!finding) return null;
    findings.push(finding);
  }
  return { schemaVersion: 1, findings };
}

const api = Object.freeze({
  MAX_DOCX_LOSS_FINDINGS,
  MAX_FINDING_TEXT,
  MAX_NEXT_ACTION_TEXT,
  MAX_PART_NAME,
  normaliseDocxLossReport
});

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskDocxLossReport = api;
