'use strict';

// On macOS, Electron does not start the checker by itself: no word is ever marked. Turning it off and on again
// once the window is there starts it (seen with Electron 35 to 45 on macOS 15).
function wakeMacSpelling(contents, { platform = process.platform, later = setTimeout } = {}) {
  if (platform !== 'darwin') return;
  contents.on('did-finish-load', () => {
    contents.session.setSpellCheckerEnabled(false);
    later(() => { if (!contents.isDestroyed()) contents.session.setSpellCheckerEnabled(true); }, 1000);
  });
}

module.exports = { wakeMacSpelling };
