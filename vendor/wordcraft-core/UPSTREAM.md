# WordCraft source snapshot for Brightdesk Pages

This directory contains a curated, isolated source snapshot from WordCraft for later Brightdesk Pages evaluation and integration.

- Upstream repository: https://github.com/storytold/wordcraft
- Upstream branch: `main`
- Upstream tree: `286aa144262585486645b852ae64dd36ece6478b`
- Upstream version: `0.21.0`
- Snapshot date: 2026-12-12
- Selected Rust source/test files: **489 of 489** across `doc`, `geom`, `fonts`, `layout`, `docx`, `formats`, `render`, `docbin`, `control-key` and isolated `engine`.

The selected WordCraft project is dual-licensed under MIT or Apache-2.0, at the recipient's option. The upstream MIT and Apache licence texts, NOTICE and ATTRIBUTION inventory are retained here.

The supporting Craft library dependencies are pinned to `storytold/craft-libs` commit `823197fcff9ec689f6e09abca9d6976f64f06f84`. The English proofing data (Australian, Canadian, British and US English) and German, Polish, Portuguese and Italian hyphenation patterns are copied from `storytold/craft-i18n` revision `02f5956811881daad9ea25c87501671b1e140a97`, with language attribution/licence materials. The patterns are unmodified hyph-utf8 data; their original MIT or BSD licence terms and copyright metadata are in each pattern file and `craft-i18n/ATTRIBUTION.md`. The font engine's 16 bundled OFL reference fonts and four licence texts are also preserved.

No ArtCraft brand assets, WordCraft application icons, screenshots, UI themes or product identity have been adopted as Brightdesk branding. The vendored fonts are reference/source assets only; Brightdesk's product fonts and visual identity remain separate.

The curated Cargo workspace includes `control-key`, `doc`, `docbin`, `docx`, `fonts`, `formats`, `geom`, `layout` and `render`. The `engine` source is preserved for later work but not activated as a workspace member because it imports the upstream PDF crate. Brightdesk's no-PDF-conversion requirement must remain in force.

The MCP and Zotero source crates are preserved as isolated, source-only references under `crates/mcp/` and `crates/zotero/`; they are not enabled in the curated Cargo workspace or connected to Pages. The WordCraft egui UI, desktop app, PDF crate, validation harness, ArtCraft branding, screenshots, icons, installer resources and release workflows were not imported. Brightdesk Pages keeps its own Electron/Node application, UI and brand.

The source has not been connected to the Pages application. See [the Brightdesk integration plan](../../docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md) and [DEPENDENCIES.md](DEPENDENCIES.md) for the pinned dependencies, offline proofing data setup and remaining validation work.
