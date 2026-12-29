ObjC.import('AppKit');
const c = $.NSSpellChecker.sharedSpellChecker;
const words = ['sentense', 'recieved', 'qwrtzxv', 'The committee recieved my lettr yesterday.', 'colour'];
const ask = () => words.map((w) => Number(c.checkSpellingOfStringStartingAt(w, 0).length));
const auto = [ask(), (delay(3), ask())];
c.automaticallyIdentifiesLanguages = false;
const set = ['en', 'en_AU'].map((l) => [l, Boolean(c.setLanguage(l)), ask()]);
JSON.stringify({ language: ObjC.unwrap(c.language), preferred: ObjC.deepUnwrap(c.userPreferredLanguages), auto, set });
