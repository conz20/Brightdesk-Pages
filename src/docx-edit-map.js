'use strict';

const { validateWordprocessingModel } = require('./docx-wordprocessing-model');

function unsupported(reason) {
  return { supported: false, reason, bindings: [], edits: [] };
}

function expectedParagraphTag(paragraph) {
  const styleId = String(paragraph.paragraphProperties?.styleId || '');
  const normalizedId = styleId.replace(/[^a-z0-9]/gi, '').toLowerCase();
  if (!styleId || normalizedId === 'normal') return 'p';
  const heading = normalizedId.match(/^heading([1-3])$/);
  if (heading) return 'h' + heading[1];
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

function validateSimpleSourceBlocks(blocks, paragraphs, allowTable) {
  if (!Array.isArray(blocks)) return { error: 'The Word document contains an invalid block collection.' };
  const shape = [];
  for (const block of blocks) {
    if (block?.kind === 'paragraph') {
      const run = getSimpleSourceRun(block);
      if (!run) {
        return { error: 'This document contains formatting or Word structures outside the safe text-edit mapping.' };
      }
      const paragraphIndex = paragraphs.length;
      const tagName = expectedParagraphTag(block);
      if (!tagName) {
        return { error: 'This document contains a paragraph style outside the safe text-edit mapping.' };
      }
      const entry = { kind: 'paragraph', paragraph: block, run, paragraphIndex, tagName };
      paragraphs.push(entry);
      shape.push(entry);
      continue;
    }

    if (block?.kind !== 'table' || !allowTable ||
        !Array.isArray(block.rows) || block.rows.length === 0) {
      return { error: 'Only simple Word paragraphs and unchanged, simple tables can use the safe text-edit mapping.' };
    }

    const rows = [];
    for (const row of block.rows) {
      if (!row || !Array.isArray(row.cells) || row.cells.length === 0) {
        return { error: 'This Word table has an unsupported row or cell structure.' };
      }
      const cells = [];
      for (const cell of row.cells) {
        if (!cell || !Array.isArray(cell.blocks) || cell.blocks.length === 0) {
          return { error: 'This Word table contains an empty or unsupported cell.' };
        }
        if (cell.properties?.verticalMerge !== undefined || cell.properties?.horizontalMerge !== undefined) {
          return { error: 'Merged Word table cells are outside the safe text-edit mapping.' };
        }
        const cellBlocks = validateSimpleSourceBlocks(cell.blocks, paragraphs, false);
        if (cellBlocks.error || cellBlocks.shape.some(item => item.kind !== 'paragraph')) {
          return { error: cellBlocks.error || 'Nested tables are outside the safe text-edit mapping.' };
        }
        cells.push({ blocks: cellBlocks.shape, gridSpan: Number(cell.properties?.gridSpan) || 1 });
      }
      rows.push({ cells });
    }
    shape.push({ kind: 'table', rows });
  }
  return { shape };
}

function validateSimpleSourceModel(value) {
  let source;
  try { source = validateWordprocessingModel(value); }
  catch { return { error: 'The retained Word document source model is invalid.' }; }
  if (!Array.isArray(source.body.blocks) || source.body.blocks.length === 0) {
    return { error: 'The Word document has no supported body paragraphs.' };
  }
  const paragraphs = [];
  const result = validateSimpleSourceBlocks(source.body.blocks, paragraphs, true);
  if (result.error) return result;
  if (paragraphs.length === 0) {
    return { error: 'The Word document contains no editable simple text paragraphs.' };
  }
  return { source, paragraphs, shape: result.shape };
}

function isSimpleProjectionParagraph(item) {
  return Boolean(item && typeof item === 'object' &&
    (item.kind === undefined || item.kind === 'paragraph') &&
    typeof item.tagName === 'string' &&
    ['p', 'h1', 'h2', 'h3'].includes(item.tagName.toLowerCase()) &&
    typeof item.text === 'string' &&
    item.simpleText === true);
}

function compareProjectionBlocks(sourceBlocks, projectionBlocks, options) {
  if (!Array.isArray(sourceBlocks) || !Array.isArray(projectionBlocks) ||
      sourceBlocks.length !== projectionBlocks.length) {
    return { error: 'The editor block, table or cell structure no longer matches the original Word document.' };
  }
  for (let index = 0; index < sourceBlocks.length; index++) {
    const sourceBlock = sourceBlocks[index];
    const projectedBlock = projectionBlocks[index];
    if (sourceBlock.kind === 'paragraph') {
      if (!isSimpleProjectionParagraph(projectedBlock)) {
        const kind = projectedBlock?.kind === undefined ? 'missing' : String(projectedBlock.kind);
        const tag = projectedBlock?.tagName === undefined ? 'missing' : String(projectedBlock.tagName);
        const simple = projectedBlock?.simpleText === true ? 'true' : 'false';
        const textType = typeof projectedBlock?.text;
        return { error: 'The editor paragraph projection at block ' + index +
          ' is unsupported (kind=' + kind + ', tag=' + tag + ', simpleText=' + simple + ', text=' + textType + ').' };
      }
      if (projectedBlock.tagName.toLowerCase() !== sourceBlock.tagName) {
        return { error: 'An editor paragraph changed its original Word paragraph style.' };
      }
      if (options.requireSourceIndex && projectedBlock.sourceParagraphIndex !== sourceBlock.paragraphIndex) {
        return { error: 'An editor paragraph source marker does not match its original Word paragraph position.' };
      }
      if (!options.requireSourceIndex && projectedBlock.sourceParagraphIndex !== undefined &&
          projectedBlock.sourceParagraphIndex !== sourceBlock.paragraphIndex) {
        return { error: 'An editor paragraph source marker does not match its original Word paragraph position.' };
      }
      if (options.requireOriginalText && projectedBlock.text !== sourceBlock.run.text) {
        return { error: 'The editor projection does not exactly match the original simple Word paragraphs.' };
      }
      if (/[\t\r\n]/u.test(projectedBlock.text)) {
        return { error: 'Tabs and line breaks require structural Word editing and are outside this text-only mapping.' };
      }
      if (typeof projectedBlock.text !== 'string') {
        return { error: 'The editor paragraph contains an unsupported text value.' };
      }
      continue;
    }

    if (sourceBlock.kind !== 'table' || !projectedBlock || projectedBlock.kind !== 'table' ||
        !Array.isArray(projectedBlock.rows) || projectedBlock.rows.length !== sourceBlock.rows.length) {
      return { error: 'The editor table rows no longer match the original Word table.' };
    }
    for (let rowIndex = 0; rowIndex < sourceBlock.rows.length; rowIndex++) {
      const sourceRow = sourceBlock.rows[rowIndex];
      const projectedRow = projectedBlock.rows[rowIndex];
      if (!projectedRow || !Array.isArray(projectedRow.cells) ||
          projectedRow.cells.length !== sourceRow.cells.length) {
        return { error: 'The editor table cells no longer match the original Word table.' };
      }
      for (let cellIndex = 0; cellIndex < sourceRow.cells.length; cellIndex++) {
        const sourceCell = sourceRow.cells[cellIndex];
        const projectedCell = projectedRow.cells[cellIndex];
        const expectedGridSpan = sourceCell.gridSpan || 1;
        const actualGridSpan = Number(projectedCell?.colSpan) || 1;
        if (actualGridSpan !== expectedGridSpan) {
          return { error: 'The editor table cell span no longer matches the original Word table.' };
        }
        if (!projectedCell || !Array.isArray(projectedCell.blocks)) {
          return { error: 'The editor table cell contents no longer match the original Word table.' };
        }
        const cellResult = compareProjectionBlocks(sourceCell.blocks, projectedCell.blocks, options);
        if (cellResult.error) return cellResult;
      }
    }
  }
  return { error: null };
}

function createDocxSourceParagraphBindings(model, projection) {
  const validated = validateSimpleSourceModel(model);
  if (validated.error) return unsupported(validated.error);
  const comparison = compareProjectionBlocks(validated.shape, projection, {
    requireOriginalText: true,
    requireSourceIndex: false
  });
  if (comparison.error) return unsupported(comparison.error);
  return {
    supported: true,
    reason: null,
    bindings: validated.paragraphs.map(item => ({
      sourceParagraphIndex: item.paragraphIndex,
      sourceRunIndex: 0,
      tagName: item.tagName
    }))
  };
}

function buildDocxTextEditsFromProjection(model, projection) {
  const validated = validateSimpleSourceModel(model);
  if (validated.error) return unsupported(validated.error);
  const comparison = compareProjectionBlocks(validated.shape, projection, {
    requireOriginalText: false,
    requireSourceIndex: true
  });
  if (comparison.error) return unsupported(comparison.error);

  const projectedParagraphs = [];
  const collect = blocks => {
    for (const block of blocks) {
      if (block.kind !== 'table') projectedParagraphs.push(block);
      else for (const row of block.rows) {
        for (const cell of row.cells) collect(cell.blocks);
      }
    }
  };
  collect(projection);

  const edits = [];
  for (const source of validated.paragraphs) {
    const item = projectedParagraphs[source.paragraphIndex];
    if (item.text !== source.run.text) {
      edits.push({
        paragraphIndex: source.paragraphIndex,
        runIndex: 0,
        expectedText: source.run.text,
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
