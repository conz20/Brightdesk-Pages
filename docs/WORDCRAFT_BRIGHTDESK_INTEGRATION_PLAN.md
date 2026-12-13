[object Object]
## 16. Brightdesk document-engine protocol v1 — implementation started

The first implementation slice is tracked in [PR #302](https://github.com/conz20/Brightdesk-Pages/pull/302). It adds `src/document-engine-contract.js` and focused Node tests for a Brightdesk-owned JSON envelope. Protocol v1 has a fixed version, correlated request IDs, an allow-list of initial operation names, plain-JSON object payloads, a 1 MiB request/response budget, bounded nesting, and deterministic typed validation failures. The trusted Electron main process also exposes a sender-validated, main-frame-only capability handshake through a single context-isolated preload method; it currently reports the engine as disabled because the native adapter is not connected. This contract is intentionally independent of upstream Rust types.

**Not yet connected:** the Rust adapter crate/process, native binary packaging, document-model operations, font/layout/render calls and UI feature gates remain subsequent slices. The protocol implementation does not activate WordCraft code in the Pages runtime. Existing Electron/DOM editing, local persistence, recovery and DOCX package retention remain the fallback and source of truth. The native engine must remain disabled until exact-head tests and per-platform native validation pass.

See [`DOCUMENT_ENGINE_PROTOCOL.md`](DOCUMENT_ENGINE_PROTOCOL.md) for the envelope, limits and operation catalogue.

## 17. Native document adapter — implementation slice

The Brightdesk-owned Rust adapter now lives at \`vendor/wordcraft-core/adapters/brightdesk-document-engine/\` and is a member of the curated Cargo workspace. It exposes a bounded JSON-lines process protocol with six operations: capabilities, document create, document open, structured snapshot, layout and page rendering. Documents are held in process memory only in this first slice; no customer file paths or network interfaces are accepted.

The adapter uses the curated \`wordcraft-doc\`, \`wordcraft-fonts\`, \`wordcraft-layout\` and \`wordcraft-render\` crates behind the Brightdesk-owned boundary. Layout and rendering use local bundled/system fonts, and page preview output is bounded by input, pixel and response budgets. Unit/integration tests cover model round-trip, page layout, PNG rendering, invalid requests, unsupported operations and oversized messages.

**Still not integrated into the installed product:** Electron does not yet launch or supervise the native binary, the executable is not yet included in Windows/macOS/Linux installer resources, and there is no renderer-to-sidecar document workflow. The Electron capability handshake remains deliberately disabled with \`NATIVE_ADAPTER_NOT_CONNECTED\`. Existing Pages editing, local persistence, recovery and retained-DOCX package preservation remain the only active product path.

The Rust workspace validation workflow now runs when adapter sources change and tests the adapter with the exact committed lockfile. Cross-platform native builds and installer packaging are a separate next slice; a Linux Rust test pass alone is not native acceptance for Windows or macOS.
