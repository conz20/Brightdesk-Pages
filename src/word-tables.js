'use strict';

// Carries the room around the words in the boxes of a Word table into Pages.

const TWIPS_PER_PIXEL = 15;
const MAX_ROOM = 200;
const MAX_STYLE_DEPTH = 30;
const SIDES = ['top', 'right', 'bottom', 'left'];
// What Word uses when neither the table nor its style says anything.
const USUAL = { top: 0, right: 108, bottom: 0, left: 108 };

function tablesOf(blocks, found = []) {
  for (const block of blocks || []) {
    if (block?.kind !== 'table') continue;
    found.push(block);
    for (const row of block.rows || []) for (const cell of row.cells || []) tablesOf(cell.blocks, found);
  }
  return found;
}

function countTables(element) {
  return (element?.type === 'table' ? 1 : 0) + (element?.children || []).reduce((total, child) => total + countTables(child), 0);
}

function roomOf(table, styles) {
  const steps = [];
  for (let style = styles.get(table.properties?.styleId); style && steps.length < MAX_STYLE_DEPTH; style = styles.get(style.basedOn)) steps.unshift(style.cellMargins);
  const margins = Object.assign({}, USUAL, ...steps, table.properties?.cellMargins);
  return SIDES.map(side => Math.min(MAX_ROOM, Math.max(0, Math.round((margins[side] / TWIPS_PER_PIXEL) * 10) / 10))).join(' ');
}

function createWordTables(model) {
  const styles = new Map((model?.styles || []).filter(style => style.type === 'table').map(style => [style.styleId, style]));
  const rooms = tablesOf(model?.body?.blocks).map(table => roomOf(table, styles));
  return {
    // The tables come in the same order as in the file. If some are missing, none is given another one's room.
    transformDocument(document) {
      if (countTables(document) !== rooms.length) rooms.length = 0;
      return document;
    },
    finish(html) {
      let at = 0;
      return rooms.length ? html.replaceAll('<table>', () => `<table data-pages-room="${rooms[at++] ?? rooms.at(-1)}">`) : html;
    }
  };
}

module.exports = { createWordTables };
