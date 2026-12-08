'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normaliseDocxLossReport } = require('../src/docx-loss-report');

const validReport = () => ({
  schemaVersion: 1,
  findings: [{
    code: 'comments',
    severity: 'warning',
    affectedPart: 'word/comments.xml',
    category: 'comments',
    preservationStatus: 'not-guaranteed-by-conversion',
    affectedOperations: ['edit', 'export'],
    message: 'This document contains Word comments.',
    safeNextAction: 'Keep the original DOCX unchanged until Pages confirms this feature is preserved.'
  }]
});

test('DOCX loss report normalizer retains bounded versioned findings', () => {
  assert.deepEqual(normaliseDocxLossReport(validReport()), validReport());
});

test('DOCX loss report normalizer rejects unsafe package paths, URLs and unsupported operations', () => {
  for (const affectedPart of ['../outside.xml', '/word/comments.xml', 'https://example.invalid/private']) {
    const report = validReport();
    report.findings[0].affectedPart = affectedPart;
    assert.equal(normaliseDocxLossReport(report), null);
  }
  const operation = validReport();
  operation.findings[0].affectedOperations = ['export', 'fetch-external-content'];
  assert.equal(normaliseDocxLossReport(operation), null);
  const version = validReport();
  version.schemaVersion = 2;
  assert.equal(normaliseDocxLossReport(version), null);
});

test('DOCX loss report normalizer strips external URLs and control characters from display text', () => {
  const report = validReport();
  report.findings[0].message = 'External target https://example.invalid/secret\r\nMore detail';
  report.findings[0].safeNextAction = 'Do not open https://example.invalid/private';
  const normalized = normaliseDocxLossReport(report);
  assert.equal(normalized.findings[0].message.includes('https://'), false);
  assert.equal(normalized.findings[0].message.includes('\r'), false);
  assert.equal(normalized.findings[0].safeNextAction.includes('https://'), false);
});

test('DOCX loss report normalizer caps findings and text lengths', () => {
  const report = validReport();
  report.findings = Array.from({ length: 80 }, (_, index) => ({
    ...report.findings[0],
    code: 'finding-' + index,
    message: 'm'.repeat(1500),
    safeNextAction: 'a'.repeat(800)
  }));
  const normalized = normaliseDocxLossReport(report);
  assert.equal(normalized.findings.length, 32);
  assert.ok(normalized.findings.every(item => item.message.length <= 1000));
  assert.ok(normalized.findings.every(item => item.safeNextAction.length <= 500));
});
