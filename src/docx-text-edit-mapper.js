(function attachDocxTextEditMapper(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module !== null && module.exports) module.exports = api;
  if (root && typeof root.document === 'object') root.BrightdeskDocxTextEditMapper = Object.freeze(api);
})(typeof globalThis === 'object' ? globalThis : this, function buildDocxTextEditMapper() {
  'use strict';


function expectedHtmlTag(paragraph, styles) {
  const styleId = paragraph.paragraphProperties?.styleId;
  if (!styleId || styleId.toLowerCase() === 'normal') return 'p';

  const style = styles.find(item => item.styleId === styleId);
  const identity = `${styleId} ${style?.name || ''}`.trim().toLowerCase();
  const heading = identity.match(/\bheading\s*([1-3])\b/);
  if (heading) return `h${heading[1]}`;
  if (/\btitle\b/.test(identity)) return 'h1';
  if (/\bsubtitle\b/.test(identity)) return 'h2';
  return null;
}

function hasOnlyStyleProperty(properties) {
  return Object.keys(properties || {}).every(key => key === 'styleId');
}

function mapDocxTextEdits(model, editorBlocks, options = {}) {
  if (!model || typeof model !== 'object' || model.schemaVersion !== 1 ||
      !['strict', 'transitional'].includes(model.conformance) ||
      !model.body || !Array.isArray(model.body.blocks) ||
      !Array.isArray(model.styles)) {
    return { supported: false, reason: 'The original Word source model is not available or is not supported by this editing path.' };
  }
  const source = model;
  if (options.layoutUnchanged !== true) {
    return {
      supported: false,
      reason: 'Page layout or document design settings have changed since the original Word file was opened.'
    };
  }
  if (!Array.isArray(editorBlocks) || !editorBlocks.length) {
    return {
      supported: false,
      reason: 'The current editor content cannot be matched to the original Word paragraphs.'
    };
  }
  if (source.body.blocks.length !== editorBlocks.length) {
    return {
      supported: false,
      reason: 'Paragraphs have been added, removed or structurally changed. This DOCX edit path supports text replacement only.'
    };
  }

  const edits = [];
  for (let paragraphIndex = 0; paragraphIndex < source.body.blocks.length; paragraphIndex++) {
    const paragraph = source.body.blocks[paragraphIndex];
    const current = editorBlocks[paragraphIndex];
    if (!paragraph || paragraph.kind !== 'paragraph' ||
        !hasOnlyStyleProperty(paragraph.paragraphProperties) ||
        paragraph.paragraphProperties?.pageBreakBefore ||
        paragraph.paragraphProperties?.numbering ||
        paragraph.inlines?.length !== 1 ||
        paragraph.inlines[0]?.kind !== 'run') {
      return {
        supported: false,
        reason: 'This Word document contains tables, multiple runs or other structures that this first DOCX text edit path does not change yet.'
      };
    }

    const run = paragraph.inlines[0];
    if (
      Object.keys(run.properties || {}).length > 0 ||
      !Array.isArray(run.items) ||
      run.items.length !== 1 ||
      run.items[0].kind !== 'text' ||
      typeof run.text !== 'string'
    ) {
      return {
        supported: false,
        reason: 'This paragraph contains character formatting or inline Word content outside the supported plain-text edit path.'
      };
    }

    const tag = expectedHtmlTag(paragraph, source.styles);
    if (!tag || !current || current.tag !== tag || current.plainText !== true || typeof current.text !== 'string') {
      return {
        supported: false,
        reason: 'This paragraph’s formatting or structure has changed. DOCX export is blocked rather than rebuilding and losing the original Word formatting.'
      };
    }

    if (current.text !== run.text) {
      edits.push({
        paragraphIndex,
        runIndex: 0,
        expectedText: run.text,
        text: current.text
      });
    }
  }

  return { supported: true, edits };
}

  return { mapDocxTextEdits, expectedHtmlTag };
});
