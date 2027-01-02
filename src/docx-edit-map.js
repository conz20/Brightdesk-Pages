'use strict';

const { validateWordprocessingModel } = require('./docx-wordprocessing-model');
const { paragraphFontStyle } = require('./word-fonts');
const { createParagraphLooks } = require('./word-spacing');

function unsupported(reason) {
  return { supported: false, reason, bindings: [], edits: [] };
}

function expectedParagraphTag(paragraph) {
  const styleId = String(paragraph.paragraphProperties?.styleId || '');
  const normalizedId = styleId.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (!styleId || normalizedId === 'normal') return 'p';
  const heading = normalizedId.match(/^heading([1-3])$/);
  if (heading) return `h${heading[1]}`;
  return null;
}

function getSimpleSourceRun(paragraph) {
  if (!paragraph || paragraph.kind !== 'paragraph' ||
      !Array.isArray(paragraph.inlines) || paragraph.inlines.length !== 1 ||
      !Array.isArray(paragraph.runs) || paragraph.runs.length !== 1 ||
      !Array.isArray(paragraph.hyperlinks) || paragraph.hyperlinks.length !== 0) {
    return null;
  }

  const inline = paragraph.inlines[0];
  const flatRun = paragraph.runs[0];
  if (!inline || inline.kind !== 'run' ||
      !Array.isArray(inline.items) || inline.items.length !== 1 ||
      !inline.items[0] || inline.items[0].kind !== 'text' ||
      typeof inline.items[0].text !== 'string' ||
      inline.items[0].revision !== undefined ||
      inline.items[0].special !== undefined ||
      typeof inline.text !== 'string' ||
      paragraph.plainText !== inline.text ||
      inline.items[0].text !== inline.text ||
      !flatRun || flatRun.text !== inline.text ||
      !Array.isArray(flatRun.items) || flatRun.items.length !== 1 ||
      flatRun.items[0]?.kind !== 'text' || flatRun.items[0]?.text !== inline.text ||
      flatRun.items[0]?.special !== undefined || flatRun.items[0]?.revision !== undefined) {
    return null;
  }

  const properties = inline.properties || {};
  const flatProperties = flatRun.properties || {};
  if (Object.keys(properties).length !== 0 || Object.keys(flatProperties).length !== 0) return null;
  const paragraphProperties = paragraph.paragraphProperties || {};
  if (Object.keys(paragraphProperties).some(key => key !== 'styleId')) return null;
  if (paragraphProperties.styleId !== undefined && paragraphProperties.styleId !== null &&
      typeof paragraphProperties.styleId !== 'string') return null;
  return inline;
}

function validateSimpleSourceModel(value) {
  let source;
  try { source = validateWordprocessingModel(value); }
  catch { return { error: 'The retained Word document source model is invalid.' }; }
  if (!Array.isArray(source.body.blocks) || source.body.blocks.length === 0 ||
      !source.body.blocks.every(block => block?.kind === 'paragraph')) {
    return { error: 'Only simple Word paragraphs can use the safe text-edit mapping.' };
  }
  const runs = [];
  for (const paragraph of source.body.blocks) {
    const run = getSimpleSourceRun(paragraph);
    if (!run) {
      return { error: 'This document contains formatting or Word structures outside the safe text-edit mapping.' };
    }
    runs.push(run);
  }
  return { source, runs };
}

// The words may carry the font the file already gives them, and the paragraph its spacing. Any other look is a
// change this mapping cannot save.
function isSimpleProjectionParagraph(item, source, paragraph, look) {
  return Boolean(item && typeof item === 'object' &&
    (!item.fontStyle || item.fontStyle === paragraphFontStyle(source, paragraph)) &&
    (item.paragraphStyle === undefined || item.paragraphStyle === look) &&
    typeof item.tagName === 'string' &&
    ['p', 'h1', 'h2', 'h3'].includes(item.tagName.toLowerCase()) &&
    typeof item.text === 'string' &&
    item.simpleText === true);
}

function createDocxSourceParagraphBindings(model, projection) {
  const validated = validateSimpleSourceModel(model);
  if (validated.error) return unsupported(validated.error);
  if (!Array.isArray(projection) || projection.length !== validated.runs.length) {
    return unsupported('The editor paragraph structure no longer matches the original Word document.');
  }

  const lookOf = createParagraphLooks(validated.source);
  const bindings = [];
  for (let index = 0; index < projection.length; index++) {
    const item = projection[index];
    const paragraph = validated.source.body.blocks[index];
    const expectedTag = expectedParagraphTag(paragraph);
    if (!expectedTag || !isSimpleProjectionParagraph(item, validated.source, paragraph, lookOf(index)) || item.tagName.toLowerCase() !== expectedTag ||
        item.text !== validated.runs[index].text) {
      return unsupported('The editor projection does not exactly match the original simple Word paragraphs.');
    }
    bindings.push({
      sourceParagraphIndex: index,
      sourceRunIndex: 0,
      tagName: expectedTag
    });
  }
  return { supported: true, reason: null, bindings, edits: [] };
}

function buildDocxTextEditsFromProjection(model, projection) {
  const validated = validateSimpleSourceModel(model);
  if (validated.error) return unsupported(validated.error);
  if (!Array.isArray(projection) || projection.length !== validated.runs.length) {
    return unsupported('The editor paragraph count changed; safe DOCX text editing is unavailable.');
  }

  const lookOf = createParagraphLooks(validated.source);
  const edits = [];
  for (let index = 0; index < projection.length; index++) {
    const item = projection[index];
    const paragraph = validated.source.body.blocks[index];
    const expectedTag = expectedParagraphTag(paragraph, validated.source.styles);
    if (!expectedTag || !isSimpleProjectionParagraph(item, validated.source, paragraph, lookOf(index)) ||
        item.sourceParagraphIndex !== index ||
        item.tagName.toLowerCase() !== expectedTag) {
      return unsupported('The editor paragraphs were added, removed, reordered, reformatted or structurally changed.');
    }
    const expectedText = validated.runs[index].text;
    if (/[\t\r\n]/u.test(item.text)) {
      return unsupported('Tabs and line breaks require structural Word editing and are outside this text-only mapping.');
    }
    if (item.text !== expectedText) {
      edits.push({
        paragraphIndex: index,
        runIndex: 0,
        expectedText,
        text: item.text
      });
    }
  }
  return { supported: true, reason: null, bindings: [], edits };
}

module.exports = {
  createDocxSourceParagraphBindings,
  buildDocxTextEditsFromProjection
};
