'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const mailMerge = require('../src/pages-mail-merge');

test('parses ordinary CSV headers and recipient records', () => {
  const result = mailMerge.parseDelimitedText('Email,First name,City\r\na@example.com,Ada,Sydney\r\nb@example.com,Grace,Perth');
  assert.deepEqual(result.headers, ['Email', 'First name', 'City']);
  assert.equal(result.records.length, 2);
  assert.equal(result.records[0].Email, 'a@example.com');
  assert.equal(result.records[1].City, 'Perth');
  assert.equal(result.delimiter, ',');
});

test('parses quoted commas, escaped quotes and line breaks inside CSV fields', () => {
  const source = 'Email,Name,Note\nada@example.com,"Lovelace, Ada","Line one\nLine ""two"""';
  const result = mailMerge.parseDelimitedText(source);
  assert.equal(result.records[0].Name, 'Lovelace, Ada');
  assert.equal(result.records[0].Note, 'Line one\nLine "two"');
});

test('parses tab and semicolon separated sources and strips a UTF-8 BOM', () => {
  const tab = mailMerge.parseDelimitedText('\uFEFFEmail\tFirst name\nada@example.com\tAda');
  const semicolon = mailMerge.parseDelimitedText('Email;First name\nada@example.com;Ada');
  assert.equal(tab.delimiter, '\t');
  assert.equal(tab.records[0]['First name'], 'Ada');
  assert.equal(semicolon.delimiter, ';');
  assert.equal(semicolon.records[0].Email, 'ada@example.com');
});

test('allows an explicitly selected supported delimiter', () => {
  const result = mailMerge.parseDelimitedText('Email|Name\na@example.com|Ada', { delimiter: '|' });
  assert.deepEqual(result.headers, ['Email', 'Name']);
  assert.equal(result.records[0].Name, 'Ada');
  assert.equal(result.delimiter, '|');
});

test('skips blank rows but preserves data-cell whitespace', () => {
  const result = mailMerge.parseDelimitedText('Email,Name\n\na@example.com, Ada \n  ,  \n');
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].Name, ' Ada ');
});

test('rejects duplicate or empty headers instead of silently overwriting recipient fields', () => {
  assert.throws(() => mailMerge.parseDelimitedText('Email,email\na@example.com,b@example.com'), /duplicate header/i);
  assert.throws(() => mailMerge.parseDelimitedText('Email,,City\na@example.com,A,Sydney'), /empty header/i);
});

test('rejects malformed CSV quoting and rows with the wrong number of fields', () => {
  assert.throws(() => mailMerge.parseDelimitedText('Email,Name\na@example.com,"Ada'), /unterminated quoted field/i);
  assert.throws(() => mailMerge.parseDelimitedText('Email,Name\na@example.com,Ada,Extra'), /more fields than headers/i);
  assert.throws(() => mailMerge.parseDelimitedText('Email,Name\na@example.com'), /fewer fields than headers/i);
  assert.throws(() => mailMerge.parseDelimitedText('Email,Name\na@example.com,Ada"X'), /unexpected quote/i);
});

test('enforces source size, row, column and cell limits', () => {
  assert.throws(() => mailMerge.parseDelimitedText('x'.repeat(mailMerge.LIMITS.maxSourceCharacters + 1)), /source is too large/i);
  assert.throws(() => mailMerge.parseDelimitedText('A\n' + Array(mailMerge.LIMITS.maxRecords + 2).fill('x').join('\n')), /too many recipient records/i);
  assert.throws(() => mailMerge.parseDelimitedText(Array(mailMerge.LIMITS.maxColumns + 1).fill('x').join(',') + '\n' + Array(mailMerge.LIMITS.maxColumns + 1).fill('y').join(',')), /too many columns/i);
  assert.throws(() => mailMerge.parseDelimitedText('A\n' + 'x'.repeat(mailMerge.LIMITS.maxCellCharacters + 1)), /cell is too large/i);
});

test('validates a selected email field and marks invalid and duplicate recipients', () => {
  const { records } = mailMerge.parseDelimitedText('Email,Name\nada@example.com,Ada\nINVALID,Nope\nada@example.com,Ada again\n,Missing');
  const result = mailMerge.validateRecipients(records, 'Email');
  assert.equal(result.total, 4);
  assert.equal(result.valid.length, 2);
  assert.equal(result.invalid.length, 2);
  assert.equal(result.valid[0].email, 'ada@example.com');
  assert.equal(result.valid[1].duplicate, true);
  assert.equal(result.invalid[0].sourceRow, 3);
  assert.match(result.invalid[1].reason, /missing/i);
});

test('email-field mapping is matched without case sensitivity but must exist', () => {
  const { records } = mailMerge.parseDelimitedText('Email address,Name\na@example.com,Ada');
  assert.equal(mailMerge.validateRecipients(records, 'EMAIL ADDRESS').valid.length, 1);
  assert.throws(() => mailMerge.validateRecipients(records, 'Recipient'), /email column was not found/i);
  assert.throws(() => mailMerge.validateRecipients(null, 'Email'), /records must be an array/i);
});

test('renders merge fields case-insensitively and preserves non-matching placeholders', () => {
  const result = mailMerge.mergeTemplate('Hello {{ First name }}, your city is {{CITY}}. Ref: {{Unknown}}.', {
    'First name': 'Ada',
    City: 'London'
  });
  assert.equal(result.text, 'Hello Ada, your city is London. Ref: {{Unknown}}.');
  assert.deepEqual(result.unresolvedFields, ['Unknown']);
});

test('merge templates safely treat replacement values as literal text', () => {
  const result = mailMerge.mergeTemplate('Dear {{Name}}', { Name: '$& $1 {{Injected}} <tag>' });
  assert.equal(result.text, 'Dear $& $1 {{Injected}} <tag>');
  assert.deepEqual(result.unresolvedFields, []);
});

test('rejects invalid template and recipient values', () => {
  assert.throws(() => mailMerge.mergeTemplate(null, {}), /template must be text/i);
  assert.throws(() => mailMerge.mergeTemplate('{{Name}}', null), /recipient must be an object/i);
  assert.throws(() => mailMerge.validateRecipients([], ''), /email column is required/i);
});
