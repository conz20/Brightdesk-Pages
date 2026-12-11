# Pages dictation insertion lease

**Status — 11 December 2026:** this is a safe editor-insertion foundation only. It is not a working dictation feature and it does not request microphone access, record audio, recognise speech, or load a model.

## Ownership

Brightdesk Pages owns the document selection, insertion target, undo history and local persistence. A future local speech provider must return a final text segment to the Pages renderer through its own approved, local-only bridge. The provider must not edit the document directly or send HTML.

## Insertion flow

1. A future visible Dictate start action must be a direct user click in the Pages editor.
2. Immediately before starting recognition, Pages calls `window.BrightdeskPagesDictation.captureInsertionLease()`. This captures the current selection as a cloned DOM Range and records the active Pages document object and its edit revision.
3. The speech provider runs only after the existing explicit microphone-permission flow and only for the lifetime of that user-started session.
4. Once a final transcript is accepted, the provider returns plain text to `window.BrightdeskPagesDictation.insertFinalText(lease, text)`.
5. Pages checks that the same Pages document and edit revision remain active and that the saved selection is still inside the editable document.
6. Pages focuses the editor, restores the saved selection and performs one native `insertText` command. The browser's normal Undo history is retained. Pages then serializes and saves the document locally.

## Fail-closed behaviour

- No current Pages editor, document, selection or active workspace means no lease.
- Switching away from Pages, opening/replacing a document, creating a new document, recovery replacement, ordinary editor input and Find/Replace invalidate the active lease.
- A selection outside the Pages editor or inside a `contenteditable=false` region is rejected.
- Empty, overlong, newline-containing or control-character text is rejected by this initial plain-text adapter.
- The insertion API accepts a string only. It never parses or inserts HTML.
- An insertion is attempted only through `document.execCommand('insertText')`. If the runtime does not support that undoable operation, the API fails closed; it does not fall back to an untracked Range mutation or direct `innerHTML` assignment.
- Each lease can be consumed only once.

## Not included or verified

- No Dictate toolbar button or session-state panel is wired to this API yet.
- No CPAL/native microphone adapter is connected to Pages.
- No offline speech recognizer or distributable model weights are included.
- No audio frames are captured, retained or transmitted.
- No spoken punctuation or voice command is executed against the document.
- Browser/Electron Undo behaviour, selection restoration and native insertion still need end-to-end acceptance on Windows, macOS and Linux with the packaged app.
- The maximum transcript size is an initial defensive bound, not a dictation session timeout or speech-recognition policy.

The helper and its unit tests establish only the product-owned insertion boundary. They do not establish end-to-end dictation support or release readiness.
