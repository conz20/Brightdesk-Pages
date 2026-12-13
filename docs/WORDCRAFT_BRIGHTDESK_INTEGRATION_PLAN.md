# WordCraft source reuse and Brightdesk Pages integration plan

## Purpose

Preserve the curated WordCraft source snapshot for later Pages integration, while retaining Brightdesk's existing Electron editor, document state, local file handling, DOCX package store, recovery system and customer-facing design.

This is a staged integration plan. The copied Rust crates are not yet loaded by Brightdesk Pages and do not make the product WordCraft-compatible or fully Microsoft Word-compatible.

## Pinned upstream source and licence

- Upstream repository: https://github.com/storytold/wordcraft
- Exact upstream tree: `286aa144262585486645b852ae64dd36ece6478b`
- Version: `0.21.0`
- Workspace edition: Rust 2024
- Workspace Rust requirement: `1.100.1`
- Source licence: `MIT OR Apache-2.0`, at the recipient's option
- Selected source/test inventory: **489 of 489 files** across the curated crates and retained engine source.
- The source snapshot preserves both licence texts, NOTICE and ATTRIBUTION inventory.

The supporting Craft libraries are pinned to `storytold/craft-libs` commit `823197fcff9ec689f6e09abca9d6976f64f06f84`. Cargo retrieves these sources during build unless they are subsequently vendored and independently recorded. This is a build-time source dependency, not a customer runtime service.

## Existing Brightdesk Pages boundary

Pages is an Electron/Node desktop application. It already has:
- a Brightdesk-owned document representation and editor UI;
- local open/save and project persistence;
- a DOCX package store and source-paragraph edit mapping;
- recovery and import-warning logic;
- JavaScript document packages declared by the Pages package manifest.

The first integration must not replace those systems wholesale. WordCraft should initially be evaluated as a native document/layout engine behind a separate shared Brightdesk Engine adapter. Brightdesk remains responsible for document storage, customer files, UI interactions, local state and release packaging.

## Selected WordCraft capabilities

The curated source contains these capabilities:
- `wordcraft-doc`: document model and edit primitives;
- `wordcraft-geom`: text/document geometry and measurement units;
- `wordcraft-fonts`: font metrics, glyph outlines and shaping;
- `wordcraft-layout`: line breaking, tables, headers/footers and pagination;
- `wordcraft-docx`: DOCX / WordprocessingML reader and writer;
- `wordcraft-docbin`: legacy Word binary-format reader;
- `wordcraft-formats`: text, Markdown, HTML, RTF, ODT, LaTeX and spreadsheet format conversion;
- `wordcraft-render`: page/thumbnail raster output (PNG/JPEG);
- `wordcraft-control-key`: keyboard command mapping.

These are source candidates, not an approved feature checklist. Every format and command still needs a Brightdesk support decision and round-trip tests.

## Dependency and integration risks

The selected workspace depends on multiple exact `craft-libs` packages from commit `823197fcff9ec689f6e09abca9d6976f64f06f84`, including:
- `craft-codepage` and `craft-zip` used by document parsing/storage;
- `craft-wordmodel`, `craft-docx` and `craft-xml` used by DOCX import/export;
- `craft-font-store`, `craft-font-catalog` and proofing packages used by fonts/layout;
- `craft-metafile` and image codec packages used by rendering/layout;
- additional import/export dependencies used by `wordcraft-formats`.

The `wordcraft-layout` crate opts into image support through `wordcraft-geom`, which brings image-codec dependencies. The DOCX, legacy DOC and format-conversion crates have different dependency closures; do not treat the entire workspace as a single small runtime library.

The source snapshot also contains 16 bundled reference font binaries with four SIL Open Font Licence texts, plus English proofing data from `craft-i18n` revision `02f5956811881daad9ea25c87501671b1e140a97`. Those resources are not automatically approved Brightdesk brand fonts or customer-distributable dictionaries. Keep them isolated until file-specific licensing and product-font/proofing decisions are complete.

## Explicit PDF boundary

The upstream `crates/engine` source is retained but deliberately excluded from the curated Cargo workspace because it imports the upstream PDF crate. Brightdesk's no-PDF-conversion requirement remains absolute.

