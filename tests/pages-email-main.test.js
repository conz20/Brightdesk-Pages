'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createDefaultMailHandoff } = require('../src/pages-email-main');

const validDraft = {
  to: [{ address: 'reader@example.com' }],
  subject: 'Pages document',
  textBody: 'Please review.'
};

function createHarness(overrides = {}) {
  const calls = [];
  const handoff = createDefaultMailHandoff({
    openExternal: async uri => { calls.push(uri); },
    isTrustedSender: () => true,
    isPagesApp: () => true,
    ...overrides
  });
  return { handoff, calls };
}

test('rejects untrusted renderer calls before opening an external application', async () => {
  const { handoff, calls } = createHarness({ isTrustedSender: () => false });
  const result = await handoff({ sender: 'untrusted' }, validDraft);

  assert.equal(result.ok, false);
  assert.equal(result.code, 'EMAIL_UNTRUSTED_SENDER');
  assert.deepEqual(calls, []);
});

test('rejects handoff when the shared window is not running Brightdesk Pages', async () => {
  const { handoff, calls } = createHarness({ isPagesApp: () => false });
  const result = await handoff({ sender: 'trusted' }, validDraft);

  assert.equal(result.ok, false);
  assert.equal(result.code, 'EMAIL_PAGES_ONLY');
  assert.deepEqual(calls, []);
});

test('does not call the operating system for an invalid draft', async () => {
  const { handoff, calls } = createHarness();
  const result = await handoff({ sender: 'trusted' }, {
    ...validDraft,
    subject: 'Report\r\nBcc:attacker@example.com'
  });

  assert.equal(result.ok, false);
  assert.equal(result.code, 'EMAIL_INVALID_HEADER');
  assert.deepEqual(calls, []);
});

test('opens only a validated mailto URI and returns an honest handoff result', async () => {
  const { handoff, calls } = createHarness();
  const result = await handoff({ sender: 'trusted' }, {
    ...validDraft,
    attachments: [{
      attachmentId: 'att-1',
      fileName: 'report.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 100
    }]
  });

  assert.equal(calls.length, 1);
  assert.match(calls[0], /^mailto:reader@example\.com\?/);
  assert.equal(result.ok, true);
  assert.equal(result.attachmentsRequireManualAdd, true);
  assert.match(result.message, /add.*attachments manually/i);
  assert.doesNotMatch(result.message, /sent|delivered/i);
});

test('does not claim success when the operating system rejects the mailto handoff', async () => {
  const { handoff, calls } = createHarness({
    openExternal: async uri => {
      calls.push(uri);
      throw new Error('OS mail handler failed');
    }
  });
  const result = await handoff({ sender: 'trusted' }, validDraft);

  assert.equal(result.ok, false);
  assert.equal(result.code, 'EMAIL_OPEN_FAILED');
  assert.match(result.message, /could not open/i);
  assert.equal(calls.length, 1);
});

test('requires explicit trusted host capabilities when constructing the bridge', () => {
  assert.throws(() => createDefaultMailHandoff({}), /openExternal/);
  assert.throws(() => createDefaultMailHandoff({
    openExternal: async () => {}
  }), /isTrustedSender/);
});
