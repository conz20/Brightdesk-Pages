# Brightdesk Pages document-engine protocol

**Status:** Protocol v1 contract with an opt-in Electron sidecar and retained-DOCX import; disabled in the normal product.
**Owner:** Brightdesk Pages.
**Runtime boundary:** Renderer ↔ trusted Electron main process ↔ Brightdesk Rust adapter.

## Principles

- The renderer never imports Rust or upstream WordCraft types.
- The Electron main process validates sender identity and protocol envelopes.
- The Rust adapter is a separate implementation behind this Brightdesk-owned contract.
- Every request is correlated by a bounded request ID and carries an explicit protocol version.
- Payloads are plain JSON objects only; reject cycles, non-finite numbers, unsafe object keys, non-JSON values and excessive nesting.
- Request and response JSON are each limited to 1 MiB.
- Unsupported operations and protocol versions fail deterministically.
- No network, remote document service, PDF conversion, telemetry or customer-document upload is part of this protocol.

## Envelope

A request contains `protocolVersion`, `requestId`, `operation` and object-valued `payload`.

A success response contains `protocolVersion`, the same `requestId`, `ok: true` and an object-valued `result`.

A failure response contains `protocolVersion`, the same `requestId`, `ok: false` and an `error` object with a stable uppercase code, bounded message and boolean `retryable` flag.

## Initial operation catalogue

- `engine.capabilities`
- `document.create`
- `document.open`
- `document.snapshot`
- `document.layout`
- `document.render`
- `document.replaceText`
- `document.undo`
- `document.redo`
- `document.close`
- `document.importDocx.start`
- `document.importDocx.chunk`
- `document.importDocx.finish`
- `document.importDocx.cancel`
- `document.importHtml`
- `document.exportHtml`
- `document.exportDocx`
- `document.exportDocx.start`
- `document.exportDocx.chunk`
- `document.exportDocx.finish`
- `document.exportDocx.cancel`

The Rust adapter implements the document operations in a separate, session-local process binary. `document.layout` uses the pinned local font database and pagination engine; `document.render` returns a bounded PNG page preview. `document.replaceText` requires exact expected source text and a UTF-8 byte offset, and restricts the first edit slice to one existing formatted run with no inline objects; it preserves that run's character formatting and uses UTF-8 byte offsets (matching WordCraft's serialized run lengths), including for multi-byte characters. Undo and redo retain bounded in-memory document snapshots. Retained DOCX import uses a four-step start/chunk/finish/cancel transfer. Pages reads the original package by its validated SHA-256 identifier in the trusted main process, then sends ordered chunks of at most 256 KiB; the Rust adapter caps packages at 50 MiB, verifies the complete package hash and parses it with the pinned local wordcraft-docx reader before creating a temporary document. The renderer receives no file path or package bytes. The `document.importHtml` operation converts the current Pages editor HTML through the curated `wordcraft-formats::html` importer into a structured WordCraft document, preserving supported headings, paragraphs, formatted runs, lists and tables. The `document.exportHtml` operation serializes the active structured WordCraft model back through the curated `wordcraft-formats::html` exporter; it returns only bounded `text/html` (700 KiB maximum), never a file path or direct filesystem write. Both the current Pages-HTML session and retained-DOCX session expose a first-pass editor for individual text runs in top-level paragraphs and paragraphs nested in table cells; the DOCX session edits a temporary WordCraft model derived from the retained source package. The client passes a WordCraft paragraph path (`[block]` for a top-level paragraph, or `[table block, row, cell, block]` repeated for nested table paragraphs); the adapter validates path shape and bounded indexes, preserves the selected run's existing character formatting, and uses UTF-8 byte offsets. The preview traversal supports up to 18 table levels, scans at most 5,000 blocks/cells and creates at most 200 editable run controls per preview. Each successful edit refreshes local pagination; visible Undo and Redo controls use the adapter's bounded temporary-session history. Table and row/cell structure is not changed by this text-only operation. The current HTML preview also keeps a separate local cache of the structured WordCraft model. Each cache record is tied to a stable local Pages UUID, a SHA-256 digest of the current Pages HTML, a SHA-256 digest of normalized page settings and an integrity digest of the serialized model. The Electron main process computes these digests and writes the cache atomically under the app's local user-data folder. A changed HTML or page-layout fingerprint is a cache miss; malformed, symlinked, oversized or checksum-invalid records are rejected. The cache is capped at 32 MiB per model and 500 MiB aggregate, and fixed sender-validated Pages-only IPC reads or writes it only while the opt-in sidecar is ready. The HTML preview also offers a per-document **Forget saved WordCraft model** action with an explicit confirmation; its fixed IPC handler validates the Pages document UUID and deletes only that one cache record. The deletion does not modify the Pages document, its recovery data or the retained original DOCX package. It does not start or enable the native sidecar. It is a local cache companion, not the canonical document model: Pages' current HTML, local recovery and the retained original DOCX package remain authoritative. The retained DOCX package itself remains immutable: edits take place only in a temporary WordCraft model, and DOCX export creates a separate local copy rather than replacing the original package.