Do not add the upstream PDF crate, PDF conversion features or the upstream engine workspace member to Brightdesk. The `wordcraft-render` crate's PNG/JPEG raster output is a separate capability; it must not be described or repurposed as PDF conversion.

## Intended Brightdesk architecture

1. Keep Pages' current Electron/Node editor, local document schema, file service, DOCX package store and recovery behaviour.
2. Create a distinct document-engine crate and Node-API interface in the shared Brightdesk Engine repository. Keep it separate from spelling/language APIs.
3. Start with document model, geometry and layout only. Do not enable all format converters in one bulk change.
4. Add DOCX import/export through a Brightdesk-owned mapping layer only after paragraph, run, table, style, image and relationship fidelity tests pass.
5. Consider page rendering as a separate, opt-in capability. It must not add PDF conversion.
6. Treat legacy binary DOC import, RTF/ODT/HTML/Markdown and other formats as individually gated adapters.
7. Use a versioned serialisable interface with bounded input sizes and explicit errors. Customer document text and bytes remain local.
8. Keep the current Pages path available until parity and backward-compatibility tests pass. Do not migrate or rewrite saved Brightdesk projects silently.

## Verification gates

### Gate 1 — dependency and licensing
- Resolve the exact dependency graph from the pinned Cargo.lock.
- Record every Git source revision, crate version, feature and licence.
- Review the craft-libs source and notices for each used package.
- Confirm OFL font files and SCOWL dictionary data terms separately.
- Ensure PDF code is absent from the enabled dependency graph.

### Gate 2 — isolated native build
- Build only the selected crates in a Brightdesk-owned shared-engine workspace.
- Use Rust 1.100.1 and the committed lockfile with `--locked`.
- Run upstream crate tests and Brightdesk-specific tests on GitHub-hosted Windows, macOS and Linux.
- Keep the original Pages product runtime independent while this proof runs.

### Gate 3 — document fidelity
- Compare document model mappings for paragraphs, runs, styles, sections, tables, lists, fields, comments and revisions.
- Test DOCX open/save round trips against real and adversarial OOXML fixtures.
- Verify unchanged content is preserved when only a selected paragraph or run is edited.
- Check page layout, font fallback, Unicode/bidi/CJK behaviour and resource limits.
- Keep Brightdesk's current import-warning and recovery behaviour.

### Gate 4 — offline Electron integration
- Add a separate native adapter and package it locally for each OS/architecture.
- Verify the packaged app opens documents and edits with the network disabled.
- Confirm no cloud service, remote API, Microsoft account, telemetry or document upload is added.
- Run native install, launch, upgrade and uninstall tests on each OS.

### Gate 5 — controlled rollout
- Enable only features that have passed parity tests.
- Update the Pages README and support scope only after the packaged feature is verified.
- Keep the integration in a draft PR until owners approve merge/release.

## Current status

**Curated source snapshot complete; runtime integration not started.** The 489 selected WordCraft source/test files, dual licence texts, NOTICE, attribution, pinned Craft dependency revision, four English proofing packs and 16 OFL reference fonts are preserved in the existing import PR. The upstream PDF crate and PDF-dependent engine are not enabled. The next safe step is an isolated shared-engine dependency/licence review and compile-only proof; no Pages application feature is claimed complete.


## Additional upstream source preserved without product branding

The pinned WordCraft 0.21.0 revision also contains two useful source modules outside the initial compiled workspace. Their source and tests are now preserved under the vendor tree:

- `crates/zotero/`: Zotero word-processor wire protocol, peer/client handling, field mapping, rich-text conversion and bounded protocol tests. This is source-only reference material; it is not enabled in the Pages runtime or exposed to the network. A later Brightdesk implementation may use a local, explicitly user-enabled Zotero connection after protocol, privacy and security review.
- `crates/mcp/`: command/tool bridge, headless server and live/remote control backends, with automation-root tests. This is source-only reference material; it is not enabled, started, or connected to a hosted AI service. Any future Brightdesk adaptation must be local-only, opt-in, bounded to approved local folders and compatible with the no-remote-AI/no-document-upload boundary. The upstream remote bridge is not approved for automatic adoption.

These additions preserve non-branding technical functionality for review without importing the upstream product interface, icons, screenshots, identity or release assets. They are intentionally outside the selected Cargo workspace and are not claimed to compile or function in Brightdesk yet.
