'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { RecoveryService } = require('../src/recovery-service');

async function withRecoveryService(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-recovery-'));
  try { await run(new RecoveryService(directory), directory); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test('recovery snapshots can be saved, listed and reopened', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Quarterly report',
      html: '<h1>Quarterly report</h1><p>Draft text</p>',
      pageSettings: { size: 'A4', orientation: 'portrait', margin: 'normal' }
    });

    assert.equal(saved.id, 'pages-active');
    assert.equal(saved.productId, 'pages');
    assert.equal(saved.title, 'Quarterly report');
    assert.equal(saved.html, '<h1>Quarterly report</h1><p>Draft text</p>');
    assert.equal(Number.isNaN(Date.parse(saved.savedAt)), false);

    const listed = await service.listSnapshots();
    assert.deepEqual(listed, [{ id: 'pages-active', productId: 'pages', title: 'Quarterly report', savedAt: saved.savedAt }]);
    assert.deepEqual(await service.readSnapshot('pages-active'), saved);
  });
});

test('saving an existing recovery id replaces the previous snapshot', async () => {
  await withRecoveryService(async service => {
    await service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'First', html: '<p>First</p>' });
    const saved = await service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'Second', html: '<p>Second</p>' });

    assert.equal((await service.readSnapshot('pages-active')).title, 'Second');
    assert.equal((await service.listSnapshots()).length, 1);
    assert.equal((await service.listSnapshots())[0].savedAt, saved.savedAt);
  });
});

test('recovery snapshots reject unsupported products and invalid identifiers', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({ id: '../outside', productId: 'pages', title: 'Bad', html: '<p>x</p>' }), /identifier/);
    await assert.rejects(service.saveSnapshot({ id: 'pages-active', productId: 'outlook', title: 'Bad', html: '<p>x</p>' }), /product/);
    await assert.rejects(service.readSnapshot('../outside'), /identifier/);
    await assert.rejects(service.deleteSnapshot('../outside'), /identifier/);
  });
});

test('recovery snapshots enforce document title and content limits', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'x'.repeat(1001), html: '<p>x</p>' }), /title/);
    await assert.rejects(service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'Too large', html: 'x'.repeat(10 * 1024 * 1024 + 1) }), /10 MB/);
    await assert.rejects(service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'Invalid', html: 42 }), /HTML/);
  });
});

test('corrupt recovery snapshots are ignored by listing and rejected when read', async () => {
  await withRecoveryService(async (service, directory) => {
    const recoveryDirectory = path.join(directory, 'recovery');
    await fs.mkdir(recoveryDirectory, { recursive: true });
    await fs.writeFile(path.join(recoveryDirectory, 'pages-active.json'), '{not json', 'utf8');

    assert.deepEqual(await service.listSnapshots(), []);
    await assert.rejects(service.readSnapshot('pages-active'), /invalid|JSON/i);
  });
});

test('recovery snapshots are removed only when explicitly deleted', async () => {
  await withRecoveryService(async service => {
    await service.saveSnapshot({ id: 'pages-active', productId: 'pages', title: 'Draft', html: '<p>Draft</p>' });

    assert.equal(await service.deleteSnapshot('pages-active'), true);
    assert.equal(await service.deleteSnapshot('pages-active'), false);
    assert.deepEqual(await service.listSnapshots(), []);
  });
});


test('recovery snapshots retain bounded DOCX import fidelity warnings', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Imported report',
      html: '<p>Report text</p>',
      importWarnings: ['Comments may not be preserved.', '<img src=x onerror=alert(1)>', 'Comments may not be preserved.', 42, 'x'.repeat(1200)]
    });
    assert.deepEqual(saved.importWarnings, [
      'Comments may not be preserved.',
      '<img src=x onerror=alert(1)>',
      'x'.repeat(1000)
    ]);
    const reopened = await service.readSnapshot('pages-active');
    assert.deepEqual(reopened.importWarnings, saved.importWarnings);
  });
});

test('recovery snapshots preserve validated Pages design settings', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Styled report',
      html: '<h1>Styled report</h1>',
      styleSet: 'editorial',
      watermark: 'draft',
      pageColor: 'warm',
      pageBorder: 'double'
    });
    assert.equal(saved.styleSet, 'editorial');
    assert.equal(saved.watermark, 'draft');
    assert.equal(saved.pageColor, 'warm');
    assert.equal(saved.pageBorder, 'double');
    assert.deepEqual(await service.readSnapshot('pages-active'), saved);
  });
});

test('recovery snapshots safely default unknown visual settings', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Safe defaults',
      html: '<p>Local draft</p>',
      styleSet: 'unknown',
      watermark: 'external',
      pageColor: 'neon',
      pageBorder: 'heavy'
    });
    assert.equal(saved.styleSet, 'brightdesk');
    assert.equal(saved.watermark, 'none');
    assert.equal(saved.pageColor, 'white');
    assert.equal(saved.pageBorder, 'subtle');
  });
});

