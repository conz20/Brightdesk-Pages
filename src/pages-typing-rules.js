// What is put right while someone types: curly quotes, common slips, capitals, dashes, lists and headings.
// The rules only look at the words before the caret, so they can be checked by themselves.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesTyping = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Only slips that are never a word of their own.
  const WORDS = new Map(
    `teh the|adn and|hte the|taht that|thier their|recieve receive|recieved received|recieving receiving|seperate separate|seperately separately|definately definitely|definatly definitely|occured occurred|occuring occurring|occurence occurrence|untill until|wich which|becuase because|beacuse because|becasue because|freind friend|freinds friends|beleive believe|beleived believed|wierd weird|accomodate accommodate|accomodation accommodation|acheive achieve|acheived achieved|adress address|adresses addresses|agian again|allways always|alot a lot|apparant apparent|arguement argument|begining beginning|buisness business|calender calendar|cemetary cemetery|collegue colleague|collegues colleagues|comming coming|commitee committee|completly completely|concious conscious|curiousity curiosity|dissapear disappear|dissapoint disappoint|dissapointed disappointed|embarass embarrass|embarassed embarrassed|enviroment environment|existance existence|familar familiar|finaly finally|foriegn foreign|fourty forty|goverment government|gaurd guard|happend happened|harrass harass|immediatly immediately|independant independent|intresting interesting|jsut just|knowlege knowledge|liason liaison|libary library|lisence licence|maintainance maintenance|manouver manoeuvre|millenium millennium|mispell misspell|neccessary necessary|necesary necessary|noticable noticeable|ocasion occasion|occassion occasion|oppurtunity opportunity|peice piece|persistant persistent|posession possession|prefered preferred|privelege privilege|probaly probably|pronounciation pronunciation|publically publicly|realy really|recomend recommend|recomended recommended|refered referred|relevent relevant|religous religious|remeber remember|resistence resistance|responsability responsibility|restaraunt restaurant|rythm rhythm|sieze seize|similiar similar|sincerly sincerely|speach speech|succesful successful|successfull successful|suprise surprise|suprised surprised|tendancy tendency|thikn think|tommorow tomorrow|tommorrow tomorrow|tongiht tonight|truely truly|unfortunatly unfortunately|usefull useful|vaccum vacuum|waht what|whcih which|whereever wherever|wiht with|writting writing|yuo you|yuor your|dont don't|doesnt doesn't|didnt didn't|isnt isn't|wasnt wasn't|couldnt couldn't|wouldnt wouldn't|shouldnt shouldn't|havent haven't|hasnt hasn't|i I|i'm I'm|i've I've|i'll I'll|i'd I'd|im I'm|ive I've`
      .split('|')
      .map(pair => [pair.slice(0, pair.indexOf(' ')), pair.slice(pair.indexOf(' ') + 1)])
  );
  const SHORT_FORMS = /(?:^|\s)(?:e\.g|i\.e|etc|vs|mr|mrs|ms|dr|st|no|approx|fig|p|pp|cf|inc|ltd|jr|sr)\.$/i;
  const SIGNS = [
    ['(c)', '©'],
    ['(r)', '®'],
    ['(tm)', '™'],
    ['...', '…'],
    ['-->', '→'],
    ['<--', '←']
  ];
  const BLOCKS = [
    [/^[-*•] $/, () => 'bullets'],
    [/^1[.)] $/, () => 'numbers'],
    [/^#{1,3} $/, text => `H${text.length - 1}`]
  ];
  const first = word => word[0].toUpperCase() + word.slice(1);

  function likeBefore(word, next) {
    if (word.length > 1 && word === word.toUpperCase()) return next.toUpperCase();
    return word[0] === word[0].toUpperCase() ? first(next) : next;
  }
  function wordNow(word, lead, on) {
    let next = word;
    if (on.words) {
      const known = WORDS.get(word.toLowerCase().replaceAll('’', "'"));
      if (known) {
        next = likeBefore(word, known);
        // A word that was written without its sign gets the kind that is in use.
        if (on.quotes || word.includes('’')) next = next.replaceAll("'", '’');
      } else if (/^\p{Lu}{2}\p{Ll}+$/u.test(word) && !/^..s$/.test(word)) next = word[0] + word.slice(1).toLowerCase();
    }
    const starts = !lead.trim() || (/[.!?…]["”’)]*\s+$/.test(lead) && !SHORT_FORMS.test(lead.trimEnd()));
    if (on.capitals && starts && /^\p{Ll}+(?:['’]\p{Ll}+)?$/u.test(next)) next = first(next);
    return next;
  }

  // The text up to the caret, with the key that was just typed at its end.
  // Gives back what to change: so many letters, so many places before the caret.
  function correct(text, on) {
    const before = text.replaceAll('\u00a0', ' ');
    const key = before.at(-1);
    if (!key) return null;
    if (on.quotes && (key === '"' || key === "'")) {
      const opens = before.length === 1 || /[\s([{“‘—–/]/.test(before.at(-2));
      const curly = key === '"' ? '“”' : '‘’';
      return { length: 1, text: curly[opens ? 0 : 1], after: 0 };
    }
    if (on.words) {
      const sign = SIGNS.find(([from]) => before.toLowerCase().endsWith(from) && before.at(-from.length - 1) !== from[0]);
      if (sign) return { length: sign[0].length, text: sign[1], after: 0 };
    }
    if (on.blocks && key === ' ') {
      const block = BLOCKS.find(([mark]) => mark.test(before));
      if (block) return { block: block[1](before), length: before.length, after: 0 };
    }
    if (!/[\s.,;:!?)”"]/.test(key)) return null;
    const done = before.slice(0, -1);
    if (on.words && key === ' ') {
      const long = /\p{L}--(\p{L}+)$/u.exec(done);
      if (long) return { length: 2, text: '—', after: long[1].length + 1 };
      const short = /\S -{1,2} (\S+)$/.exec(done);
      if (short && /[\p{L}\p{N}]/u.test(short[1][0])) {
        const marks = short[0].includes(' -- ') ? 2 : 1;
        return { length: marks, text: '–', after: short[1].length + 2 };
      }
    }
    const word = /[\p{L}'’]+$/u.exec(done)?.[0].replace(/^['’]+/, '');
    if (!word) return null;
    // Part of an address, a file name or a number is not a word to correct, nor is the start of "i.e." or "e.g.".
    const piece = /\S+$/.exec(done)[0].replace(/^[“"‘'([{—–]+/, '');
    if (piece !== word && !/[—–]$/.test(piece.slice(0, -word.length))) return null;
    if (key === '.' && word.length === 1) return null;
    const next = wordNow(word, done.slice(0, -word.length), on);
    return next === word ? null : { length: word.length, text: next, after: 1 };
  }

  return Object.freeze({ correct });
});
