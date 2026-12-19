// What a comment and a tracked change look like inside a Pages document. Used by the window and by Word export.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesReview = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MAX_TEXT = 5000;
  const MAX_REPLIES = 100;

  const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  const isName = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 80 && !/\p{Cc}/u.test(value);
  const isWords = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_TEXT;
  const hasOnly = (value, names) =>
    value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === names.length && names.every(name => name in value);
  const isSaid = value => isName(value.by) && isTime(value.at) && isWords(value.text);

  // A comment travels with the words it is about, so saving, recovery and undo all keep it.
  function readComment(value) {
    let comment;
    try {
      comment = JSON.parse(value);
    } catch {
      return null;
    }
    const sound =
      hasOnly(comment, ['id', 'by', 'at', 'text', 'done', 'replies']) &&
      typeof comment.id === 'string' &&
      /^[\w-]{1,64}$/.test(comment.id) &&
      typeof comment.done === 'boolean' &&
      isSaid(comment) &&
      Array.isArray(comment.replies) &&
      comment.replies.length <= MAX_REPLIES &&
      comment.replies.every(reply => hasOnly(reply, ['by', 'at', 'text']) && isSaid(reply));
    return sound ? comment : null;
  }
  const writeComment = ({ id, by, at, text, done, replies }) => JSON.stringify({ id, by, at, text, done, replies });

  function isReviewAttribute(tagName, name, value) {
    if (tagName === 'SPAN') return name === 'data-pages-comment' && readComment(value) !== null;
    if (tagName !== 'INS' && tagName !== 'DEL') return false;
    return (name === 'data-by' && isName(value)) || (name === 'datetime' && isTime(value));
  }

  const changeOf = element => ({
    kind: element.tagName === 'INS' ? 'insert' : 'delete',
    by: isName(element.getAttribute('data-by')) ? element.getAttribute('data-by') : 'Unknown',
    at: isTime(element.getAttribute('datetime')) ? element.getAttribute('datetime') : new Date(0).toISOString()
  });

  // The words of one paragraph in order, each with its look, its change and its comments.
  function readRuns(paragraph) {
    const runs = [];
    const walk = (node, look) => {
      if (node.nodeType === 3) {
        if (node.textContent) runs.push({ ...look, text: node.textContent });
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      const comment = tag === 'SPAN' ? readComment(node.getAttribute('data-pages-comment')) : null;
      const next = {
        bold: look.bold || tag === 'B' || tag === 'STRONG',
        italic: look.italic || tag === 'I' || tag === 'EM',
        underline: look.underline || tag === 'U',
        comments: comment ? [...look.comments, comment] : look.comments
      };
      const change = tag === 'INS' || tag === 'DEL' ? changeOf(node) : look.change;
      if (change) next.change = change;
      [...node.childNodes].forEach(child => walk(child, next));
    };
    [...paragraph.childNodes].forEach(child =>
      walk(child, {
        bold: false,
        italic: false,
        underline: false,
        comments: []
      })
    );
    return runs;
  }

  function groupChanges(changes, touch, byOf) {
    const groups = [];
    changes.forEach(change => {
      const last = groups.at(-1)?.at(-1);
      if (last && last.tagName === change.tagName && byOf(last) === byOf(change) && touch(last, change)) groups.at(-1).push(change);
      else groups.push([change]);
    });
    return groups;
  }

  /* ---------- Word ---------- */
  // Word runs come from the window, so they are checked before they are written.
  function isSoundRun(run) {
    return (
      run !== null &&
      typeof run === 'object' &&
      typeof run.text === 'string' &&
      Array.isArray(run.comments) &&
      run.comments.every(comment => readComment(JSON.stringify(comment)) !== null) &&
      (run.change === undefined || (['insert', 'delete'].includes(run.change?.kind) && isName(run.change.by) && isTime(run.change.at)))
    );
  }

  // Turns blocks of runs into Word paragraph contents. Returns null for a block that only has plain text.
  function createWordWriter(docx, blocks) {
    const places = new Map();
    blocks.forEach((block, blockIndex) => {
      if (block.runs === undefined) return;
      if (!Array.isArray(block.runs) || !block.runs.every(isSoundRun)) throw new Error('The document contains a review mark that cannot be saved to Word.');
      block.runs.forEach((run, runIndex) =>
        run.comments.forEach(comment => {
          const here = `${blockIndex}:${runIndex}`;
          const place = places.get(comment.id);
          if (place) place.last = here;
          else places.set(comment.id, { comment, first: here, last: here });
        })
      );
    });
    const notes = [];
    const note = ({ by, at, text }) => {
      notes.push({
        id: notes.length,
        author: by,
        date: new Date(at),
        children: text.split('\n').map(line => new docx.Paragraph({ children: [new docx.TextRun(line)] }))
      });
      return notes.length - 1;
    };
    // Word keeps a reply as another comment on the same words.
    for (const place of places.values()) place.numbers = [place.comment, ...place.comment.replies].map(note);
    let changes = 0;
    const write = run => {
      const look = {
        text: run.text,
        bold: run.bold === true,
        italics: run.italic === true,
        underline: run.underline === true ? {} : undefined
      };
      if (!run.change) return new docx.TextRun(look);
      changes += 1;
      const Run = run.change.kind === 'insert' ? docx.InsertedTextRun : docx.DeletedTextRun;
      return new Run({
        ...look,
        id: changes,
        author: run.change.by,
        date: run.change.at
      });
    };
    return {
      comments: notes,
      children(block, blockIndex) {
        if (!block.runs) return null;
        return block.runs.flatMap((run, runIndex) => {
          const here = `${blockIndex}:${runIndex}`;
          const numbers = end => [...places.values()].filter(place => place[end] === here).flatMap(place => place.numbers);
          return [
            ...numbers('first').map(id => new docx.CommentRangeStart(id)),
            write(run),
            ...numbers('last').flatMap(id => [new docx.CommentRangeEnd(id), new docx.TextRun({ children: [new docx.CommentReference(id)] })])
          ];
        });
      }
    };
  }

  return Object.freeze({
    readComment,
    writeComment,
    isReviewAttribute,
    isName,
    readRuns,
    groupChanges,
    createWordWriter
  });
});
