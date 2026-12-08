'use strict';

const EMPTY_REVIEW_COMMENTS = Object.freeze({ schemaVersion: 1, threads: Object.freeze([]) });
const MAX_THREADS = 250;
const MAX_MESSAGES_PER_THREAD = 50;
const MAX_TOTAL_MESSAGES = 1000;
const MAX_MESSAGE_LENGTH = 5000;
const MAX_QUOTE_LENGTH = 2000;
const MAX_CONTEXT_LENGTH = 80;
const MAX_BLOCK_TEXT_LENGTH = 1_000_000;
const BLOCK_ID_PATTERN = /^pages-block-[a-z0-9][a-z0-9-]{0,63}$/;
const THREAD_ID_PATTERN = /^pages-thread-[a-z0-9][a-z0-9-]{0,63}$/;
const MESSAGE_ID_PATTERN = /^pages-message-[a-z0-9][a-z0-9-]{0,63}$/;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeTimestamp(value) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString();
}

function normalizeMessageText(value) {
  if (typeof value !== 'string') return null;
  const text = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!text || text.length > MAX_MESSAGE_LENGTH) return null;
  return text;
}

function normalizeAnchor(value) {
  if (!isPlainObject(value) || value.kind !== 'text-range') return null;
  if (typeof value.blockId !== 'string' || !BLOCK_ID_PATTERN.test(value.blockId)) return null;
  if (!Number.isSafeInteger(value.startOffset) || !Number.isSafeInteger(value.endOffset) ||
      value.startOffset < 0 || value.endOffset <= value.startOffset ||
      value.endOffset > MAX_BLOCK_TEXT_LENGTH) return null;
  if (typeof value.quote !== 'string' || !value.quote || value.quote.length > MAX_QUOTE_LENGTH ||
      value.quote.length !== value.endOffset - value.startOffset) return null;
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value.quote)) return null;
  if (typeof value.prefix !== 'string' || value.prefix.length > MAX_CONTEXT_LENGTH ||
      typeof value.suffix !== 'string' || value.suffix.length > MAX_CONTEXT_LENGTH) return null;
  return {
    kind: 'text-range',
    blockId: value.blockId,
    startOffset: value.startOffset,
    endOffset: value.endOffset,
    quote: value.quote,
    prefix: value.prefix,
    suffix: value.suffix
  };
}

function normaliseReviewComments(value) {
  if (!isPlainObject(value) || value.schemaVersion !== 1 ||
      !Array.isArray(value.threads) || value.threads.length > MAX_THREADS) return null;

  const threadIds = new Set();
  const messageIds = new Set();
  let totalMessages = 0;
  const threads = [];

  for (const item of value.threads) {
    if (!isPlainObject(item) || typeof item.id !== 'string' ||
        !THREAD_ID_PATTERN.test(item.id) || threadIds.has(item.id)) return null;
    threadIds.add(item.id);

    const anchor = normalizeAnchor(item.anchor);
    const createdAt = normalizeTimestamp(item.createdAt);
    const updatedAt = normalizeTimestamp(item.updatedAt);
    if (!anchor || !createdAt || !updatedAt || Date.parse(updatedAt) < Date.parse(createdAt) ||
        typeof item.resolved !== 'boolean' || !Array.isArray(item.messages) ||
        item.messages.length < 1 || item.messages.length > MAX_MESSAGES_PER_THREAD) return null;

    const messages = [];
    let previousMessageAt = Date.parse(createdAt);
    for (const message of item.messages) {
      if (!isPlainObject(message) || typeof message.id !== 'string' ||
          !MESSAGE_ID_PATTERN.test(message.id) || messageIds.has(message.id)) return null;
      messageIds.add(message.id);
      const text = normalizeMessageText(message.text);
      const messageCreatedAt = normalizeTimestamp(message.createdAt);
      if (!text || !messageCreatedAt || Date.parse(messageCreatedAt) < previousMessageAt ||
          Date.parse(messageCreatedAt) > Date.parse(updatedAt)) return null;
      previousMessageAt = Date.parse(messageCreatedAt);
      messages.push({ id: message.id, text, createdAt: messageCreatedAt });
      totalMessages++;
      if (totalMessages > MAX_TOTAL_MESSAGES) return null;
    }
    if (Date.parse(updatedAt) < previousMessageAt) return null;

    threads.push({
      id: item.id,
      anchor,
      resolved: item.resolved,
      createdAt,
      updatedAt,
      messages
    });
  }

  return { schemaVersion: 1, threads };
}

function createTextAnchor(input) {
  if (!isPlainObject(input) || typeof input.blockId !== 'string' ||
      !BLOCK_ID_PATTERN.test(input.blockId) || typeof input.text !== 'string' ||
      input.text.length > MAX_BLOCK_TEXT_LENGTH ||
      !Number.isSafeInteger(input.startOffset) || !Number.isSafeInteger(input.endOffset) ||
      input.startOffset < 0 || input.endOffset <= input.startOffset ||
      input.endOffset > input.text.length) return null;

  const quote = input.text.slice(input.startOffset, input.endOffset);
  if (!quote || quote.length > MAX_QUOTE_LENGTH ||
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(quote)) return null;

  return {
    kind: 'text-range',
    blockId: input.blockId,
    startOffset: input.startOffset,
    endOffset: input.endOffset,
    quote,
    prefix: input.text.slice(Math.max(0, input.startOffset - MAX_CONTEXT_LENGTH), input.startOffset),
    suffix: input.text.slice(input.endOffset, input.endOffset + MAX_CONTEXT_LENGTH)
  };
}

function resolveTextAnchor(anchorValue, block) {
  const anchor = normalizeAnchor(anchorValue);
  if (!anchor || !isPlainObject(block) || typeof block.blockId !== 'string' ||
      typeof block.text !== 'string' || block.text.length > MAX_BLOCK_TEXT_LENGTH) {
    return { status: 'invalid-anchor' };
  }
  if (block.blockId !== anchor.blockId) return { status: 'missing-block' };

  const text = block.text;
  if (text.slice(anchor.startOffset, anchor.endOffset) === anchor.quote) {
    return { status: 'exact', startOffset: anchor.startOffset, endOffset: anchor.endOffset };
  }

  const candidates = [];
  let offset = text.indexOf(anchor.quote);
  while (offset !== -1) {
    const endOffset = offset + anchor.quote.length;
    const prefixMatches = text.slice(Math.max(0, offset - anchor.prefix.length), offset) === anchor.prefix;
    const suffixMatches = text.slice(endOffset, endOffset + anchor.suffix.length) === anchor.suffix;
    const score = Number(prefixMatches) + Number(suffixMatches);
    candidates.push({ startOffset: offset, endOffset, score });
    offset = text.indexOf(anchor.quote, offset + 1);
  }
  if (!candidates.length) return { status: 'orphaned' };

  const bestScore = Math.max(...candidates.map(candidate => candidate.score));
  const best = candidates.filter(candidate => candidate.score === bestScore);
  if (bestScore === 0) {
    return candidates.length > 1 ? { status: 'ambiguous' } : { status: 'orphaned' };
  }
  if (best.length !== 1) return { status: 'ambiguous' };
  return {
    status: 'relocated',
    startOffset: best[0].startOffset,
    endOffset: best[0].endOffset
  };
}

const api = {
  EMPTY_REVIEW_COMMENTS,
  normaliseReviewComments,
  createTextAnchor,
  resolveTextAnchor
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskPagesReviewComments = api;
