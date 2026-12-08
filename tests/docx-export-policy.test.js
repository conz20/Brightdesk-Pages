'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getDocxExportWarning, normaliseExportWarnings } = require('../src/docx-export-policy');

test('DOCX export warning is required only for Pages DOCX export with detected warnings', () => {
  assert.equal(getDocxExportWarning({ kind: 'pages', importWarnings: ['Comments may change.'] }, '.docx')?.warningCount, 1);
  assert.equal(getDocxExportWarning({ kind: 'pages', importWarnings: [] }, '.docx'), null);
  assert.equal(getDocxExportWarning({ kind: 'pages', importWarnings: ['Comments may change.'] }, '.html'), null);
  assert.equal(getDocxExportWarning({ kind: 'sheets', importWarnings: ['Comments may change.'] }, '.docx'), null);
});

test('DOCX export warning uses bounded plain text and strips external URLs', () => {
  const warnings = normaliseExportWarnings([
    'Keep comments. https://example.invalid/private',
    'Keep comments. https://example.invalid/private',
    42,
    '<script>alert(1)</script>',
    'x'.repeat(1200),
    ...Array.from({ length: 20 }, (_, index) => 'warning ' + index)
  ]);
  assert.equal(warnings.length, 10);
  assert.ok(warnings.every(item => typeof item === 'string' && item.length <= 500));
  assert.equal(warnings.join(' ').includes('https://'), false);
  assert.equal(warnings.includes('<script>alert(1)</script>'), true);
});

test('DOCX export warning includes an explicit cancel-first confirmation', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    importWarnings: ['Tracked changes will not be preserved.', 'Tables may be flattened.']
  }, '.docx');
  assert.equal(warning.title, 'Some Word content may be lost');
  assert.equal(warning.message, 'This document contains Word features that Brightdesk Pages does not currently preserve when exporting to DOCX.');
  assert.match(warning.detail, /Tracked changes/);
  assert.match(warning.detail, /Tables may be flattened/);
  assert.match(warning.detail, /Keep the original DOCX/);
  assert.deepEqual(warning.buttons, ['Cancel export', 'Export anyway']);
  assert.equal(warning.defaultId, 0);
  assert.equal(warning.cancelId, 0);
});

test('an unchanged imported DOCX suppresses conversion-loss confirmation', () => {
  assert.equal(getDocxExportWarning({
    kind: 'pages',
    docxSourceId: 'a'.repeat(64),
    docxSourceUnchanged: true,
    importWarnings: ['Tracked changes will be preserved in the original package.']
  }, '.docx'), null);
});

test('an edited imported DOCX requires confirmation even without detected feature warnings', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    docxSourceId: 'a'.repeat(64),
    docxSourceUnchanged: false,
    importWarnings: []
  }, '.docx');
  assert.equal(warning.warningCount, 1);
  assert.match(warning.detail, /has been edited/);
  assert.match(warning.detail, /original package/);
  assert.deepEqual(warning.buttons, ['Cancel export', 'Export anyway']);
});

test('structured DOCX loss findings also trigger the cancel-first export confirmation', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    importWarnings: [],
    docxLossReport: {
      schemaVersion: 1,
      findings: [
        {
          code: 'comments',
          severity: 'warning',
          message: 'Word comments and their anchors may not be preserved.'
        },
        {
          code: 'external-relationships',
          severity: 'warning',
          message: 'Externally linked resources will not be fetched or retained as active links.'
        }
      ]
    }
  }, '.docx');

  assert.equal(warning.warningCount, 2);
  assert.match(warning.detail, /Word comments/);
  assert.match(warning.detail, /Externally linked resources/);
  assert.match(warning.detail, /Keep the original DOCX/);
  assert.deepEqual(warning.buttons, ['Cancel export', 'Export anyway']);
  assert.equal(warning.defaultId, 0);
  assert.equal(warning.cancelId, 0);
});

test('structured DOCX findings are bounded, deduplicated and stripped of external URLs', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    importWarnings: [],
    docxLossReport: {
      schemaVersion: 1,
      findings: [
        { code: 'comments', severity: 'warning', message: 'Comments need care. https://example.invalid/private' },
        { code: 'comments', severity: 'warning', message: 'Comments need care. https://example.invalid/private' },
        { code: 'xss', severity: 'warning', message: '<script>alert(1)</script>' },
        { code: 'oversized', severity: 'warning', message: 'x'.repeat(1200) },
        ...Array.from({ length: 20 }, (_, index) => ({ code: 'feature-' + index, severity: 'warning', message: 'Finding ' + index }))
      ]
    }
  }, '.docx');

  assert.equal(warning.warningCount, 10);
  assert.equal(warning.detail.includes('https://'), false);
  assert.equal(warning.detail.includes('<script>'), true);
  assert.ok(warning.detail.length < 6000);
});

test('an unchanged original DOCX still skips the loss confirmation when a structured report is present', () => {
  assert.equal(getDocxExportWarning({
    kind: 'pages',
    docxSourceId: 'a'.repeat(64),
    docxSourceUnchanged: true,
    docxLossReport: {
      schemaVersion: 1,
      findings: [{ code: 'comments', severity: 'warning', message: 'Comments may change.' }]
    }
  }, '.docx'), null);
});

