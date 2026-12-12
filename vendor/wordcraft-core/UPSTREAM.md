# WordCraft source snapshot for Brightdesk Pages

This directory contains a curated, isolated source snapshot from WordCraft for later Brightdesk Pages evaluation and integration. The source is copied without rewriting the imported Rust modules; the workspace manifest is adapted only to describe the selected crates and pinned source dependencies.

- Upstream repository: https://github.com/storytold/wordcraft
- Upstream branch: main
- Upstream tree: `286aa144262585486645b852ae64dd36ece6478b`
- Upstream version: `0.21.0`
- Snapshot date: 2026-12-12
- Selected crates: `doc`, `geom`, `fonts`, `layout`, `docx`, `formats`, `render`, `docbin`, `control-key`, plus `engine` source retained outside the build workspace.
- The selected source crates were checked against the upstream tree: 489 of 489 files are present.

The upstream project is dual-licensed under MIT or Apache-2.0, at the recipient's option. The upstream MIT and Apache licence texts, NOTICE and ATTRIBUTION inventory are retained here. The bundled font files are accompanied by their applicable SIL Open Font License texts.

No ArtCraft brand assets, logos, WordCraft application icons, screenshots, UI themes or product identity have been adopted as Brightdesk branding. The vendored fonts are isolated reference/test resources only; Brightdesk's product fonts and visual identity remain separate.

The source remains isolated under `vendor/wordcraft-core/`. It has not been connected to the existing Electron/Node Pages application, and it has not been compiled or tested in Brightdesk Pages. The engine crate is not part of the curated Cargo workspace because it imports the upstream PDF crate, which conflicts with Brightdesk's no-PDF-conversion product requirement until adapted.

See [DEPENDENCIES.md](DEPENDENCIES.md) for the exact supporting source revision, language/font data boundaries and validation status.
