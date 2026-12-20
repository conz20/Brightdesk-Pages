// Common slips in English that can be told from the words themselves. Each rule says what is wrong and how to put it right.
'use strict';

const keepCase = (from, to) => (/^\p{Lu}/u.test(from) ? to[0].toUpperCase() + to.slice(1) : to);
const PLURAL = '(?:we|they|you)';
const SINGLE = '(?:he|she|it)';
// After these words the plain form is right: "I saw them go", "did she have".
const ASKING =
  /\b(?:did|does|do|can|could|will|would|shall|should|may|might|must|let|make|makes|made|help|helps|saw|see|if|that|wish|were|suggest|suggested)\s+(?:\w+\s+(?:and|or)\s+)?$/i;
const JOINED = /(?<!,)(?<!^)\s(?:and|or|nor|of|to|for|with|between|than)\s+$/i;

const swap = (pattern, say, fix, { unless } = {}) => ({
  pattern,
  say,
  fix,
  unless
});
const pairs = (subject, wrong, message) =>
  Object.entries(wrong).map(([bad, good]) =>
    swap(new RegExp(`\\b(${subject})(\\s+)(${bad})\\b`, 'gi'), message, found => `${found[1]}${found[2]}${keepCase(found[3], good)}`, {
      unless: before => ASKING.test(before) || JOINED.test(before)
    })
  );

