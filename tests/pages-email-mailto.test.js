'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDefaultMailto } = require('../src/pages-email-mailto');

test('builds a safe mailto URI with separate To, Cc and Bcc recipient groups', () => {
  const result = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    cc: [{ address: 'copy@example.com' }],
    bcc: [{ address: 'blind@example.com' }],
    subject: 'Quarterly report',
    textBody: 'Please review the latest report.'
  });

  assert.equal(result.ok, true);
  assert.match(result.url, /^mailto:reader@example\.com\?/);
  assert.match(result.url, /cc=copy%40example\.com/);
  assert.match(result.url, /bcc=blind%40example\.com/);
  assert.match(result.url, /subject=Quarterly%20report/);
  assert.match(result.url, /body=Please%20review%20the%20latest%20report\./);
  assert.equal(result.attachmentsRequireManualAdd, false);
});

test('rejects malformed addresses and control characters in mail headers', () => {
  const invalidAddress = buildDefaultMailto({
    to: [{ address: 'reader@@example.com' }],
    subject: 'Report',
    textBody: 'Hello'
  });
  assert.equal(invalidAddress.ok, false);
  assert.equal(invalidAddress.code, 'EMAIL_INVALID_ADDRESS');

  const injectedSubject = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report\r\nBcc: attacker@example.com',
    textBody: 'Hello'
  });
  assert.equal(injectedSubject.ok, false);
  assert.equal(injectedSubject.code, 'EMAIL_INVALID_HEADER');

  const injectedRecipient = buildDefaultMailto({
    to: [{ address: 'reader@example.com\r\nBcc:attacker@example.com' }],
    subject: 'Report',
    textBody: 'Hello'
  });
  assert.equal(injectedRecipient.ok, false);
  assert.equal(injectedRecipient.code, 'EMAIL_INVALID_ADDRESS');
});

test('normalises message newlines but rejects other C0 and C1 control characters', () => {
  const result = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report',
    textBody: 'First line\r\nSecond line\nThird line'
  });
  assert.equal(result.ok, true);
  assert.match(result.url, /First%20line%0D%0ASecond%20line%0D%0AThird%20line/);

  const invalid = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report',
    textBody: 'First line' + String.fromCharCode(0x85) + 'Injected'
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, 'EMAIL_INVALID_BODY');
});

test('selected attachments are never read or encoded into mailto and require manual addition', () => {
  const result = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report',
    textBody: 'Please see the report.',
    attachments: [{
      attachmentId: 'attachment-1',
      fileName: 'annual-report.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 2048
    }]
  });

  assert.equal(result.ok, true);
  assert.equal(result.attachmentsRequireManualAdd, true);
  assert.doesNotMatch(result.url, /annual-report|attachment-1|filePath|contentType/i);
});

test('bounds recipients, subject, message size and final mailto URL length', () => {
  const tooMany = buildDefaultMailto({
    to: Array.from({ length: 11 }, (_, index) => ({ address: 'reader' + index + '@example.com' })),
    subject: 'Report',
    textBody: 'Hello'
  });
  assert.equal(tooMany.ok, false);
  assert.equal(tooMany.code, 'EMAIL_RECIPIENT_LIMIT');

  const tooLong = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report',
    textBody: 'x'.repeat(6000)
  });
  assert.equal(tooLong.ok, false);
  assert.equal(tooLong.code, 'EMAIL_MESSAGE_TOO_LONG');

  const longDomain = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(61)].join('.');
  const tooManyRecipients = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    cc: Array.from({ length: 9 }, (_, index) => ({
      address: 'a'.repeat(63) + String(index) + '@' + longDomain
    })),
    subject: 'Report',
    textBody: 'Hello'
  });
  assert.equal(tooManyRecipients.ok, false);
  assert.equal(tooManyRecipients.code, 'EMAIL_MAILTO_TOO_LONG');
});

test('rejects unknown fields rather than forwarding unreviewed or credential data', () => {
  const result = buildDefaultMailto({
    to: [{ address: 'reader@example.com' }],
    subject: 'Report',
    textBody: 'Hello',
    accessToken: 'must-not-be-forwarded'
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'EMAIL_UNSUPPORTED_FIELD');
});

test('encodes reserved characters in the recipient local part without creating URI parameters', () => {
  const result = buildDefaultMailto({
    to: [{ address: 'reader?subject=bad#fragment@example.com' }],
    subject: 'Safe subject',
    textBody: 'Hello'
  });
  assert.equal(result.ok, true);
  assert.match(result.url, /^mailto:reader%3Fsubject%3Dbad%23fragment@example\.com\?/);
  assert.equal((result.url.match(/\?/g) || []).length, 1);
});

test('rejects malformed dotted local parts and overlong email addresses', () => {
  for (const address of [
    '.reader@example.com',
    'reader.@example.com',
    'read..er@example.com',
    'a'.repeat(65) + '@example.com',
    'reader@' + 'a'.repeat(64) + '.example'
  ]) {
    const result = buildDefaultMailto({
      to: [{ address }],
      subject: 'Safe subject',
      textBody: 'Hello'
    });
    assert.equal(result.ok, false, address);
    assert.equal(result.code, 'EMAIL_INVALID_ADDRESS', address);
  }
});
