'use strict';

const { normaliseDocxLossReport } = require('./docx-loss-report');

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

  const lossReport = normaliseDocxLossReport(payload.docxLossReport);
  const structuredFindings = lossReport?.findings || [];
  const structuredMessages = new Set(structuredFindings.map(item => item.message));
  const warnings = normaliseExportWarnings(payload.importWarnings)
    .filter(message => !structuredMessages.has(message));
  if (payload.docxSourceId && payload.docxSourceUnchanged !== true) {
    warnings.unshift('This imported Word document has been edited. DOCX export will rebuild the package from Pages-supported content instead of retaining the untouched original package; unsupported Word content may be lost.');
    warnings.splice(MAX_EXPORT_WARNING_COUNT);
  }
  if (!warnings.length && !structuredFindings.length) return null;

  const detailLines = [
    'This document contains Word features that Pages does not currently preserve when exporting to DOCX:',
    ...warnings.map(message => '• ' + message)
  ];
  if (structuredFindings.length) {
    detailLines.push('', 'Structured findings:');
    for (const finding of structuredFindings) {
      detailLines.push('• ' + finding.category + ': ' + finding.message);
      if (finding.affectedPart) detailLines.push('  Affected package part: ' + finding.affectedPart);
      detailLines.push('  Preservation: ' + finding.preservationStatus);
      detailLines.push('  Safe next step: ' + finding.safeNextAction);
    }
  }
  const strictDocxExport = payload.strictDocxExport === true;
  detailLines.push(
    '',
    strictDocxExport
      ? 'Strict mode is enabled. Pages has blocked this conversion to avoid losing Word content. Keep the original DOCX, or turn off strict DOCX preservation only after reviewing these warnings.'
      : 'Keep the original DOCX if you need to retain these features. You can cancel this export and continue working on the Pages document.'
  );

  return {
    blocked: strictDocxExport,
    title: strictDocxExport ? 'DOCX export blocked by strict preservation' : 'Some Word content may be lost',
    message: strictDocxExport
      ? 'Strict DOCX preservation is enabled. This export would convert the document and may lose Word content.'
      : 'This document contains Word features that Brightdesk Pages does not currently preserve when exporting to DOCX.',
    detail: detailLines.join('\n'),
    warningCount: warnings.length + structuredFindings.length,
    buttons: strictDocxExport ? ['Cancel export'] : ['Cancel export', 'Export anyway'],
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
