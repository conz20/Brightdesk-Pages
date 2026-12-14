[object Object]
## 16. Brightdesk document-engine protocol v1 — implementation started

The first implementation slice is tracked in [PR #302](https://github.com/conz20/Brightdesk-Pages/pull/302). It adds `src/document-engine-contract.js` and focused Node tests for a Brightdesk-owned JSON envelope. Protocol v1 has a fixed version, correlated request IDs, an allow-list of initial operation names, plain-JSON object payloads, a 1 MiB request/response budget, bounded nesting, and deterministic typed validation failures. The trusted Electron main process also exposes a sender-validated, main-frame-only capability handshake through a single context-isolated preload method; it currently reports the engine as disabled because the native adapter is not connected. This contract is intentionally independent of upstream Rust types.

**Not yet connected:** the Rust adapter crate/process, native binary packaging, document-model operations, font/layout/render calls and UI feature gates remain subsequent slices. The protocol implementation does not activate WordCraft code in the Pages runtime. Existing Electron/DOM editing, local persistence, recovery and DOCX package retention remain the fallback and source of truth. The native engine must remain disabled until exact-head tests and per-platform native validation pass.

See [`DOCUMENT_ENGINE_PROTOCOL.md`](DOCUMENT_ENGINE_PROTOCOL.md) for the envelope, limits and operation catalogue.

## 17. Native document adapter — implementation slice

The Brightdesk-owned Rust adapter now lives at `vendor/wordcraft-core/adapters/brightdesk-document-engine/` and is a member of the curated Cargo workspace. It exposes a bounded JSON-lines process protocol with nine operations: capabilities, document create/open, structured snapshot, guarded single-run text replacement, undo, redo, layout and page rendering. Documents are held in process memory only in this first slice; no customer file paths or network interfaces are accepted.

The adapter uses the curated `wordcraft-doc`, `wordcraft-fonts`, `wordcraft-layout` and `wordcraft-render` crates behind the Brightdesk-owned boundary. Layout and rendering use local bundled/system fonts, and page preview output is bounded by input, pixel and response budgets. Unit/integration tests cover model round-trip, one-run text replacement with formatting preservation, undo/redo, stale-text rejection, run-boundary rejection, page layout, PNG rendering, invalid requests, unsupported operations and oversized messages.

**Not enabled by default in the installed product:** Electron now has an opt-in main-process supervisor and fixed preload methods, and the Pages packaging configuration builds and adds a platform-specific sidecar resource. The normal runtime gate remains off. Native Windows/macOS/Linux build output still needs a successful platform matrix run and installed-app validation before the sidecar can be enabled for customers. Existing Pages editing, local persistence, recovery and retained-DOCX package preservation remain the active product path.

The Rust workspace validation workflow now runs when adapter sources change and tests the adapter with the exact committed lockfile. Cross-platform native builds and installer packaging are a separate next slice; a Linux Rust test pass alone is not native acceptance for Windows or macOS.


## 18. Opt-in Electron sidecar and native build path

Pages now has a main-process sidecar supervisor in `src/document-engine-process.js`. It resolves only the expected Brightdesk resource path for the current platform, checks the executable file, starts it without a shell, uses a minimal child environment, negotiates capabilities and communicates over bounded JSON lines. It correlates request IDs, caps in-flight requests, validates response envelopes and types, applies timeouts and closes the process when Pages quits or protocol validation fails. The context-isolated preload exposes fixed document operations; the main process validates the trusted main-frame sender and Pages product identity.

The development-only opt-in is `BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1`. It is not set by the product or installer. With the variable absent, no native process starts and capability discovery reports disabled. Existing Pages editing, persistence, DOCX retention and recovery remain the active customer-facing path.

The Pages native build path compiles Windows x64, universal macOS (arm64 + x64 combined with `lipo`) and Linux x64 binaries. Electron packaging adds the sidecar as an extra resource for Pages only; the other nine Brightdesk applications do not receive this engine. The build commands and workflow setup are committed, but native platform builds, installer verification and installed-app launch acceptance remain outstanding.


## 19. Renderer client and capability negotiation

The renderer now loads \`src/pages-document-engine-client.js\` before the main Pages application script. The client exposes only the named Brightdesk operations through the isolated preload bridge: create/open/snapshot, guarded text replacement, undo/redo, layout, page rendering, temporary document close and retained-DOCX import. It validates title/text inputs, active document identifiers and render parameters, caches capability negotiation and rejects operations when the sidecar is disabled or does not advertise the operation.

The standalone Pages renderer negotiates engine capabilities at startup only when it has the Pages product identity. That handshake does not automatically create, open, import, modify or replace the active customer document. The existing DOM editor and document persistence remain authoritative. The next integration slice is an explicit, reversible preview/editor workflow that can compare native layout and rendering with current Pages output before any normal editing path is migrated.


## 20. Temporary native preview and session lifecycle

The adapter supports `document.close` and bounds a session to four open documents with ten undo snapshots per document. The renderer client exposes `closeDocument()` and clears its active ID after a successful close.

The Pages View ribbon adds **WordCraft Pages preview** and, when a retained source package exists, **Original Word package preview** only when the opt-in sidecar reports the required capabilities. The first imports `serializePagesDocument()` from the current editor through `wordcraft-formats::html`, so unsaved editor changes, supported character formatting, headings, lists and tables are represented in the temporary WordCraft model. The second reads the retained original DOCX through the hash-checked package store and remains a separate source comparison. Both ask the Rust layout engine for pagination and display bounded local PNG pages in an accessible dialog with previous/next navigation. Closing either dialog calls `document.close`; preview errors also attempt cleanup. Neither path changes the active Pages editor, saved HTML, recovery state or original DOCX package.

The HTML preview now imports supported HTML structure into WordCraft rather than flattening the editor to plain text. It is still a read-only renderer comparison, not a migration of customer documents. Embedded images, headers/footers, comments, citations, references and advanced Word objects still require dedicated bridges; the retained-DOCX preview remains the separate comparison for original package structure.


## 21. Read-only preview of retained Word documents

The Pages View ribbon now distinguishes between **WordCraft DOCX preview** and the existing plain-text native preview. When the active Pages document originated from a DOCX package and retains a verified 64-character SHA-256 source ID, the preview action asks the trusted Electron main process to read that retained package from the local DocxPackageStore. The renderer supplies only the source ID and title; it cannot pass a file path or arbitrary package bytes.

The main process verifies the package through the store's hash-checked read path, calculates its SHA-256 digest and transfers the bytes to the opt-in Rust sidecar using ordered `document.importDocx.start`, `document.importDocx.chunk`, `document.importDocx.finish` and `document.importDocx.cancel` operations. Each chunk is at most 256 KiB; the adapter accepts no more than 50 MiB per package, checks chunk order and final byte count, verifies the full SHA-256 digest, then invokes the pinned local `wordcraft-docx` reader to create a temporary in-memory document. A mismatched finish ID cannot discard another active transfer. Failed transfers are cancelled by the main process when possible.

The Pages editor, recovery snapshot, saved HTML and retained original DOCX package remain unchanged. The preview is based on the retained original package, not unsaved edits currently in the Pages editor. Closing the preview releases the temporary engine document. The UI renders bounded local PNG pages and provides previous/next navigation across the pagination result; this is a renderer comparison and not a guarantee of perfect Word fidelity. Writing DOCX edits back from the native engine, migrating the normal Pages editor, synchronising unsaved changes, and full multi-page/feature parity are still separate implementation and acceptance gates.


## 22. Offline Brightdesk font registration in the WordCraft layout engine

The native adapter now registers the additional Brightdesk font families directly into WordCraft's process-local `FontDb` through the supported `FontDb::add_document_fonts` API. It embeds the exact licensed TTF assets from `vendor/brightdesk-fonts/assets/fonts/` at compile time: Archivo, Geist Mono, Roboto (regular and italic), Open Sans (regular and italic), IBM Plex Sans (regular and italic), Playfair Display (regular and italic) and Carter One. Inter, Source Sans 3, Source Serif 4 and JetBrains Mono are already present in WordCraft's curated bundled font set.

This makes the same Pages font catalogue available to the opt-in native preview without downloading fonts or requiring the user to install them system-wide. The original font files, OFL notices and SHA-256 verification remain in the Brightdesk font archive. A Rust adapter test checks that each additional Brightdesk family is loaded before native layout is used. This does not change the normal Electron editor's font renderer or make the native sidecar default-on.


## 23. Current Pages HTML to WordCraft document-model bridge

The opt-in sidecar now depends on the already curated `wordcraft-formats` workspace crate and calls its `html::import` entry point. The adapter accepts the Pages editor's current `serializePagesDocument()` output, converts it into WordCraft's structured `Document` model, and creates a temporary session document for local layout/rendering. The bridge preserves supported HTML structure such as headings, paragraphs, inline bold/italic formatting, lists and tables instead of reducing the current editor to plain text.

The protocol operation is `document.importHtml`, exposed only through the fixed `importNativeHtmlDocument` preload method. HTML must be non-empty and is limited to 700 KiB UTF-8 per import so the JSON-lines protocol remains within its 1 MiB request bound. The adapter validates the imported block count before opening it. The current Pages HTML is preferred for the **WordCraft Pages preview**, ensuring unsaved editor changes are represented. The **Original Word package preview** remains a separate action using the protected SHA-256 package store; it deliberately shows the retained original source rather than the current edited HTML.

This is a read-only bridge. It does not replace Pages' editor, local HTML persistence, recovery snapshots, DOCX package retention, or existing DOCX export path. Embedded image binary transfer, headers/footers, footnotes, comments/revisions, embedded fonts from source files and other advanced parts are not yet all mapped through HTML. Full bidirectional editing and save/reopen synchronisation remain separate acceptance gates.


## 24. Local embedded-image handling for Pages HTML preview

The `document.importHtml` adapter path uses a small image loader for embedded data URIs. It accepts only base64 `data:image/png`, `data:image/jpeg`, `data:image/gif` and `data:image/webp` content, with the decoded payload bounded by the same 700 KiB HTML-import limit. It does not resolve relative paths, `file:` URLs, `blob:` URLs or remote HTTP(S) URLs, and it performs no network request. The images are passed into WordCraft's document media store so the native renderer can lay them out with the imported document. Unsupported image sources remain outside this preview slice rather than being fetched implicitly.
