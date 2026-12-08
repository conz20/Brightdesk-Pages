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


test('structured DOCX loss findings appear in the cancel-first export confirmation', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    docxLossReport: {
      schemaVersion: 1,
      findings: [{
        code: 'comments',
        severity: 'warning',
        affectedPart: 'word/comments.xml',
        category: 'comments',
        preservationStatus: 'not-guaranteed-by-conversion',
        affectedOperations: ['edit', 'export'],
        message: 'Word comments and their anchors may not be preserved.',
        safeNextAction: 'Keep the original DOCX unchanged until Pages confirms comment preservation.'
      }]
    }
  }, '.docx');
  assert.equal(warning.warningCount, 1);
  assert.ok(warning.detail.includes('word/comments.xml'));
  assert.match(warning.detail, /Word comments and their anchors/);
  assert.match(warning.detail, /Keep the original DOCX unchanged/);
});

test('invalid structured DOCX loss findings are ignored rather than trusted by export policy', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    docxLossReport: {
      schemaVersion: 1,
      findings: [{
        code: 'external',
        severity: 'warning',
        affectedPart: 'https://example.invalid/private',
        category: 'external-links',
        preservationStatus: 'not-guaranteed-by-conversion',
        affectedOperations: ['export'],
        message: 'External content may change.',
        safeNextAction: 'Keep original.'
      }]
    }
  }, '.docx');
  assert.equal(warning, null);
});

test('strict DOCX preservation blocks lossy conversion and removes the export override', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    strictDocxExport: true,
    importWarnings: ['Word comments are not currently preserved.']
  }, '.docx');

  assert.equal(warning.blocked, true);
  assert.deepEqual(warning.buttons, ['Cancel export']);
  assert.equal(warning.defaultId, 0);
  assert.equal(warning.cancelId, 0);
  assert.match(warning.message, /strict DOCX preservation/i);
  assert.match(warning.detail, /strict mode is enabled/i);
  assert.doesNotMatch(warning.detail, /export anyway/i);
});

test('strict DOCX preservation also blocks edited imported documents with only the generic loss warning', () => {
  const warning = getDocxExportWarning({
    kind: 'pages',
    strictDocxExport: true,
    docxSourceId: 'a'.repeat(64),
    docxSourceUnchanged: false,
    importWarnings: []
  }, '.docx');

  assert.equal(warning.blocked, true);
  assert.deepEqual(warning.buttons, ['Cancel export']);
  assert.match(warning.detail, /has been edited/i);
});

test('strict DOCX preservation still allows verified original-package export and loss-free new documents', () => {
  assert.equal(getDocxExportWarning({
    kind: 'pages',
    strictDocxExport: true,
    docxSourceId: 'a'.repeat(64),
    docxSourceUnchanged: true,
    importWarnings: ['This would otherwise be lossy.']
  }, '.docx'), null);
  assert.equal(getDocxExportWarning({
    kind: 'pages',
    strictDocxExport: true,
    importWarnings: []
  }, '.docx'), null);
});

