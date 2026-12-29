// Dictate for the standalone Pages window. Sound is turned into words on this computer and is never stored or sent.
// Loaded before app.js and shares its helpers. Nothing here runs on load.
/* global $, editor, makePagesElement, pagesRibbonIcons, insertPagesText, putPagesCaretBack, finishPagesFormattingChange, rememberPagesEditorSelection, setStatus, PAGES_BLOCKS */
/* exported togglePagesDictation, stopPagesDictation, pagesDictationIsOn */

const pagesSpeech = window.BrightdeskSpeechSegmenter;
let pagesDictation = null;

const pagesDictationIsOn = () => pagesDictation !== null;

function showPagesDictationPanel(changeLanguage) {
  const panel = makePagesElement('div', {
    id: 'pages-dictation',
    className: 'pages-dictation'
  });
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Dictation');
  const stop = makePagesElement('button', {
    type: 'button',
    title: 'Stop dictating'
  });
  stop.setAttribute('aria-label', 'Stop dictating');
  stop.append(pagesRibbonIcons.createIcon('microphone', 24));
  stop.addEventListener('mousedown', event => event.preventDefault());
  stop.addEventListener('click', () => void stopPagesDictation());
  const words = makePagesElement('div');
  const message = makePagesElement('b', { text: 'Getting ready…' });
  message.setAttribute('role', 'status');
  words.append(message, makePagesElement('small', { text: 'Stays on this computer' }));
  const picker = window.BrightdeskDictationLanguages.createPicker(changeLanguage);
  picker.disabled = true;
  panel.append(stop, words, picker);
  $('workspace').append(panel);
  return { panel, message, stop, picker };
}

function markPagesDictation() {
  document.querySelectorAll('[data-pages-dictate]').forEach(button => button.setAttribute('aria-pressed', String(pagesDictationIsOn())));
}

function typePagesPhrase(words) {
  const phrase = pagesSpeech.readPhrase(words);
  if (phrase.command) {
    putPagesCaretBack();
    document.execCommand(phrase.command === 'line' ? 'insertLineBreak' : 'insertParagraph');
    rememberPagesEditorSelection();
    finishPagesFormattingChange();
  } else if (phrase.text) {
    putPagesCaretBack();
    const caret = window.getSelection().getRangeAt(0);
    const block = (caret.startContainer.nodeType === Node.TEXT_NODE ? caret.startContainer.parentElement : caret.startContainer).closest(PAGES_BLOCKS);
    const before = document.createRange();
    before.setStart(block || editor, 0);
    before.setEnd(caret.startContainer, caret.startOffset);
    insertPagesText(`${pagesSpeech.spaceBefore(before.toString(), phrase.text)}${phrase.text}`);
  }
}

async function openPagesMicrophone(session) {
  await window.brightdesk.armSpeechMicrophone();
  try {
    session.sound = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true
      }
    });
  } finally {
    await window.brightdesk.disarmSpeechMicrophone();
  }
  session.context = new AudioContext({ sampleRate: pagesSpeech.SAMPLE_RATE });
  await session.context.audioWorklet.addModule('speech-capture-worklet.js');
  const capture = new AudioWorkletNode(session.context, 'brightdesk-speech-capture', { numberOfOutputs: 0 });
  capture.port.onmessage = ({ data }) => {
    const level = session.segmenter.push(data);
    session.stop.style.setProperty('--level', String(Math.min(1, level * 12)));
  };
  session.context.createMediaStreamSource(session.sound).connect(capture);
  session.sound.getAudioTracks()[0].addEventListener('ended', () => void stopPagesDictation('The microphone was disconnected.'));
}

// What was already said is typed in the old language first.
function changePagesDictationLanguage(session, language) {
  session.segmenter.flush();
  session.picker.disabled = true;
  session.typing = session.typing
    .then(() => {
      if (session.ending) return null;
      session.message.textContent = 'Getting ready…';
      return window.brightdesk.startSpeech(language);
    })
    .then(() => {
      if (session.ending) return;
      session.picker.disabled = false;
      session.message.textContent = 'Listening…';
    })
    .catch(error => {
      console.warn('The dictation language could not be changed.', error);
      void stopPagesDictation(/speech files are missing/.test(error?.message) ? 'The speech files are missing from this copy of Pages.' : 'Dictation could not start.');
    });
}

async function startPagesDictation() {
  const session = {
    ...showPagesDictationPanel(language => changePagesDictationLanguage(session, language)),
    typing: Promise.resolve(),
    ending: false
  };
  pagesDictation = session;
  markPagesDictation();
  session.segmenter = pagesSpeech.createSegmenter({
    onPhrase: samples => {
      session.message.textContent = 'Writing…';
      // Phrases are typed in the order they were said.
      session.typing = session.typing
        .then(() => window.brightdesk.recogniseSpeech(samples))
        .then(words => {
          typePagesPhrase(words);
          if (!session.ending) session.message.textContent = 'Listening…';
        })
        .catch(error => {
          console.warn('A phrase could not be written.', error);
          if (!session.ending) session.message.textContent = 'That was missed. Say it again.';
        });
    }
  });
  try {
    await openPagesMicrophone(session);
    await window.brightdesk.startSpeech(session.picker.value);
    if (pagesDictation === session && !session.ending) {
      session.message.textContent = 'Listening…';
      session.picker.disabled = false;
    }
  } catch (error) {
    if (!session.ending && (await startPagesBackup(session, error))) return;
    console.warn('Dictation could not start.', error);
    const reason =
      error?.name === 'NotAllowedError'
        ? 'Pages is not allowed to use the microphone. Check this computer’s privacy settings.'
        : error?.name === 'NotFoundError'
          ? 'No microphone was found.'
          : /speech files are missing/.test(error?.message)
            ? 'The speech files are missing from this copy of Pages.'
            : 'Dictation could not start.';
    await stopPagesDictation(reason);
  }
}

// Brightdesk Voice takes over, in English, when Pages' own speech service cannot start.
async function startPagesBackup(session, error) {
  try {
    session.backup = await window.BrightdeskSpeechBackup.startBackupDictation({
      bridge: window.brightdesk.speechBackup,
      language: session.picker.value,
      error,
      beforeStart: async () => {
        session.sound?.getTracks().forEach(track => track.stop());
        session.sound = null;
        await session.context?.close();
        session.context = null;
      },
      onText: words => {
        session.typing = session.typing.then(() => typePagesPhrase(words));
        if (!session.ending) session.message.textContent = 'Listening…';
      },
      onEnded: () => void stopPagesDictation()
    });
  } catch (backupError) {
    console.warn('Brightdesk Voice could not take over dictation.', backupError);
    return false;
  }
  if (!session.backup) return false;
  // The person may have pressed Stop while Voice was starting.
  if (session.ending) await session.backup.stop().catch(() => {});
  else session.message.textContent = 'Listening…';
  return true;
}

async function stopPagesDictation(message = 'Dictation stopped') {
  const session = pagesDictation;
  if (!session || session.ending) return;
  session.ending = true;
  session.picker.disabled = true;
  session.message.textContent = 'Finishing…';
  session.sound?.getTracks().forEach(track => track.stop());
  session.segmenter.flush();
  await session.backup?.stop().catch(backupError => console.warn('Brightdesk Voice did not stop cleanly.', backupError));
  await session.typing;
  await session.context?.close();
  await window.brightdesk.stopSpeech();
  session.panel.remove();
  pagesDictation = null;
  markPagesDictation();
  setStatus(message);
}

function togglePagesDictation() {
  return pagesDictationIsOn() ? stopPagesDictation() : startPagesDictation();
}
