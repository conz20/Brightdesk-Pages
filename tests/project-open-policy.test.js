'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { restrictProjectToStandalonePages } = require('../src/project-open-policy');

test('standalone Pages opens only its Pages module from a Brightdesk project', () => {
  const project = {
    title: 'Brightdesk project',
    version: 1,
    docs: {
      pages: { title: 'Letter', html: '<p>Hello</p>' },
      sheets: { title: 'Budget', cells: [['100']] },
      slides: { title: 'Pitch', slides: [{ title: 'Slide' }] },
      notes: { title: 'Notes', text: 'Private note' },
      todo: { title: 'Tasks', tasks: [{ title: 'Task' }] }
    }
  };
  const result = restrictProjectToStandalonePages(project, 'pages');
  assert.equal(result.title, 'Brightdesk project');
  assert.deepEqual(result.docs, { pages: project.docs.pages });
  assert.deepEqual(Object.keys(result.docs), ['pages']);
  assert.equal(project.docs.sheets.title, 'Budget');
});

test('standalone Pages rejects a Brightdesk project without a Pages document', () => {
  assert.throws(
    () => restrictProjectToStandalonePages({ title: 'Other product', docs: { sheets: { cells: [] } } }, 'pages'),
    /does not contain a Pages document/
  );
  assert.throws(
    () => restrictProjectToStandalonePages({ title: 'Malformed', docs: { pages: [] } }, 'pages'),
    /does not contain a Pages document/
  );
});

test('the shared Brightdesk shell retains all project modules outside standalone Pages', () => {
  const project = { title: 'Project', docs: { pages: { title: 'Page' }, sheets: { cells: [] } } };
  assert.equal(restrictProjectToStandalonePages(project, null), project);
  assert.equal(restrictProjectToStandalonePages(project, 'sheets'), project);
});