const RULES = [
  ...pairs(
    PLURAL,
    {
      was: 'were',
      is: 'are',
      has: 'have',
      does: 'do',
      "doesn['’]t": "don't",
      "wasn['’]t": "weren't",
      "hasn['’]t": "haven't",
      "isn['’]t": "aren't"
    },
    '“We”, “you” and “they” go with the other form of this word.'
  ),
  ...pairs(
    SINGLE,
    {
      are: 'is',
      have: 'has',
      do: 'does',
      "don['’]?t": "doesn't",
      "weren['’]t": "wasn't",
      "haven['’]t": "hasn't",
      "aren['’]t": "isn't"
    },
    '“He”, “she” and “it” go with the other form of this word.'
  ),
  ...pairs(
    'I',
    {
      is: 'am',
      are: 'am',
      has: 'have',
      does: 'do',
      "doesn['’]t": "don't",
      "hasn['’]t": "haven't"
    },
    '“I” goes with the other form of this word.'
  ),
  swap(
    /\b(this|that)(\s+)(are|were)\b/gi,
    '“This” and “that” are about one thing.',
    found => `${found[1]}${found[2]}${found[3].toLowerCase() === 'are' ? 'is' : 'was'}`,
    { unless: before => /\w\s*$/.test(before) }
  ),
  swap(
    /\b(these|those)(\s+)(is|was)\b/gi,
    '“These” and “those” are about more than one thing.',
    found => `${found[1]}${found[2]}${found[3].toLowerCase() === 'is' ? 'are' : 'were'}`
  ),
  swap(
    /\b(have|has|had|having)(\s+)(went|came|saw|did|ate|wrote|took|gave|drove|began|drank|sang|spoke|broke|chose|forgot|knew|threw|flew|grew|fell)\b/gi,
    'After “have”, this word takes another form.',
    found => {
      const right = {
        went: 'gone',
        came: 'come',
        saw: 'seen',
        did: 'done',
        ate: 'eaten',
        wrote: 'written',
        took: 'taken',
        gave: 'given',
        drove: 'driven',
        began: 'begun',
        drank: 'drunk',
        sang: 'sung',
        spoke: 'spoken',
        broke: 'broken',
        chose: 'chosen',
        forgot: 'forgotten',
        knew: 'known',
        threw: 'thrown',
        flew: 'flown',
        grew: 'grown',
        fell: 'fallen'
      };
      return `${found[1]}${found[2]}${right[found[3].toLowerCase()]}`;
    }
  ),
  swap(/\b(could|should|would|must|might)(\s+)of\b/gi, 'This sounds like “of” but is written “have”.', found => `${found[1]}${found[2]}have`),
  swap(
    /\b(went|go|goes|going|gone|(?:meet|see|join)\s+(?:us|them|me|him|her|you)|been|came|come|live|lives|lived|stay|stayed|arrived|over|sit|sat)(\s+)their(?=\s+(?:yesterday|today|tomorrow|now|again|before|every|last|next|for|with|and|but|in|on|at|by|when|because|to)\b|\s*[.,!?;:]|$)/gi,
    'For a place, write “there”.',
    found => `${found[1]}${found[2]}there`
  ),
  swap(
    /\b(their|there)(?=\s+(?:going|coming|doing|not|trying|working|getting|making|very)\b)/gi,
    'Short for “they are”: write “they’re”.',
    found => keepCase(found[1], "they're"),
    {
      unless: (before, found) => /there/i.test(found[1]) && /\b(?:is|are|was|were|be|over|in|out|up|down)\s+$/i.test(before)
    }
  ),
  swap(
    /\bthey['’]re(?=\s+(?:own|house|car|dog|cat|garden|home|family|friends?|work|names?|children|parents)\b)/gi,
    'For something that belongs to them, write “their”.',
    found => keepCase(found[0], 'their')
  ),
  swap(
    /\byour(?=\s+(?:welcome|right|wrong|going|coming|doing|very|not|sure|late|early|invited|the\s+(?:best|one|first))\b)/gi,
    'Short for “you are”: write “you’re”.',
    found => keepCase(found[0], "you're"),
    {
      unless: (_, found, after) =>
        /^\s+(?:right|wrong|early|late|going|coming)\s+(?:to\s+\w+\s+(?:is|was)|hand|side|arm|leg|foot|eye|ear|\w+ings?|days?|years?|work)\b/i.test(after)
    }
  ),
  swap(
    /\byou['’]re(?=\s+(?:own|house|car|dog|cat|garden|home|family|friends?|names?|children|parents|phone|email|address)\b)/gi,
    'For something that belongs to you, write “your”.',
    found => keepCase(found[0], 'your')
  ),
  swap(
    /\bits(?=\s+(?:a|an|the|not|been|going|very|too|so|time|raining|important|possible|my|your|our)\b)/gi,
    'Short for “it is” or “it has”: write “it’s”.',
    found => keepCase(found[0], "it's")
  ),
  swap(
    /\bit['’]s(?=\s+(?:own|name|colour|color|size|shape|tail|value|content|contents|place|way\s+to)\b)/gi,
    'For something that belongs to it, write “its”.',
    found => keepCase(found[0], 'its')
  ),
  swap(
    /\b(more|less|better|worse|rather|other|bigger|smaller|older|younger|higher|lower|faster|slower|longer|shorter|greater|fewer|earlier|later|cheaper|easier)(\s+)then\b(?=\s+\w)(?!\s+(?:we|they|he|she|it|the\s+\w+\s+\w+ed)\b)/gi,
    'To compare two things, write “than”.',
    found => `${found[1]}${found[2]}than`
  ),
  swap(
    /\b(more)(\s+)(bigger|smaller|better|worse|older|younger|higher|lower|faster|slower|longer|shorter|easier|cheaper|happier|nicer)\b/gi,
    'One of these two words is enough.',
    found => keepCase(found[1], found[3])
  ),
  swap(/\b(alot)\b/gi, 'This is two words.', found => keepCase(found[1], 'a lot')),
  swap(
    /\b(less)(\s+)(people|things|cars|days|hours|minutes|books|mistakes|houses|children|friends|problems|words|pages|items)\b/gi,
    'For things you can count, write “fewer”.',
    found => `${keepCase(found[1], 'fewer')}${found[2]}${found[3]}`
  ),
  swap(/(\S)( +)([,;:!?])(?=\s|$)/g, 'There is no space in front of this sign in English.', found => found[1] + found[3])
];

function checkOwnRules(text) {
  const found = [];
  for (const { pattern, say, fix, unless } of RULES) {
    for (const match of text.matchAll(pattern)) {
      const [start, end] = [match.index, match.index + match[0].length];
      if (unless?.(text.slice(0, start), match, text.slice(end))) continue;
      if (found.some(other => start < other.end && end > other.start)) continue;
      found.push({
        start,
        end,
        kind: 'Grammar',
        message: say,
        fixes: [fix(match)]
      });
    }
  }
  return found.sort((one, two) => one.start - two.start);
}

module.exports = { checkOwnRules };
