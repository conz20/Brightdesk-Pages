# Brightdesk Pages — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Pages  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Ribbon and toolbar with ticks only, 2 January 2027

Branch `fix/ribbon-ticks`.

- **What it does:** both lists of the page are about ticks. A tick shows a tab, or puts a button in the title bar. Nothing is added, removed or moved by hand, and nothing leaves its group. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1357 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed, with the network off. No request was attempted.
  - `tests/macros.e2e.test.js`, run the same way: 1 of 1 passed.
  - `tests/pages-own-ribbon.e2e.test.js`, run the same way: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## The Options tab in the order of Word, with two lists, Advanced and Macros

- **What it does:** File, Options has the pages of Word in its order. Customise the ribbon and Quick Access Toolbar have two lists with Add, Remove, arrows, Reset and Import/Export. Macros, Advanced and the new switches of General, Display, Proofing, Save and Accessibility change the screen and the keyboard only. Comments can carry initials that somebody wrote. Pages can be printed in reverse order; this was tested up to the finished paper, not with a real printer. The choices are kept on this computer. Import and Export use a file that somebody chooses. Nothing here makes a request.
- **Not here:** OneDrive, signing in, SharePoint drafts and add-ins from Word need services on the internet, so they are left out.
- **Tests:** `npm test`, and in a real window with the network off on Linux `tests/settings-pages.e2e.test.js` and `tests/pages-own-ribbon.e2e.test.js`.

## Ribbon and toolbar, 2 January 2027

Branch `feat/settings`.

- **What it does:** File, Options, Ribbon and toolbar lists everything on the ribbon behind arrows, with the pictures of the ribbon, and changes the small buttons in the title bar. The choices are kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1356 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the list is compared with the ribbon itself, and a button is added to the title bar, moved, pressed, removed and still there after the window loads again. No request was attempted.
  - `tests/macros.e2e.test.js`, run the same way: 1 of 1 passed.
  - `tests/pages-own-ribbon.e2e.test.js`, run the same way: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## Settings in one place, 2 January 2027

Branch `feat/settings`, made from `34fe37892969a00ca688c95b0b0da51b19f1b0da`.

- **What it does:** File, Options shows every setting as groups of pages, with a search. Each switch is kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1374 tests: 1345 passed, 0 failed, 29 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page opens, every switch is turned over and back, and search finds a setting. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Rust native support inventory

A curated Rust workspace already exists at vendor/wordcraft-core, with a local document-engine build script and Rust sidecar/process protocol. The protocol has a strict networkAccess: false capability handshake and local bounded messaging. However, the document-engine sidecar is disabled by default in customer builds, and an explicit opt-in is rejected when app.isPackaged is true. This is an existing development/native proof-of-concept, **not yet a production customer-facing Rust integration**.

**Candidate workload:** Local DOCX/OOXML package inspection, document model conversion and large local document processing. First audit the existing Rust workspace and sidecar. Do not create a second Rust crate or duplicate parser if the existing engine can safely serve the workload. Keep the no-PDF-conversion rule intact.

Required outcome:
- Reuse the existing Rust work where the code and licence/provenance permit.
- Keep all document/file access and save dialogs in the trusted Electron main process; Rust handles bounded local processing only.
- Rust must remain network-free; keep and verify the networkAccess:false protocol guard.
- Preserve the existing JavaScript editor, data model and fallback route. Do not enable the customer packaged sidecar until real workflow, security, compatibility and three-platform acceptance gates pass.
- Benchmark the selected local document workload against the current JavaScript path using the same legally usable fixtures.
- Keep Rust toolchain pins unchanged.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen local work | Not yet evidenced | Outstanding |
| DOCX/OOXML import, editing, save/reopen, recovery and installed proofing resources | Not yet evidenced | Outstanding |
| Local search, import/export and processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery behaviour | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No customer content, filenames, paths or usage data leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Local data migration and existing-data preservation while offline | Not yet evidenced | Outstanding |
| Existing Rust sidecar offline protocol and packaged customer path | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and sidecar/N-API integration tests | Not yet evidenced | Outstanding |
| Rust/JS parity and measured local workload benefit | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

For every test, record the exact repository, full commit SHA, product version, OS/version/architecture, network isolation method, test procedure, result, benchmark inputs/results and CI/report link. Use legal/synthetic fixtures only; redact customer documents, tokens and local private paths.

A development-only sidecar test, documentation, compilation or generic CI job does not prove the installed Pages product uses Rust or works offline.

## Packaged Rust evidence, 20 December 2026

Commit `4682783c7c5db51588449b0d4b3fa98555740320`, Node.js 26.14.0, Rust 1.101.0, Electron 45.8.0, GitHub-hosted runners.

