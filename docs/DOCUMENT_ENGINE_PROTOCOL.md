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

The Rust adapter implements the document operations in a separate, session-local process binary. `document.layout` uses the pinned local font database and pagination engine; `document.render` returns a bounded PNG page preview. `document.replaceText` requires exact expected source text and a UTF-8 byte offset, and restricts the first edit slice to one existing formatted run with no inline objects; it preserves that run's character formatting and uses UTF-8 byte offsets (matching WordCraft's serialized run lengths), including for multi-byte characters. Undo and redo retain bounded in-memory document snapshots. Retained DOCX import uses a four-step start/chunk/finish/cancel transfer. Pages reads the original package by its validated SHA-256 identifier in the trusted main process, then sends ordered chunks of at most 256 KiB; the Rust adapter caps packages at 50 MiB, verifies the complete package hash and parses it with the pinned local wordcraft-docx reader before creating a temporary document. The renderer receives no file path or package bytes. The `document.importHtml` operation converts the current Pages editor HTML through the curated `wordcraft-formats::html` importer into a structured WordCraft document, preserving supported headings, paragraphs, formatted runs, lists and tables. The `document.exportHtml` operation serializes the active structured WordCraft model back through the curated `wordcraft-formats::html` exporter; it returns only bounded `text/html` (700 KiB maximum), never a file path or direct filesystem write. The Pages preview now exposes a first-pass editor for individual top-level paragraph text runs, capped at 200 editable controls per preview so larger documents do not create an unbounded editor panel. It uses the byte lengths in the WordCraft model, preserves each run's formatting, refreshes local pagination after a change, and includes visible Undo and Redo controls that follow the adapter's bounded temporary-session history state. Only the current HTML preview offers this editor; retained-DOCX source preview remains read-only. After an edit, Pages can apply the native model's exported HTML only when the output passes the existing Pages sanitizer without any markup or attribute being removed, and only if the Pages document has not changed since the preview opened. Before apply, Pages also compares counts for paragraphs, headings, lists, tables, inline formatting, page breaks, tables of contents, links, inline styles, retained-DOCX source markers and images; any structural mismatch blocks the apply action. Applying uses Pages' normal local persistence and recovery path; the retained original DOCX package is not modified. When the active document still has a retained DOCX source, its original source fingerprints remain intact as the source baseline. The changed HTML content no longer matches the original document fingerprint; Pages' existing DOCX export path must independently validate its retained-source projection and layout before it can use the narrow copy-on-write operation. This is a controlled initial editing bridge, not full editor migration, and unsupported HTML is refused rather than silently stripped. HTML is capped at 700 KiB per import/export; embedded PNG, JPEG, GIF and WebP data URIs are accepted through a local-only loader; remote URLs and local file paths are not fetched. Other advanced Pages/Word objects are not yet all bridged. These operations are exposed only through fixed Electron preload methods when the explicit development sidecar gate is enabled; they are not enabled in normal product use.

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

The trusted Electron main process exposes `document-engine:capabilities`, `document-engine:request` and the fixed `document-engine:import-docx` handler only to the Pages main frame. The DOCX import handler accepts only a retained SHA-256 source identifier and title, reads the hash-checked package from `DocxPackageStore`, and sends bounded ordered chunks to the sidecar. HTML import and export are available only through named preload methods and the same sender-validated, Pages-only `document-engine:request` handler. The context-isolated preload exposes fixed named document methods; it does not expose arbitrary IPC, filesystem paths or a general process interface. By default, capability discovery returns `state: disabled`, `enabled: false`, no active operations, and reason `NATIVE_ADAPTER_NOT_CONNECTED`. An explicit development opt-in (`BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1`) lets the main process start the fixed sidecar binary, negotiate its capabilities, enforce bounded JSON-lines messages and close the process on quit or protocol failure. The application and installer do not set this opt-in.

## Implementation status

PR #302 includes a separate Rust adapter crate implementing create/open/snapshot, guarded one-run text replacement with undo/redo, font-backed layout, bounded page PNG rendering, read-only retained DOCX import, structured import of current Pages HTML and bounded HTML export from the native model. The import path verifies the original package SHA-256, uses bounded ordered chunks, and invokes the pinned local DOCX reader. Pages exposes it as a temporary WordCraft session with a limited top-level text-run editor and an explicit, sanitizer-checked apply action back into the existing Pages HTML editor. WordCraft's document remains session-memory only; this does not migrate the normal editor to WordCraft, persist a WordCraft model, write back to DOCX, or claim complete Word fidelity. Rust and JavaScript acceptance tests cover the adapter and secure bridge. The Node main-process sidecar supervisor, fixed sender-validated preload methods and Pages-only native build/package scripts are included. The sidecar remains disabled by default. Native Windows/macOS/Linux sidecar builds run in the exact-head CI matrix; installed-app launch acceptance, persistent editor/save/reopen integration and full end-to-end editing remain separate gates. Feature flags must remain off until each slice has exact-head automated and Windows/macOS/Linux acceptance evidence.


The adapter session is bounded to four open documents. Each document retains at most ten in-memory undo snapshots. A temporary renderer preview must call `document.close` when dismissed; close invalidates that session ID and releases the session slot. The opt-in process registers Brightdesk's bundled Archivo, Geist Mono, Roboto, Open Sans, IBM Plex Sans, Playfair Display and Carter One fonts from local build-time assets for consistent offline layout. These controls bound preview resources and are not a persistent document-storage model.