test('recovery snapshots retain validated DOCX package identity and edit baseline', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Untouched Word file',
      html: '<p>Original text</p>',
      docxSourceId: 'a'.repeat(64),
      docxSourceFingerprint: 'b'.repeat(64),
      docxSourceLayoutFingerprint: 'c'.repeat(64)
    });
    assert.equal(saved.docxSourceId, 'a'.repeat(64));
    assert.equal(saved.docxSourceFingerprint, 'b'.repeat(64));
    assert.equal(saved.docxSourceLayoutFingerprint, 'c'.repeat(64));
    const reopened = await service.readSnapshot('pages-active');
    assert.equal(reopened.docxSourceId, saved.docxSourceId);
    assert.equal(reopened.docxSourceFingerprint, saved.docxSourceFingerprint);
    assert.equal(reopened.docxSourceLayoutFingerprint, saved.docxSourceLayoutFingerprint);
  });
});

test('recovery snapshots reject a layout baseline without valid retained DOCX identity', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active', productId: 'pages', title: 'Invalid layout baseline',
      html: '<p>x</p>', docxSourceLayoutFingerprint: 'c'.repeat(64)
    }), /retained DOCX package metadata/);
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active', productId: 'pages', title: 'Invalid layout baseline',
      html: '<p>x</p>', docxSourceId: 'a'.repeat(64),
      docxSourceFingerprint: 'b'.repeat(64), docxSourceLayoutFingerprint: 'not-a-hash'
    }), /retained DOCX package metadata/);
  });
});
test('recovery snapshots reject malformed or incomplete DOCX source metadata', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active', productId: 'pages', title: 'Invalid source',
      html: '<p>x</p>', docxSourceId: '../outside'
    }), /retained DOCX package metadata/);
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active', productId: 'pages', title: 'Missing fingerprint',
      html: '<p>x</p>', docxSourceId: 'a'.repeat(64)
    }), /retained DOCX package metadata/);
  });
});


test('recovery snapshots retain structured DOCX loss findings after restart', async () => {
  await withRecoveryService(async service => {
    const report = {
      schemaVersion: 1,
      findings: [{
        code: 'comments',
        severity: 'warning',
        affectedPart: 'word/comments.xml',
        category: 'comments',
        preservationStatus: 'not-guaranteed-by-conversion',
        affectedOperations: ['edit', 'export'],
        message: 'Word comments may not be preserved by conversion.',
        safeNextAction: 'Keep the original DOCX unchanged until comment preservation is confirmed.'
      }]
    };
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Word report',
      html: '<p>Report</p>',
      docxLossReport: report
    });
    assert.deepEqual(saved.docxLossReport, report);
    const reopened = await service.readSnapshot('pages-active');
    assert.deepEqual(reopened.docxLossReport, report);
  });
});

test('recovery snapshots reject malformed structured DOCX loss findings', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Invalid report',
      html: '<p>Report</p>',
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
          safeNextAction: 'Keep the original.'
        }]
      }
    }), /structured DOCX loss report is invalid/);
  });
});

test('recovery snapshots retain and validate the strict DOCX export preference', async () => {
  await withRecoveryService(async service => {
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Strict Word document',
      html: '<p>Keep the original DOCX.</p>',
      strictDocxExport: true
    });
    assert.equal(saved.strictDocxExport, true);
    assert.equal((await service.readSnapshot('pages-active')).strictDocxExport, true);
    await assert.rejects(service.saveSnapshot({
      id: 'pages-invalid',
      productId: 'pages',
      title: 'Invalid setting',
      html: '<p>Invalid</p>',
      strictDocxExport: 'true'
    }), /strict DOCX export preference/i);
  });
});



test('recovery snapshots retain anchored Pages review comments after restart', async () => {
  await withRecoveryService(async service => {
    const reviewComments = {
      schemaVersion: 1,
      threads: [{
        id: 'pages-thread-recovery',
        anchor: {
          kind: 'text-range',
          blockId: 'pages-block-summary',
          startOffset: 0,
          endOffset: 7,
          quote: 'Summary',
          prefix: '',
          suffix: ' text'
        },
        resolved: false,
        createdAt: '2026-12-08T08:00:00.000Z',
        updatedAt: '2026-12-08T08:00:00.000Z',
        messages: [{
          id: 'pages-message-recovery',
          text: 'Please confirm this summary.',
          createdAt: '2026-12-08T08:00:00.000Z'
        }]
      }]
    };
    const saved = await service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Review document',
      html: '<p>Summary text</p>',
      reviewComments
    });
    assert.deepEqual(saved.reviewComments, reviewComments);
    const reopened = await service.readSnapshot('pages-active');
    assert.deepEqual(reopened.reviewComments, reviewComments);
  });
});

test('recovery snapshots reject malformed anchored Pages review comments', async () => {
  await withRecoveryService(async service => {
    await assert.rejects(service.saveSnapshot({
      id: 'pages-active',
      productId: 'pages',
      title: 'Invalid review document',
      html: '<p>Report</p>',
      reviewComments: {
        schemaVersion: 1,
        threads: [{
          id: 'pages-thread-invalid',
          anchor: {
            kind: 'text-range',
            blockId: '../outside',
            startOffset: 0,
            endOffset: 6,
            quote: 'Report',
            prefix: '',
            suffix: ''
          },
          resolved: false,
          createdAt: '2026-12-08T08:00:00.000Z',
          updatedAt: '2026-12-08T08:00:00.000Z',
          messages: [{
            id: 'pages-message-invalid',
            text: 'Unsafe anchor.',
            createdAt: '2026-12-08T08:00:00.000Z'
          }]
        }]
      }
    }), /anchored review comments are invalid/);
  });
});