| Build | Result | Rust inside the packaged program |
| --- | --- | --- |
| [Build win desktop installer](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268576) | success | Engine checked and started from the installer's own package |
| [Build mac desktop installer](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268480) | success | Engine checked and started from the installer's own package |
| [Build native document engine (linux)](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268475) | success | Engine started offline and laid out a document; the product launched and restarted |
| [Build native document engine (win)](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268472) | success | Engine started offline and laid out a document; the product launched and restarted |
| [Build native document engine (mac)](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268467) | success | Engine started offline and laid out a document; the product launched and restarted |
| [Build linux desktop installer](https://github.com/conz20/Brightdesk-Pages/actions/runs/50559958623/job/156009268464) | success | Engine checked and started from the installer's own package |

## Developer tab and Pause recording, 2 January 2027

Branch `feat/developer-tab`, made from main at `b825dba45196aad1d9e757e3ff9c6b656edd543c`.

- **What it does:** the macro buttons are on a Developer tab that is hidden until somebody turns it on under File, Options, or Customise the ribbon. The choice is kept on this computer. Pause recording leaves out what is done until Resume recording. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 1369 tests: 1341 passed, 0 failed, 28 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/macros.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the tab is hidden at first, stays after the window loads again once it is on, and goes when it is turned off. Alt+F8 opens the list while it is hidden. No request was attempted.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/pages-own-ribbon.e2e.test.js`: 1 of 1 passed.
- **Windows and macOS:** outstanding until the checks have run there.

## Macros, 1 January 2027

Branch `feat/macros`, made from main at `151bcafd333aaab903ad0bc1dc1110b3ff6952a4`.

- **What it does:** records what somebody does in Brightdesk Pages and does it again. The list is kept in this product's own storage on this computer. No request is made to record, keep or run a macro, and none is read from a file.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `node --test tests/macros.test.js`: all 8 passed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/macros.e2e.test.js`: 1 of 1 passed. A real window with the network off records a macro with real typing and clicks and runs it again. No request was attempted.
  - `npm test`, with main at `43bac22` merged in: 1343 tests: 1321 passed, 0 failed, 22 skipped.
- **Windows and macOS:** outstanding until the checks have run there.

## Installed product evidence, 20 December 2026

`node scripts/verify-installer.js <win|mac|linux> <installer folder>` installs the finished installer, makes work through the product's own window with the internet cut off, ends the program without warning, opens it again, loses and regains the connection, installs again over the top, checks the work is still there, and uninstalls. Node.js 26.14.0, Electron 45.8.0.

| System | Result |
| --- | --- |
| Windows Server 2025 x64, installer, commit `8874a7d`, [GitHub job 156231053430](https://github.com/conz20/Brightdesk-Pages/actions/jobs/156231053430) | Passed |
| macOS arm64, disk image and package, commit `8874a7d`, [GitHub job 156231053161](https://github.com/conz20/Brightdesk-Pages/actions/jobs/156231053161) | Passed |
| Linux x64, deb and AppImage, commit `8874a7d`, [GitHub job 156231053032](https://github.com/conz20/Brightdesk-Pages/actions/jobs/156231053032) | Passed |
| Later merges of `main`, on Linux x64 from the source | Full test suite, required Rust and offline use passed; the installers are built and tested again in the pull request |
| macOS on Intel processors | Outstanding: GitHub's free Macs are Apple silicon; the universal build is not yet run on an Intel Mac |

The internet is replaced by a local stand-in that records every request made by the windows and by the program behind them. Nothing was requested until new fonts were asked for, and then only `raw.githubusercontent.com` was contacted. Automatic updates stay switched off until a release exists.

The local Linux builds did not contain the Rust part, which can only be built on GitHub here. They show the offline behaviour, not Rust.

This check found that nothing could be typed in a new document, because an empty page gave the caret nowhere to stand. Fixed and tested.

**Still outstanding:** upgrading from an older version (no earlier release exists, so the same version was installed again), Intel Macs, and importing and exporting files through the installed window while offline. Since 22 December 2026 `npm run test:offline` opens and saves files through the real window offline, but it runs Pages from the source, not an installed copy. With every network connection removed from the test computer, the full test suite passes, including a font download that drops halfway.

## Computer language detection, 27 December 2026

Branch `feat/computer-language-2026-12-27`, made from main at `c334d32bb822be9951a41ac8af3988db00c22f29`.

- **What it does:** the first start reads only the computer's own settings (Electron `app.getPreferredSystemLanguages()`, `app.getSystemLocale()`, `app.getLocale()` and `app.getLocaleCountryCode()`) and sets the menu, spelling, dictation and typing-font languages. No network request is made; the end-to-end check records every request the window makes that is not inside Brightdesk and expects none.
- **Offline:** the language packs, dictionaries, speech files and fonts it chooses from are all already on the computer. A font that would need a download is only named, never loaded.
- **Commands and results (Linux, Ubuntu 24.04.5 container, x86_64, Node.js 26.14.0, Electron from package-lock):**
  - `node --test tests/language-detection.test.js` — 17 of 17 passed. Without this change the file fails, because `src/language-detection.js` does not exist.
  - `npm test` — 1107 tests: 1096 passed, 0 failed, 11 skipped (the 4 end-to-end language checks, which need a display, and 7 that were skipped before), after merging main with #431.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline` — 9 of 9 passed, including the 4 language checks: German, Thai, Welsh and Arabic computers, with no requests outside the computer.
- **Windows and macOS:** outstanding until the Offline acceptance workflow on this pull request has run there. A test on Linux is not evidence for them.
- **Not yet done:** menus for the 59 catalogue languages that have no translation yet (marked "none yet" in the catalogue); the 33 translated menu packs are machine-made and marked as not yet checked by a native speaker; spelling for a language without a Brightdesk dictionary on Windows and Linux; dictation in languages without an offline speech model.

## Opening complicated Word files with the Rust document engine, 31 December 2026

Branch `feat/rust-word-rescue-2026-12-30`, made from main at `51d8a15b7bd48ab43c3b9706971cf205e399ccf5`.

- **What it does:** when JavaScript cannot read a Word file, the installed document engine reads it (`document.importDocx`, then `document.exportHtml`). The window cleans the result like any other opened document, and the usual size limits apply. The engine has no network access.
- **What it is for:** valid files beyond the limits of the JavaScript reader. Tried with the real engine: 14 tables inside each other, content controls nested 40 deep and 260,000 pieces of text open; damaged XML and an unknown namespace are refused by the engine too.
- **Never tried this way:** files with a DOCTYPE or entity declaration, files that fail the package safety checks, and files with a password. If the engine stops, the usual message is shown.
- **Commands and results (Linux x86_64 container, Node.js 26.14.0, Rust 1.101.0):**
  - `node scripts/build-document-engine.js linux` — built.
  - `node --test tests/docx-document-engine.test.js` — 9 of 9 passed, 2 of them with the real engine.
  - `npm test` — 1207 tests: 1190 passed, 0 failed, 17 skipped.
- **Installers:** `scripts/smoke-packaged-document-engine.js` now opens such a file through the packaged engine on each system. Windows and macOS are outstanding until it has run there.

## Update checks send no identifier, 1 January 2027

- **What was wrong:** the update library adds a lasting random number for each computer to every update check, and Brightdesk Pages did not stop it. That breaks section 4 of the contract.
- **What changed:** every computer now sends the same word. `tests/update-privacy.test.js` runs the real library and reads the headers it would send.
- **Also:** the steps for getting past a macOS security warning are gone from the install window, the installer's last screen and the README (owner's decision, 1 January 2027).
- **Checked on Linux x86_64, Node.js 26.15.1.** An installed copy, Windows and macOS: outstanding.

## Typing before the fonts are listed, 1 January 2027

Branch `fix/typing-after-start-redraw-2027-01-01`.

- **What went wrong:** since 30 December 2026 the start-up asked for the list of fonts before it drew the page. Until the list arrived there was nothing to type in, so words typed early were lost. Work that was already saved was not changed.
- **Where it showed:** the installed check on macOS (Apple silicon) stopped at its first typed words in runs 52840700518 and 52963487651. It passed on 29 December on the same Mac image.
- **What changed:** the page is drawn first and the fonts are read afterwards. The page is not drawn again when the fonts arrive, because that closed an open font list and forgot a font just picked (`fix/font-list-during-start-2027-01-01`). The earlier drawing keeps the cursor with `drawKeepingTypingPlace` (#467). The language of the computer is set before the page is drawn; on a German computer the change of the menus used to move the cursor to the front ("dsEarly wor").
- **Test:** `tests/pages-slow-start.e2e.test.js` holds the list of fonts back and types meanwhile. Both checks fail without the change and pass with it (Linux x86_64 container, Node.js 26.15.1). `npm test`: 1229 tests, 1207 passed, 0 failed, 22 skipped. `npm run test:offline`: 18 of 18 passed.
- **Windows:** the first version of this change failed the offline check on GitHub ("dsEarly wor"), because a US English computer changes its menu language since the English variants were added. Setting the language before drawing cures it on Linux; the Windows check has to run again.
- **macOS:** the installed check passed on Apple silicon with the first version of this change (commit fc084fb, run 52994883368). It is outstanding for the version joined with #467.

## Opening a double-clicked file before the fonts are listed, 1 January 2027

Branch `fix/open-file-before-fonts-2027-01-01`.

- **What went wrong:** a file opened from the computer was opened only after the list of fonts had arrived. Section 4 of the contract says that opening must not wait for a font, and listing them can take many seconds.
- **What changed:** the file is opened as soon as the window has been drawn. The fonts are read meanwhile.
- **Test:** `tests/pages-slow-start.e2e.test.js` starts the product with a real file and holds the list of fonts back. It fails without the change and passes with it (Linux x86_64 container, Node.js 26.15.1).
- **Windows and macOS:** outstanding until the offline checks have run there with this change.
