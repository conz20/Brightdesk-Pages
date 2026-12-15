# Brightdesk Pages — WordCraft embedded web-host research

**Status:** Feasibility review only; no WordCraft web application is connected by this document.  
**Target:** Brightdesk Pages.  
**Pinned WordCraft source:** `storytold/wordcraft` tree `286aa144262585486645b852ae64dd36ece6478b` (0.21.0).  
**Pinned host bridge source:** `storytold/craft-libs` commit `823197fcff9ec689f6e09abca9d6976f64f06f84`.  
**Reviewed:** 14 December 2026.

## Finding

The pinned WordCraft source contains a browser-hosted application and a documented host bridge. This is a stronger candidate for a direct Pages–WordCraft editing connection than the current temporary native preview.

The upstream browser app is `apps/wordcraft-web`. It starts the full `wordcraft_ui_egui::WordApp` in an eframe canvas. Its host module detects either:

- `?host=parent`: a same-origin parent page frames WordCraft and exchanges messages through `postMessage`; or
- `data-host="page"` on WordCraft's canvas: WordCraft runs in the host page and exchanges messages as DOM `CustomEvent` events on that canvas.

The upstream app's host bridge supports readiness, opening a document, handing saved document bytes back to the host, dirty-state notifications and failure notifications. The shared `craft-web-host` bridge adds version/capability negotiation, save acknowledgements, optional font-index messages and application handoff messages. The host is responsible for storing files; the hosted WordCraft app does not need to write directly to the user's filesystem.

This means a locally bundled WordCraft web editor could potentially live inside a Brightdesk Pages panel and exchange editable DOCX documents with Pages without using an external WordCraft service.

## Important implementation boundary

The complete upstream web app is **not currently present as a buildable component** in Brightdesk Pages.

The current repository preserves selected host-related source under `vendor/wordcraft-core/reference/apps/web-host/`, but that folder is reference-only. It does not contain the complete `apps/wordcraft-web` application entrypoint and shell. The current `vendor/wordcraft-core/reference/ui-egui/` folder contains 564 selected generic UI source files plus its README. The pinned upstream UI tree contains 570 source files; six identity/app-shell files are intentionally excluded, as documented in the local reference README. The selected reference remains explicitly non-buildable and is not a runtime integration.

There is also a hard product-scope dependency to resolve before building the upstream application: upstream `crates/engine/Cargo.toml` has a direct `wordcraft-pdf` dependency. The current Brightdesk curated Cargo workspace intentionally excludes both the full upstream engine and the UI crate, and does not include the WordCraft PDF crate. Brightdesk's no-PDF-conversion requirement remains in force. A future web build must remove or isolate the PDF dependency and disable PDF conversion/export commands; it must not quietly add the upstream PDF package to the Brightdesk product.

## Host transport and Electron origin

The upstream `?host=parent` transport intentionally accepts only a same-origin parent. It refuses an opaque `null` origin and a parent on another origin. Brightdesk Pages currently loads its Electron UI with `file://`; that is not a suitable basis for assuming the upstream same-origin iframe handshake will work.

The same-document `data-host="page"` mode is a promising alternative for a WordCraft canvas mounted within Pages: the bridge uses custom DOM events on that canvas and does not require a cross-frame origin comparison. This still needs an Electron runtime proof, strict message validation and a reviewed lifecycle for starting, stopping and resizing the WebAssembly editor. Alternatively, a secure, same-origin custom Electron protocol could be assessed for a framed build, but that is a broader application-shell change.

## Privacy and offline controls

Any future implementation must remain a local packaged feature:

