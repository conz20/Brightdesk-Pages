[object Object]
## 16. Brightdesk document-engine protocol v1 — implementation started

The first implementation slice is tracked in [PR #302](https://github.com/conz20/Brightdesk-Pages/pull/302). It adds `src/document-engine-contract.js` and focused Node tests for a Brightdesk-owned JSON envelope. Protocol v1 has a fixed version, correlated request IDs, an allow-list of initial operation names, plain-JSON object payloads, a 1 MiB request/response budget, bounded nesting, and deterministic typed validation failures. This contract is intentionally independent of upstream Rust types.

**Not yet connected:** Electron IPC capability negotiation, the Rust adapter crate/process, native binary packaging, document-model operations, font/layout/render calls and UI feature gates remain subsequent slices. The protocol implementation does not activate WordCraft code in the Pages runtime. Existing Electron/DOM editing, local persistence, recovery and DOCX package retention remain the fallback and source of truth. The native engine must remain disabled until exact-head tests and per-platform native validation pass.

See [`DOCUMENT_ENGINE_PROTOCOL.md`](DOCUMENT_ENGINE_PROTOCOL.md) for the envelope, limits and operation catalogue.