## Limits and validation

- Protocol version: 1.
- Request ID: 1–128 ASCII letters, digits, dot, underscore, colon or hyphen.
- Request JSON: 1 MiB maximum.
- Response JSON: 1 MiB maximum.
- Current Pages HTML import and native HTML export: 700 KiB UTF-8 maximum per document.
- JSON nesting: 64 levels maximum.
- Payload and result: plain JSON objects; arrays and primitives are not top-level payloads.
- Failure code: 1–64 uppercase ASCII letters, digits or underscores.
- Failure message: 2,000 characters maximum.

## Electron capability handshake

The trusted Electron main process exposes `document-engine:capabilities`, `document-engine:request` and the fixed `document-engine:import-docx` handler only to the Pages main frame. The DOCX import handler accepts only a retained SHA-256 source identifier and title, reads the hash-checked package from `DocxPackageStore`, and sends bounded ordered chunks to the sidecar. HTML import and export are available only through named preload methods and the same sender-validated, Pages-only `document-engine:request` handler. The context-isolated preload exposes fixed named document methods; it does not expose arbitrary IPC, filesystem paths or a general process interface. By default, capability discovery returns `state: disabled`, `enabled: false`, no active operations, and reason `NATIVE_ADAPTER_NOT_CONNECTED`. An explicit development opt-in (`BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1`) lets the main process start the fixed sidecar binary, negotiate its capabilities, enforce bounded JSON-lines messages and close the process on quit or protocol failure. The `engine.capabilities` handshake must explicitly include `networkAccess: false`; the process manager fails closed if the field is missing or true, and exposes the validated false value to the Pages client. The curated adapter's locked normal dependency graph is also checked in CI for known network clients/transports and PDF packages. Packaged Brightdesk Pages starts the fixed sidecar from the staged `resources/document-engine` path without requiring an environment variable. Development builds retain the explicit `BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1` opt-in. The package is built from the platform-specific Windows/Linux binary or universal macOS binary; the sidecar remains local-only and fails closed on protocol or startup errors.

## Implementation status

PR #302 includes a separate Rust adapter crate implementing create/open/snapshot, guarded one-run text replacement with undo/redo, font-backed layout, bounded page PNG rendering, retained DOCX import, structured import of current Pages HTML, bounded HTML export and chunked DOCX export. The retained DOCX import verifies the original package SHA-256, uses bounded ordered chunks and invokes the pinned local DOCX reader to create a temporary WordCraft document model. The temporary model exposes the same limited text-run editor for top-level paragraphs and nested table-cell paragraphs, addressed by validated document paths; each edit preserves the selected run's existing character formatting. For a Pages-HTML session, a separate explicit, sanitizer- and structure-checked action can apply supported text changes back into the existing Pages HTML editor. For a retained-DOCX session, the user can export the edited WordCraft model as a separate local DOCX copy using ordered 256 KiB chunks, a 50 MiB cap, SHA-256 verification and an atomic temporary-file save. Export never overwrites the retained original package or the Pages document. The active WordCraft document remains process-session memory; a separate integrity-checked local cache retains only the current-HTML model and reopens it only when the Pages UUID, current HTML digest and normalized page-settings digest match. The cache is not canonical and cannot replace Pages' existing HTML or recovery data. This does not migrate the normal Pages editor to WordCraft or claim complete Word fidelity.


The adapter session is bounded to four open documents. Each document retains at most ten in-memory undo snapshots. A temporary renderer preview must call `document.close` when dismissed; close invalidates that session ID and releases the session slot. The opt-in process registers Brightdesk's bundled Archivo, Geist Mono, Roboto, Open Sans, IBM Plex Sans, Playfair Display and Carter One fonts from local build-time assets for consistent offline layout. These controls bound preview resources and are not a persistent document-storage model.