- Bundle the WebAssembly module, JavaScript loader, CSS, images and all required font/data assets inside Brightdesk Pages installers.
- Do not load WordCraft from a public website, CDN, remote conversion service or third-party API.
- Do not send DOCX file contents, document text, or file paths to the frame. Transfer bounded file bytes only.
- Reject cross-origin messages and unexpected message types. Validate the document name, byte length, transfer identifier and file signature before accepting a save.
- Use a bounded transfer and SHA-256 verification at the trusted Electron main-process boundary; keep the current local file save dialog and temporary-file/atomic-save protections.
- Do not send host font indexes containing URLs. If the host sends fonts at all, supply only approved locally bundled font-index bytes. Audit and disable every runtime font/network fetch path.
- Keep the original retained DOCX package immutable. A WordCraft save becomes a new local DOCX copy or passes through Pages' separately guarded import/edit pipeline.
- Do not enable PDF conversion, telemetry, advertising, analytics, cloud sync, hosted AI, customer accounts or external document upload.

The upstream browser font store uses IndexedDB for fonts the user adds locally. The shared host bridge also has an optional `fonts` message which can carry either bytes or an HTTPS URL plus SHA-256. Brightdesk must not use the URL form; any font data must be locally supplied and licence-reviewed.

## Proposed implementation sequence

1. **Restore the exact pinned source needed to build the web app.** Import the complete, required `apps/wordcraft-web` source, complete required generic UI source and all required supporting modules from the pinned upstream tree. Keep WordCraft identity assets, updater/launcher UI and unrelated services excluded. Retain upstream licence and attribution notices.
2. **Remove prohibited dependencies before building.** Trace the full dependency graph from `wordcraft-engine` and `wordcraft-ui-egui`; remove or feature-gate PDF conversion/export without breaking ordinary editing and printing. Add a build-time dependency audit proving the final WebAssembly/runtime bundle has no WordCraft PDF converter.
3. **Build a local offline target.** Produce a reproducible WebAssembly build with all runtime assets bundled inside the Pages app. Audit runtime requests and test with networking disabled.
4. **Implement the Pages host adapter.** Prefer the same-document canvas `data-host="page"` mode first. Add a Pages-owned event bridge for `wordcraft:ready`, `wordcraft:open`, `wordcraft:save`, `wordcraft:dirty` and `wordcraft:failed`; support the shared bridge's version and `saved` acknowledgement only where required. The Electron main process remains the only code that opens save dialogs or writes files.
5. **Connect all three document routes.** Pages sends an approved editable DOCX copy to WordCraft; WordCraft saves a distinct DOCX copy back to Pages' trusted local save path; Pages opens/imports that saved copy and keeps the original safe. Microsoft Word continues to exchange the same local DOCX files. Preserve the current guarded HTML/model preview as a fallback while the embedded editor is proven.
6. **Acceptance gates.** Test Windows, macOS and Linux; keyboard-only use, screen readers and zoom; focus and dialog lifecycle; opening, editing, Save and Save As; dirty/clean state; interrupted/failed transfers; large files and corrupt files; formatting/table round trips; exact installed-app offline behaviour; and the absence of remote network requests and PDF conversion.

## Pinned source references

- [WordCraft browser app manifest](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/apps/wordcraft-web/Cargo.toml)
- [WordCraft browser app entrypoint](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/apps/wordcraft-web/src/main.rs)
- [WordCraft browser runtime and canvas host setup](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/apps/wordcraft-web/src/web.rs)
- [WordCraft browser host adapter](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/apps/wordcraft-web/src/host.rs)
- [WordCraft UI crate manifest](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/crates/ui-egui/Cargo.toml)
- [WordCraft engine manifest](https://github.com/storytold/wordcraft/blob/286aa144262585486645b852ae64dd36ece6478b/crates/engine/Cargo.toml)
- [Shared web-host bridge contract](https://github.com/storytold/craft-libs/blob/823197fcff9ec689f6e09abca9d6976f64f06f84/crates/web-host/README.md)
- [Shared web-host bridge implementation](https://github.com/storytold/craft-libs/blob/823197fcff9ec689f6e09abca9d6976f64f06f84/crates/web-host/src/web.rs)

## Decision

Proceed with the current Pages document-engine work as the safe first bridge. Treat the embedded WordCraft web app as the next major integration stage, not as something already delivered. Do not create a remote iframe or add incomplete upstream source to the runtime. The embedded web app becomes eligible for implementation only after the missing source, PDF dependency, offline assets, Electron origin and platform acceptance blockers are resolved.
