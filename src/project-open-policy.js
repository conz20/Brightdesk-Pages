'use strict';

function restrictProjectToStandalonePages(project, selectedProductId) {
  if (selectedProductId !== 'pages') return project;
  const pagesDocument = project?.docs?.pages;
  if (!pagesDocument || typeof pagesDocument !== 'object' || Array.isArray(pagesDocument)) {
    throw new Error('This Brightdesk project does not contain a Pages document.');
  }
  return {
    ...project,
    docs: { pages: pagesDocument }
  };
}

module.exports = { restrictProjectToStandalonePages };
