'use strict';

const MAX_EXPORT_WARNING_COUNT = 10;
const MAX_EXPORT_WARNING_LENGTH = 500;

function normaliseExportWarnings(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter(item => typeof item === 'string')
    .map(item => item
      .replace(/https?:\/\/\S+/gi, '[external link]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_EXPORT_WARNING_LENGTH))
    .filter(item => item && !seen.has(item) && seen.add(item))
    .slice(0, MAX_EXPORT_WARNING_COUNT);
}

function getDocxExportWarning(payload, extension) {
  if (payload?.kind !== 'pages' || String(extension || '').toLowerCase() !== '.docx') return null;
  if (payload.docxSourceId && payload.docxSourceUnchanged === true) return null;
  const structuredFindings = payload.docxLossReport?.schemaVersion === 1 &&
    Array.isArray(payload.docxLossReport.findings)
    ? payload.docxLossReport.findings.slice(0, 30)
      .filter(item => item && item.severity === 'warning' && typeof item.message === 'string')
      .map(item => item.message)
    : [];
  const warnings = normaliseExportWarnings([
    ...(Array.isArray(payload.importWarnings) ? payload.importWarnings : []),
    ...structuredFindings
  ]);
  if (payload.docxSourceId && payload.docxSourceUnchanged !== true) {
    warnings.unshift('This imported Word document has been edited. DOCX export will rebuild the package from Pages-supported content instead of retaining the untouched original package; unsupported Word content may be lost.');
    warnings.splice(MAX_EXPORT_WARNING_COUNT);
  }
  if (!warnings.length) return null;

  const detail = [
    'This document contains Word features that Pages does not currently preserve when exporting to DOCX:',
    ...warnings.map(message => '• ' + message),
    '',
    'Keep the original DOCX if you need to retain these features. You can cancel this export and continue working on the Pages document.'
  ].join('\n');

  return {
    title: 'Some Word content may be lost',
    message: 'This document contains Word features that Brightdesk Pages does not currently preserve when exporting to DOCX.',
    detail,
    warningCount: warnings.length,
    buttons: ['Cancel export', 'Export anyway'],
    defaultId: 0,
    cancelId: 0
  };
}

module.exports = {
  MAX_EXPORT_WARNING_COUNT,
  MAX_EXPORT_WARNING_LENGTH,
  normaliseExportWarnings,
  getDocxExportWarning
};