### Paragraph path and table-edit limits

`document.replaceText` accepts either the legacy `paragraphIndex` field for a top-level paragraph or `paragraphPath` for a paragraph in the document body. A path contains one block index followed by zero or more table triples: table block index, row index, cell index, then the nested block index. Paths must have length `1 + 3n`, contain bounded non-negative integers and stay within 18 nested table levels (maximum 55 indexes). The preview/editor scans at most 5,000 blocks and table cells and exposes at most 200 editable text runs. A replacement must match the exact expected text and remain within one existing formatted run; it cannot include inline objects or alter table geometry, row/cell structure, paragraph structure or formatting outside that run. Malformed or unsupported paths fail without changing the document.

### Local WordCraft model cache

The model cache is a separate local persistence layer and is not part of the Rust JSON-lines protocol. The renderer uses fixed preload methods to request a cache read or write; the Electron main process validates the main-frame sender, Pages product identity and ready opt-in sidecar before delegating to `PagesWordcraftModelStore`. The renderer supplies a stable local document UUID, current Pages HTML, normalized page settings and (for writes) the structured WordCraft model. The main-process store calculates the HTML, settings and model digests itself. A matching read returns the model; a source or page-settings mismatch returns a cache miss. Integrity or filesystem violations are rejected.

The cache resides in `pages-wordcraft-models` under Electron's local `userData` directory. Directory permissions are restricted to the current user; files are written with restrictive permissions through a temporary file and atomic rename, and reads refuse symlinks and verify file identity before and after opening. Each model file is limited to 32 MiB and aggregate cache usage to 500 MiB. Source HTML is limited to 700 KiB; model JSON is limited by a 64-level depth and 250,000-node bound, with a structured body block array required. Imported project documents receive a new local document UUID so a copied project cannot accidentally reuse another local document's cache. The cache is an optional, discardable companion only; Pages HTML and existing local recovery remain authoritative.

The Pages HTML preview includes an explicit **Forget saved WordCraft model** button for the current Pages document. After confirmation, a fixed preload bridge calls a main-frame-validated, Pages-only IPC handler. The handler accepts only a validated local Pages UUID and removes that document's cache file; it cannot delete the Pages document, recovery snapshots or retained DOCX package. The UI reports whether a cache record was removed or was already absent.


## Microsoft Word and WordCraft three-way handoff

Brightdesk Pages is the Brightdesk-owned home for the document. The three applications exchange editable documents through the open DOCX format rather than relying on cloud accounts or a remote synchronisation service:

- **Microsoft Word → Brightdesk Pages / WordCraft:** Pages retains and imports the original local DOCX package; the native WordCraft reader opens that package for the local preview/editor session.
- **Brightdesk Pages → WordCraft:** the current Pages HTML and page settings are imported into the structured WordCraft model for local editing and preview.
- **WordCraft → Brightdesk Pages:** supported edits can be applied back to Pages only after the existing document-version, sanitisation and DOM-preservation checks pass.
- **WordCraft → Microsoft Word:** the current WordCraft model can be exported as a DOCX and saved locally using the new **Export DOCX for Microsoft Word** action. Microsoft Word can open that file as a normal editable document.
- **Microsoft Word ↔ WordCraft:** the same DOCX interchange format provides a handoff in either direction; it is a file-based handoff, not a claim of simultaneous live editing.

The normal Pages **Export DOCX for Microsoft Word** action now uses a four-operation chunked transfer. `document.exportDocx.start` serializes the active structured model once, caps the DOCX package at 50 MiB, and returns its exact size, SHA-256 digest and chunk count. `document.exportDocx.chunk` returns one sequential chunk of at most 256 KiB; out-of-order requests are rejected. `document.exportDocx.finish` is accepted only after every chunk has been read and the supplied digest matches; `document.exportDocx.cancel` releases an abandoned transfer. The trusted Electron main process streams the chunks to a temporary local file, verifies byte count, ZIP signature and SHA-256, completes the engine transfer, and atomically moves the verified DOCX to the path selected in the save dialog. The renderer never receives the full DOCX package bytes and never supplies a filesystem path. Export failure removes the temporary file and cancels the transfer where possible. The legacy one-message `document.exportDocx` operation remains capped at 700 KiB; the Pages UI does not use that route. Pages' original retained DOCX package is not overwritten by this export.
