'use strict';

// Spacing has tests of its own. The tests about fonts and comments compare the paragraphs without it.
const withoutSpacing = html => html.replaceAll(/<(p|h[1-6]|li) style="[^"]*">/g, '<$1>');

module.exports = { withoutSpacing };
