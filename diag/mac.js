ObjC.import('AppKit');
const c = $.NSSpellChecker.sharedSpellChecker;
const out = [];
for (let i = 0; i < 12; i += 1) {
  const look = (w) => { const r = c.checkSpellingOfStringStartingAt(w, 0); return [w, Number(r.location), Number(r.length)]; };
  out.push([look('sentense here'), look('sentence here')]);
  if (out[i][0][2] === 8) break;
  delay(3);
}
JSON.stringify(out);
