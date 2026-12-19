# Brightdesk Pages — Offline-First and Rust Implementation Status

**Repository:** Brightdesk-Pages  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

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