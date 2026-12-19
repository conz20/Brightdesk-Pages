# Brightdesk Pages — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Pages`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**. This file is a live work record, not a completion claim.

## Rust native support inventory

No Rust Cargo workspace or `src/rust-engine.js` wrapper is currently present on main. Rust is not yet integrated into this app's shipped runtime.

**Candidate workload to profile:** Profile large local DOCX/OOXML package inspection, paragraph/text model processing, local document indexing and other document-heavy operations. Select one real workload only after measuring the current JavaScript implementation.

Required outcome:
- Add a small Rust N-API component only after a reproducible benchmark shows a meaningful benefit for a real Pages operation.
- Keep Electron/JavaScript as the app lifecycle and UI layer.
- Keep an equivalent JavaScript fallback so the app remains usable if the native module cannot load; packaged builds should include the native module and verify it actually loads.
- Rust processing must be local, deterministic, bounded, input-validated and network-free.
- Record baseline/after throughput and memory/latency figures with identical local fixtures. Do not claim a speedup without results.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen local work | Not yet evidenced | Outstanding |
| Product-specific local workflow: DOCX/OOXML import, editing, save/reopen, document recovery and installed proofing resources | Not yet evidenced | Outstanding |
| Local search, import/export and processing | Not yet evidenced | Outstanding |
| Interrupted-save and recovery behaviour | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No customer content, filenames, paths or usage data leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Local data migration and existing-data preservation while offline | Not yet evidenced | Outstanding |
| Rust native operation, JavaScript parity/fallback and actual app call site | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/N-API integration tests | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

For every test, record the exact repository, full commit SHA, product version, OS/version/architecture, network isolation method, test command or repeatable manual procedure, pass/fail result, benchmark inputs/results where applicable, and link to the CI run or report. Redact customer data, tokens and local private paths.

A product cannot be marked verified based on documentation, compilation, a generic CI job, or a development-only test. Keep every untested platform and acceptance item outstanding.
