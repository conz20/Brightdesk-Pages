'use strict';

// The English word lists for the spelling checker on Windows and Linux. They come with Pages, so nothing is
// downloaded. macOS uses its own checker. The files are the ones Electron publishes for its checker.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { files } = require('./spelling/files.json');

const SPELLING_LANGUAGES = Object.freeze(['en-AU', 'en-CA', 'en-GB', 'en-US']);
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function isInPlace(file, hash) {
  try {
    return sha256(fs.readFileSync(file)) === hash;
  } catch {
    return false;
  }
}

// The checker reads word lists from this folder. It has to be done before the first window opens.
function placeDictionaries(userData, warn = console.warn) {
  const folder = path.join(userData, 'Dictionaries');
  for (const [name, hash] of Object.entries(files)) {
    const target = path.join(folder, name);
    if (isInPlace(target, hash)) continue;
    const half = `${target}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(half, fs.readFileSync(path.join(__dirname, 'spelling', name)));
      fs.renameSync(half, target);
    } catch (error) {
      try {
        fs.rmSync(half, { force: true });
      } catch {
        // The folder itself cannot be used.
      }
      warn(`The spelling list ${name} could not be put in place: ${error.message}`);
    }
  }
}

// Pages has one English to choose, so its spelling follows the English of the computer: "color" is right in
// the United States and "colour" in Australia.
function spellingLanguageFor(proofingCode, computerLanguages = []) {
  if (!/^en\b/i.test(proofingCode)) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : null;
  const english = computerLanguages.find(code => /^en-/i.test(code));
  if (!english) return SPELLING_LANGUAGES.includes(proofingCode) ? proofingCode : 'en-AU';
  const known = SPELLING_LANGUAGES.find(code => english.toLowerCase().startsWith(code.toLowerCase()));
  return known || (/^en-NZ/i.test(english) ? 'en-AU' : 'en-GB');
}

module.exports = { SPELLING_LANGUAGES, placeDictionaries, spellingLanguageFor };
