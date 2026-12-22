# Brightdesk Pages — WordCraft Technology Integration Blueprint

**Status:** Research and integration plan; not a feature-completion claim.  
**Target:** `conz20/Brightdesk-Pages`  
**Upstream:** [storytold/wordcraft](https://github.com/storytold/wordcraft)  
**Archive assessed:** `wordcraft-0.21.0.zip` manifest and entry sizes supplied by the project owner  
**Companion:** [WordCraft parity plan](WORDCRAFT_PARITY_PLAN.md), [WordCraft upstream snapshot](WORDCRAFT_UPSTREAM_SNAPSHOT_2026-12-07.md), [Microsoft Word parity matrix](MICROSOFT_WORD_PARITY_MATRIX.md)

## 1. Purpose and product direction

Use WordCraft as a technical and feature reference to improve Brightdesk Pages, an original desktop word processor for Windows, macOS and Linux. Microsoft Word remains the primary customer-facing workflow and interaction benchmark. WordCraft is secondary research; it must not become a second editor, replace Pages, or dictate its visual identity.

Preserve Brightdesk's product name, branding, logos, icons, colours, typography, interface assets and original implementation. Do not copy WordCraft/Craft/ArtCraft logos, product artwork, screenshots, branding, distinctive trade dress or marketing material. Source code and other resources may be reused only after exact-revision, licence, attribution, dependency and distribution review.

## 2. Brightdesk boundaries

- Free desktop software; no subscriptions, trials, billing, customer accounts or compulsory sign-in.
- Local-first and usable offline for ordinary editing, document storage, recovery and approved proofing.
- No telemetry, advertising, analytics, crash reporting, cloud document storage, collaboration service or customer-document uploads.
- No Microsoft or Adobe dependencies, proprietary source code, assets or services.
- No PDF-to-editable conversion. PDF output remains a separately governed Brightdesk capability; do not import a PDF conversion dependency as part of this work.
- Preserve the current Electron/Node Pages application, local persistence, DOCX package retention, recovery and warning behaviour unless a separately reviewed architecture decision approves a change.
- Any future automation/agent interface must be opt-in, local by default, folder-permission bounded and must not silently expose a network port or send document content to a hosted model.
- Customer internet use remains limited to approved official Brightdesk update and official language-resource flows.
- Keep Windows, macOS and Linux support and existing release/toolchain gates.

## 3. Evidence limits and supplied archive

The supplied archive listing describes 1,654 entries, approximately 13.6 MB compressed and 40.4 MB uncompressed. Only directory paths and entry sizes were supplied—not raw source contents. Paths, module names, workspace layout and sizes are confirmed by that manifest. Internal algorithms, runtime behaviour, source quality and feature completeness are not proven by filenames or sizes. Test filenames show intended coverage, not passing results.

The manifest identifies these principal areas:

| Area | Paths | Investigation focus |
|---|---|---|
| Document model | `crates/doc` | Document structure, editing, styles, numbering, sections, tables, math, text, graphics and input guards |
| Engine | `crates/engine` | Commands, document state, I/O, safe save, recovery, packs, templates, ribbon, printing, speech, mailings and accessibility |
| DOCX | `crates/docx` | WordprocessingML import/export, package preservation and round-trip tests |
| Binary bridge | `crates/docbin` | Internal document serialization/model bridge |
| Control/geometry | `crates/control-key` and geometry material | Measurement, units and keyboard/control primitives; inspect exact crate boundaries |
| Desktop | `apps/wordcraft` | Lifecycle, preferences, profiles, native menus, file associations and platform behaviour |
| CLI | `apps/wordcraft-cli` | Headless operations, automation, inspection and repeatable workflows |
| Web | `apps/wordcraft-web` | Browser/WASM host boundaries; not a reason to create a Pages web product |

Important document files include `document.rs`, `edit.rs`, `styles.rs`, `section.rs`, `numbering.rs`, `table.rs`, `math.rs`, `math_edit.rs`, and character/paragraph/table property modules. The engine manifest lists command families for formatting, editing, page layout, tables, references, citations, review, accessibility, objects, shapes, charts, SmartArt, WordArt, mail merge, templates, speech, printing, recovery and file operations.

The DOCX test manifest names round-trip, passthrough, content controls, malformed input, text boxes, Word XML, VML, drawings, custom XML, citations, settings merge, bidi, section metadata, East Asian layout, legacy forms, comments, numbering and related compatibility tests. These tests must be read and run before relying on their behaviour.

## 4. Additional architecture research

The current public upstream README and architecture documentation describe a broader layered workspace than the supplied archive manifest. These are later upstream research leads, not proof that every named crate existed in the supplied 0.21.0 archive or is present in Brightdesk.

| Layer | Upstream component | Responsibility | Brightdesk treatment |
|---|---|---|---|
| L0 | `wordcraft-geom` | Units and measurements | Reuse/adapt after source and licence review |
| L1 | `wordcraft-doc` | Document model/editing | High-priority foundation |
| L1 | `wordcraft-fonts` | Font discovery, shaping and support | High-priority research; verify fonts and platform behaviour |
| L1 | `craft-proof` / `wordcraft-proof` package name | Spelling, grammar and hyphenation | Evaluate offline engine and language-data boundaries |
| L2 | `wordcraft-layout` | Line breaking, pagination, tables, notes, hit testing and display lists | High-priority foundation |
| L2 | `wordcraft-docx` | OOXML Word document reading/writing | High-priority compatibility reference |
| L2 | `wordcraft-formats` | TXT, Markdown, HTML, RTF, ODT and LaTeX | Evaluate each format independently; exclude PDF conversion |
| L3 | `wordcraft-render` | Raster rendering and thumbnails | Evaluate rendering, caching and image handling |
| L3 | `wordcraft-pdf` | PDF generation | Exclude from this integration where it conflicts with Brightdesk's no-PDF-conversion boundary |
| L4 | `wordcraft-engine` | Session, undo, command registry and feature catalogue | Adapt selected concepts behind Brightdesk APIs |
| L5 | `wordcraft-mcp` | MCP command interface | Research only; no automatic adoption/network exposure |
| L5 | `wordcraft-zotero` | Zotero word-processor protocol | Optional future local integration research |
| L6 | `wordcraft-ui-egui` | Replaceable UI frontend | Do not replace Pages Electron UI; study separation only |
| Apps/tooling | Desktop, CLI, web, `xtask` | Platform hosts and quality tooling | Reuse relevant CI/build practices only |

The published architecture describes file readers creating a document model; user actions dispatched through command IDs and a session; layout producing positioned page/display-list data; the UI rendering pages; and file writers saving through engine I/O. This separation is a useful pattern to evaluate, not a mandate to copy the upstream stack.

Additional investigation areas: font shaping and script fallback; proofing/language data; incremental layout; display-list generation; page caching and thumbnails; format adapters; session/undo transactions; macros and automation boundaries; Zotero-style protocol support; reproducible builds; licence/asset checks; dependency-layer checks; hostile-input and property testing. Upstream performance, command-count and test-count claims must be remeasured against the exact pinned revision.

## 5. Expanded feature inventory

### Editing and formatting
Rich text; paragraph and character properties; named/inherited/custom styles; lists and multilevel numbering; sections and columns; page size/orientation/margins; headers/footers/page numbers; Find/Replace; outline/navigation; AutoCorrect/AutoFormat; reusable local content; safe paste; undo/redo; keyboard shortcuts; stable command IDs; local command search; ribbon customisation concepts.

### Layout and rendering
Text shaping and line breaking; page/section flow; keep-with-next and widow/orphan rules; table pagination and repeated header rows; floating objects; notes; headers/footers; hit testing; caret/selection geometry; incremental relayout; thumbnails; high-DPI rendering; print layout and other view modes.

### DOCX/OOXML
Transitional and Strict namespaces; OPC relationships/content types; paragraphs/runs/styles/numbering/sections/tables; headers/footers/notes/fields/hyperlinks; comments/revisions; drawings/images/text boxes/charts/SmartArt/VML; content controls/custom XML; unknown-part preservation; safe handling of embedded objects and macro-related parts; open-edit-save-close-reopen tests; exact package-part comparisons.

Do not claim full DOCX round-trip from a text-only copy-on-write path. Pages main currently documents a narrow preservation path for eligible simple paragraphs. Structural edits and unsupported features must continue to use safe warnings/fallbacks.

### Tables, references and structured content
Table creation/conversion/resizing; cell selection/merge/split; styles/formulas; contents, captions, table of figures; footnotes/endnotes; citations/bibliography/cross-references; index/table of authorities; charts/diagrams/shapes; equation editing and math input; safe content controls and building blocks.

### Review and document quality
Track Changes; accept/reject; comments/replies; reviewing pane; document comparison; document inspector; accessibility checker; print markup. These remain local document workflows, not cloud collaboration.

### Language and accessibility
Offline spelling, grammar and hyphenation where licensed; locale-aware formatting; Australian English evaluation; keyboard-only navigation; screen-reader semantics; focus/high contrast/zoom/reduced motion; local Read Aloud; separate offline dictation proof-of-concept; translation only with a licensed offline engine and approved packs. Read Aloud, dictation, transcription, proofing and translation are distinct features with separate privacy, runtime and acceptance requirements.

### Printing and platform
Native printer discovery/capabilities; print preview; copies/collation/duplex/colour/pages-per-sheet; page ranges and other output modes where supported; margins/scaling/page size/orientation; markup; cancellation/errors; native Windows/macOS/Linux testing; native menus/file dialogs/file associations; profile/preferences; local recovery; safe atomic save; installer/update/uninstall integration.

### Templates and assets
Local templates, Normal/user templates, reusable content, font catalogue/fallback/shaping, font packaging/embedding policy, font licence records, sample documents and regression corpus. Exclude upstream product branding and screenshot assets.

## 6. Reuse/adaptation classifications

| Label | Meaning | Required proof |
|---|---|---|
| Reuse | Adoptable source/resource after obligations are cleared | Exact revision, licence, notices, dependency and test review |
| Adapt | Useful source needing Brightdesk changes | Design notes, compatibility tests and security review |
| Extend | Foundation Brightdesk should build on | Acceptance criteria and staged implementation |
| Investigate | Promising but not yet understood | Exact source inspection and reproducible experiment |
| Exclude | Conflicts with product boundaries or adds unacceptable risk | Recorded reason and affected files/dependencies |

For every adopted item, record upstream path/revision, destination path, licence, modifications, tests and review status. A filename alone is not evidence of implementation or suitability.

## 7. Licensing and supply chain

The archive lists MIT and Apache-2.0 licence texts, ATTRIBUTION, NOTICE, bundled fonts and font-specific SIL Open Font Licence files. That does not establish identical terms for every dependency, font, language pack, fixture or generated asset.

Before distribution: pin the exact upstream commit; retain applicable licence texts and copyright notices; review each dependency's licence and redistribution conditions; review fonts and language data individually; preserve required attribution; produce and inspect a complete third-party inventory/SBOM; distinguish source/binary redistribution, patent terms, notices, build-time dependencies and runtime dependencies; rerun licence checks after every source or dependency change.

The merged source snapshot delivered by [PR #293](https://github.com/conz20/Brightdesk-Pages/pull/293) includes upstream MIT/Apache licence texts, NOTICE and attribution records, a curated manifest and committed Cargo lockfile, pinned Craft support dependencies, reference fonts, English proofing dictionaries, and pinned German/Italian/Polish/Portuguese hyphenation patterns with their original licence headers. These source materials remain subject to Brightdesk's complete distribution and legal review.

## 8. Security and privacy

Treat DOCX, ZIP, XML, images, fonts and embedded content as untrusted. Enforce archive size/entry/path/relationship/XML limits; reject traversal, duplicate/ambiguous paths and unsafe relationships; never fetch external resources automatically; never execute VBA/macros/ActiveX/scripts/arbitrary embedded objects; keep documents and recovery local; validate source IDs and edit markers in the main process; use safe atomic save; make unsupported edits visible; test hostile files and malformed command parameters; constrain automation to approved folders; keep local control services disabled unless explicitly enabled and bounded.

## 9. Proposed Brightdesk architecture

Investigate a separately reviewed Brightdesk document-engine adapter—not a wholesale replacement of the current Pages editor:

1. **Pages Electron UI:** Brightdesk ribbon, backstage, canvas, panes, dialogs, accessibility and platform UX.
2. **Brightdesk document adapter:** Brightdesk-owned API/schema between UI and selected engine capabilities.
3. **Document model:** structure, properties, styles, sections and editing transactions.
4. **Layout service:** line/page layout, tables, pagination, hit testing and display-list generation.
5. **Format adapters:** DOCX and other individually approved formats.
6. **Render adapter:** screen pages/thumbnails, sharing layout output where sound.
7. **Persistence/recovery:** retain Pages local persistence, original DOCX package store, recovery and warning behaviour.
8. **Platform adapters:** native dialogs, printing, menus, fonts, speech and packaging.
9. **Validation:** fixtures, compatibility, hostile-input and platform acceptance.

This is a proposal, not a claim these adapters exist. Keep the current Pages fallback until the new path passes equivalent and expanded tests.

## 10. Staged implementation roadmap

**Phase 0 — provenance:** verify archive checksum, exact tree and source files; compare imported snapshot to pinned upstream; review every file/resource/dependency; distinguish 0.21.0 archive from later upstream main.

**Phase 1 — isolated source/build:** keep source isolated under `vendor/wordcraft-core/`; do not enable unreviewed engine/UI crates as workspace members; run pinned Rust toolchain, locked build/tests and licence checks; fix integration blockers separately; do not connect runtime yet.

**Phase 2 — model/geometry:** define Brightdesk-owned contracts; map a limited operation set; prove invariants and undo/redo; retain existing persistence/recovery; add text/style/list/section/table/mixed-script fixtures.

**Phase 3 — layout/render:** integrate a limited slice behind an adapter/feature gate; compare line breaks, page counts, table flow, headers/footers and object placement; test caret/hit-testing/accessibility; benchmark representative documents; retain fallback.

**Phase 4 — DOCX:** expand safe package inventory; test sections/styles/numbering/tables/notes/revisions/comments/drawings/unknown parts; implement only safe edit semantics; require open/edit/save/reopen and package-part comparisons; preserve cancel-first warnings.

**Phase 5 — feature families:** implement tables, references, review, templates, proofing, objects and accessibility in separate slices. Speech, dictation, printing and mail merge have independent permission/platform gates. Do not expose incomplete commands.

**Phase 6 — release:** exact-head Windows/macOS/Linux tests; real Electron visual/keyboard/screen-reader review; native build/install/upgrade/uninstall; physical printer/audio tests where relevant; offline network-blocked tests except approved update/language flows; complete licence/security review.

## 11. Acceptance evidence

Track independently for every feature: source inspected; licence cleared; Brightdesk implementation commit; exact-head automated test command/result/SHA; format fidelity; security/privacy; visual/accessibility review; native Windows acceptance; native macOS acceptance; native Linux acceptance; release approval. Passing unit tests do not prove DOCX fidelity, visual correctness, printing, microphone support or installer acceptance.

## 12. Current Pages handover and merged source references

Pages `main` remains the authority for the current Brightdesk product and implementation state. The Word-first product/parity plan and the narrow DOCX text-edit preservation path remain in place; the vendor imports below do not replace the Electron/Node application or establish feature parity.

The source and reference work is merged through these pull requests:

- [PR #293 — Import curated WordCraft core source and resources](https://github.com/conz20/Brightdesk-Pages/pull/293) is merged. It preserves the curated document/geometry/font/layout/DOCX/format/rendering/document-binary/control-key and engine source snapshot under `vendor/wordcraft-core/`, along with pinned dependencies, fonts and licensed language resources. Its Rust workspace validation passed on the reviewed head.
- [PR #294 — Preserve additional technical references](https://github.com/conz20/Brightdesk-Pages/pull/294) is merged. It adds selected CLI automation/tests, desktop platform modules/tests, web-host portability examples, `xtask` maintenance/parity tools, architecture/format/layout/proofing/recovery/security/release/localization documentation, and inactive packaging/workflow examples under `vendor/wordcraft-core/reference/`.
- [PR #297 — Preserve generic UI feature source](https://github.com/conz20/Brightdesk-Pages/pull/297) is merged. It adds a 564-file reference-only subset of the generic egui UI crate under `vendor/wordcraft-core/reference/ui-egui/`, including command icons, UI feature modules, dialogs, panes, ribbon/canvas interactions and tests.

The superseded [PR #285](https://github.com/conz20/Brightdesk-Pages/pull/285) was closed after PR #293 rebuilt and merged the curated source import against the current `main`.

### What the merge does and does not mean

- All imported source and resource material is isolated under `vendor/wordcraft-core/`; the existing Electron/Node Pages app and Brightdesk UI remain the product implementation.
- The additional technical docs, packaging scripts and copied workflow examples are inert references. They are not active GitHub Actions workflows, installer scripts or release processes.
- The egui subset is incomplete and is not a buildable or drop-in Electron frontend. It is included to inspect and selectively adapt generic feature behaviour using Brightdesk-owned components.
- Upstream app-shell, credits/About and updater UI files, launcher/social-brand icons, product logos/wordmarks, screenshots, themes and installer artwork are excluded. Required copyright, licence and attribution notices are retained as legal provenance.
- The upstream engine is not enabled as an active workspace member because it depends on the upstream PDF crate. No PDF-to-editable conversion dependency is introduced.
- No runtime integration, Microsoft Word/OOXML parity, production security approval or complete distribution licence clearance is claimed. Those remain separate implementation and release gates.

### Recorded verification

- PR #293: curated Rust workspace validation, README freshness, Pages checks and archive validation passed before merge.
- PR #294: curated Rust workspace validation, README freshness, Pages checks and archive validation passed before merge.
- PR #297: Pages `npm test`, README freshness and archive validation passed before merge. Native installer/release build steps were skipped because the change only adds inert reference material.

The existing Pages parity plan contains the broader Microsoft Word feature inventory, product experience blueprint, feature catalogue, print/output requirements, Suite integration contracts and offline speech evaluation. This integration blueprint complements those records and does not supersede them.

## 13. Source files to inspect next

**Workspace/legal:** `Cargo.toml`, `Cargo.lock`, `README.md`, `ROADMAP.md`, `AGENTS.md`, `GLOSSARY.md`, `ATTRIBUTION.md`, `NOTICE`, `LICENSE-MIT`, `LICENSE-APACHE`, all font OFL files.

**Document model:** `crates/doc/src/lib.rs`, `document.rs`, `edit.rs`, `styles.rs`, `section.rs`, `numbering.rs`, `table.rs`, `math.rs`, `math_edit.rs`, `props/char_props.rs`, `props/para_props.rs`, `props/table_props.rs`.

**Engine:** `crates/engine/src/lib.rs`, `cmd.rs`, `io.rs`, `io/safe_save.rs`, `file_access.rs`, `ribbon.rs`, `print.rs`, `recovery.rs`, `recovery/desktop.rs`, `packs.rs`, `normal_template.rs`, `custom_dict.rs`, `keymap.rs`, `speech.rs`, `cmd/accessibility.rs`, `cmd/mailings/merge.rs`, `cmd/review/changes.rs`, `cmd/review/comments.rs`, `cmd/references/toc.rs`, `cmd/table_formula.rs`.

**DOCX:** `crates/docx/src/lib.rs`, `model_bridge.rs`, `tests/it/roundtrip.rs`, `passthrough.rs`, `content_controls.rs`, `malformed.rs`, `privacy.rs`, `word_xml.rs`, `drawing_payload.rs`, `citations.rs`, `settings_merge.rs`.

**Apps/CI and reference UI:** selected desktop/CLI/web-host modules and tests are now preserved under `vendor/wordcraft-core/reference/apps/`; the generic UI feature subset is under `vendor/wordcraft-core/reference/ui-egui/` with an explicit exclusion list in its README. Selected upstream workflows and packaging examples are inert references under `reference/workflows/` and `reference/packaging/`.

## 14. Research references

- [WordCraft repository](https://github.com/storytold/wordcraft)
- [WordCraft README/architecture overview](https://github.com/storytold/wordcraft/blob/main/README.md)
- [WordCraft architecture notes](https://github.com/storytold/wordcraft/blob/main/docs/architecture.md)
- [WordCraft workspace manifest](https://github.com/storytold/wordcraft/blob/main/Cargo.toml)
- [WordCraft roadmap](https://github.com/storytold/wordcraft/blob/main/ROADMAP.md)
- [WordCraft parity checklist](https://github.com/storytold/wordcraft/blob/main/docs/parity-checklist.md)
- [Microsoft Word support](https://support.microsoft.com/en-us/word/)

Upstream documentation changes over time. Cite the exact upstream commit and file revision for each technical decision. Do not mix archive 0.21.0 evidence with later upstream-main claims.

## 15. Completion definition

This integration work is complete only when the source snapshot is verified; every reused file/resource has a documented licence decision; the Brightdesk adapter/fallback is agreed; selected model/layout/render/DOCX slices pass their acceptance tests; unsupported edits remain safe and visible; approved workflows pass exact-head and native Windows/macOS/Linux acceptance; and Pages documentation accurately describes shipped functionality. No WordCraft/Craft/ArtCraft branding, logos or proprietary assets may enter the product.

Until then, this document is the integration blueprint and research register—not a feature-completion claim.

## 16. Brightdesk document-engine protocol v1 — implementation started

The first protocol slice was prepared in [PR #302](https://github.com/conz20/Brightdesk-Pages/pull/302) and is being reviewed on the current-main rebased continuation [PR #316](https://github.com/conz20/Brightdesk-Pages/pull/316). It adds `src/document-engine-contract.js` and focused Node tests for a Brightdesk-owned JSON envelope. Protocol v1 has a fixed version, correlated request IDs, an allow-list of operation names, plain-JSON object payloads, a 1 MiB request/response budget, bounded nesting, and deterministic typed validation failures. The trusted Electron main process exposes a sender-validated, main-frame-only capability handshake through the context-isolated preload. The adapter is connected through the local sidecar supervisor; capability discovery reports disabled until the explicit development opt-in is set. This contract is intentionally independent of upstream Rust types.

**Runtime boundary:** the Rust adapter, native binary packaging, document-model operations, font/layout/render calls and UI feature gates are now connected through the local, opt-in sidecar path described below. The packaged customer build remains disabled by default; existing Electron/DOM editing, local persistence, recovery and DOCX package retention remain the fallback and source of truth. The sidecar must continue to fail closed when the Pages product identity, explicit development opt-in, protocol validation or packaged-build restrictions are not satisfied.

See [`DOCUMENT_ENGINE_PROTOCOL.md`](DOCUMENT_ENGINE_PROTOCOL.md) for the envelope, limits and operation catalogue.

## 17. Native document adapter — implementation slice

The Brightdesk-owned Rust adapter now lives at `vendor/wordcraft-core/adapters/brightdesk-document-engine/` and is a member of the curated Cargo workspace. It exposes a bounded JSON-lines process protocol with nine operations: capabilities, document create/open, structured snapshot, guarded single-run text replacement, undo, redo, layout and page rendering. Documents are held in process memory only in this first slice; no customer file paths or network interfaces are accepted.

The adapter uses the curated `wordcraft-doc`, `wordcraft-fonts`, `wordcraft-layout` and `wordcraft-render` crates behind the Brightdesk-owned boundary. Layout and rendering use local bundled/system fonts, and page preview output is bounded by input, pixel and response budgets. Unit/integration tests cover model round-trip, one-run text replacement with formatting preservation, undo/redo, stale-text rejection, run-boundary rejection, page layout, PNG rendering, invalid requests, unsupported operations and oversized messages.

**Not enabled by default in the installed product:** Electron has an opt-in main-process supervisor and fixed preload methods, and the Pages packaging configuration builds and adds a platform-specific sidecar resource. The normal runtime gate remains off, including in packaged builds. The original PR #302 head passed Windows, macOS and Linux native sidecar/package smoke checks; the current-main rebased PR #316 must pass fresh exact-head checks before merge. Existing Pages editing, local persistence, recovery and retained-DOCX package preservation remain authoritative.

The Rust workspace validation workflow runs when adapter sources change and tests the adapter with the exact committed lockfile. Cross-platform native sidecar builds and packaged-app smoke checks are part of the PR #316 validation workflow. Installer artifact creation/installation, upgrade/uninstall, signing/notarisation and full customer release acceptance remain separate gates; a Rust test pass alone is not native acceptance.


## 18. Opt-in Electron sidecar and native build path

Pages now has a main-process sidecar supervisor in `src/document-engine-process.js`. It resolves only the expected Brightdesk resource path for the current platform, checks the executable file, starts it without a shell, uses a minimal child environment, negotiates capabilities and communicates over bounded JSON lines. It correlates request IDs, caps in-flight requests, validates response envelopes and types, applies timeouts and closes the process when Pages quits or protocol validation fails. The context-isolated preload exposes fixed document operations; the main process validates the trusted main-frame sender and Pages product identity.

Packaged Brightdesk Pages starts the locally built sidecar from the staged application resources. Development builds retain the explicit `BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1` opt-in. The existing Pages editor, persistence, DOCX retention and recovery remain available as fallback paths when the optional native adapter cannot start.

The Pages native build path compiles Windows x64, universal macOS (arm64 + x64 combined with `lipo`) and Linux x64 binaries. Electron packaging adds the sidecar as an extra resource for Pages only; the other nine Brightdesk applications do not receive this engine. Exact-head native builds, unpacked app packaging, sidecar verification, offline local-document layout smoke tests and packaged Electron first-run/Terms-acceptance/restart checks passed on Windows, macOS and Linux on the earlier PR #302 head in the 14 December 2026 run recorded below. Those results are historical evidence for that head; PR #316 is a rebased continuation and is running fresh exact-head validation. Installer artifact creation/installation, upgrade/uninstall validation and full disconnected-device acceptance remain separate release gates.


## 19. Renderer client and capability negotiation

The renderer loads `src/pages-document-engine-client.js` before the main Pages application script. The client exposes only named Brightdesk operations through the isolated preload bridge: create/open/snapshot, guarded text replacement by validated paragraph path, undo/redo, layout, page rendering, temporary document close and retained-DOCX import. It validates title/text inputs, active document identifiers, paragraph-path shape and indexes, and render parameters; it caches capability negotiation and rejects operations when the sidecar is disabled or does not advertise the operation.

The standalone Pages renderer negotiates engine capabilities at startup only when it has the Pages product identity and only exposes preview/editor actions when the opt-in sidecar reports the required operations, including native HTML export. The handshake does not automatically create, open, import, modify or replace the active customer document. The existing DOM editor and document persistence remain authoritative. The preview is an explicit, reversible editing experiment; it does not migrate the normal Pages editing path.


## 20. Temporary native preview and session lifecycle

The adapter supports `document.close` and bounds a session to four open documents with ten undo snapshots per document. The renderer client exposes `closeDocument()` and clears its active ID after a successful close.

The Pages View ribbon adds **WordCraft Pages preview** and, when a retained source package exists, **Original Word package preview** only when the opt-in sidecar reports the required capabilities. The first imports `serializePagesDocument()` from the current editor through `wordcraft-formats::html`, so unsaved editor changes, supported character formatting, headings, lists and tables are represented in the temporary WordCraft model. The second reads the retained original DOCX through the hash-checked package store and remains a separate source comparison. Both ask the Rust layout engine for pagination and display bounded local PNG pages in an accessible dialog with previous/next navigation. Closing either dialog calls `document.close`; preview errors also attempt cleanup. Neither path changes the active Pages editor, saved HTML, recovery state or original DOCX package.

The HTML preview imports supported HTML structure into WordCraft rather than flattening the editor to plain text. It offers a bounded first-pass text editor for existing runs in top-level paragraphs and table-cell paragraphs, including nested table cells. The editor sends validated WordCraft paragraph paths, preserves run formatting, caps the session at 200 editable controls and 5,000 scanned blocks/cells, and keeps table geometry and structure unchanged. Undo/Redo and an explicit sanitizer/structure-checked Apply action connect the temporary session back to Pages' existing local persistence. The HTML preview also keeps a separate, integrity-checked WordCraft model cache in the app's local user-data folder. Each Pages document has a stable local UUID; the cache is reused only when the SHA-256 of the current Pages HTML and normalized page settings still match. A mismatch is a cache miss and the current Pages HTML is imported again. The cache is never canonical: Pages HTML, its local recovery system and the retained original DOCX package remain authoritative. The cache is bounded to 32 MiB per model and 500 MiB total and is accessed only when the opt-in sidecar is ready. This is not a migration of the normal editor or a full fidelity guarantee. Headers/footers, comments, citations, references and advanced Word objects still require dedicated bridges; retained-DOCX preview remains the separate comparison for original package structure.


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

The HTML bridge supports a narrow edit loop: the preview can edit one existing formatted text run in a top-level paragraph or table-cell paragraph (including nested tables), then export bounded HTML for an explicit guarded Apply action into Pages' current editor. Paragraph paths are validated against WordCraft's block/table path format; the selected run's formatting is preserved and the table structure is not directly edited. The active native document remains temporary process memory, while its structured model is retained separately in a local cache bound to the Pages document UUID, exact HTML digest and normalized page-settings digest. A cache is reopened only on a matching source and layout fingerprint; it is never authoritative over Pages HTML or recovery. This does not replace Pages' editor, local HTML persistence, recovery snapshots, DOCX package retention or existing DOCX export path. Embedded media and advanced objects remain subject to separate preservation checks; headers/footers, footnotes, comments/revisions and installed-app save/reopen acceptance remain outstanding.


## 24. Local embedded-image handling for Pages HTML preview

The `document.importHtml` adapter path uses a small image loader for embedded data URIs. It accepts only base64 `data:image/png`, `data:image/jpeg`, `data:image/gif` and `data:image/webp` content, with the decoded payload bounded by the same 700 KiB HTML-import limit. It does not resolve relative paths, `file:` URLs, `blob:` URLs or remote HTTP(S) URLs, and it performs no network request. The images are passed into WordCraft's document media store so the native renderer can lay them out with the imported document. Unsupported image sources remain outside this preview slice rather than being fetched implicitly.

## Embedded WordCraft browser-host integration assessment — 14 December 2026

A further source review found a pinned upstream browser-host app under `apps/wordcraft-web` and a shared `craft-web-host` message contract. Its supported host flow can open documents from a parent Pages page, return saved document bytes to that page, and report ready/dirty/failed state. The WordCraft canvas can also run in same-document host mode using `data-host="page"` and DOM custom events.

This is a promising future route for a genuine embedded WordCraft editor inside Brightdesk Pages. It is **not currently built or integrated**: the local `reference/apps/web-host` and `reference/ui-egui` folders are incomplete reference-only selections; the full upstream web app and required UI source are not in the active curated workspace. The upstream engine manifest also directly depends on `wordcraft-pdf`, which conflicts with Brightdesk's no-PDF-conversion boundary. The `?host=parent` mode requires same-origin framing and refuses opaque origins, so Pages' current `file://` Electron loading cannot be assumed to work. A same-document canvas host is a candidate to test before considering a custom Electron protocol.

The findings, required source recovery, PDF-dependency removal, offline/network restrictions, Electron-origin constraints and proposed implementation/acceptance sequence are recorded in [WORDCRAFT_EMBEDDED_HOST_RESEARCH.md](WORDCRAFT_EMBEDDED_HOST_RESEARCH.md). Treat that document as a feasibility plan only; the current opt-in native document-engine adapter remains the implemented first bridge.


## 25. WordCraft licence and attribution files in Pages packages

The Pages installer/app allowlists now explicitly include the vendored WordCraft component's `LICENSE-APACHE`, `LICENSE-MIT`, `NOTICE` and `ATTRIBUTION.md`. Both the general `package.json` build configuration and the standalone `electron-builder.app.config.js` include these files, so the Pages application package carries the upstream dual-licence texts and the upstream third-party asset/notice inventory alongside the native sidecar. A release-readiness regression test verifies that each source file exists and remains present in both packaging allowlists.

This closes the packaging omission for those four WordCraft legal materials; it does **not** complete the wider distribution licence review. Before a public release, still review the complete linked Rust dependency licence set, every bundled font and language-data licence, build-time versus runtime dependencies, the final installed-app file inventory, and the complete third-party inventory/SBOM. Keep Brightdesk's own MIT licence separate from the upstream WordCraft notices. No WordCraft, Craft or ArtCraft product branding is adopted.


### Exact-head native platform validation — 14 December 2026

At PR head `dae93dde8827ad0e9cdec2ed90229543e3335f64`, GitHub Actions run [49228714799](https://github.com/conz20/Brightdesk-Pages/actions/runs/49228714799) completed successfully. The exact-head JavaScript job installed the locked dependencies and passed `npm test`: 688 tests, 686 passed, 2 skipped, 0 failed.

The native matrix passed for Windows x64, universal macOS and Linux x64. On each platform the workflow built the native adapter, packaged an unpacked Brightdesk Pages application, verified the included sidecar, and successfully started it for a local document create/snapshot/layout smoke test. The sidecar handshake reported protocol 1 and `networkAccess: false`.

The same packaged Electron application then passed the real first-run Terms display and acceptance, main Pages renderer startup, and restart with the same isolated user profile. The explicit success messages were recorded for `win`, `mac` and `linux`. On the Ubuntu 26.04 runner, where `kernel.apparmor_restrict_unprivileged_userns=1`, an app-specific AppArmor profile granted the packaged Pages executable the `userns` permission; Chromium sandboxing was not disabled.

This verifies the unpacked packaged-app launch path and the sidecar's declared network-disabled protocol mode. It does not verify full operating-system network isolation, public installer creation/installation, upgrade/uninstall behaviour, signing/notarisation, physical printing/audio, or full DOCX fidelity. The WordCraft native sidecar remains opt-in for development and disabled by default in the customer product.
