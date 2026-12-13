# Generic UI feature source reference

**Upstream:** `storytold/wordcraft`  
**Pinned source tree:** `286aa144262585486645b852ae64dd36ece6478b`  
**Original path:** `crates/ui-egui/`  
**Preserved files:** 564

This is an incomplete, source-only reference subset. It is not part of the Brightdesk Pages build, is not a drop-in Electron frontend, and is not connected to the Pages runtime.

## Included

- Generic document-command SVG icons (not product logos)
- Ribbon and feature-group presentation modules
- Backstage and document canvas modules
- Dialogs, panes, navigation and mini-toolbar modules
- Keyboard shortcuts, IME, selection, hit-testing and announcements
- Accessibility surfaces and print/preview-related UI
- Table, chart, shape, equation, reference and review interaction modules
- UI integration tests and harness code
- The upstream UI crate manifest for dependency/reference study

## Explicitly excluded identity and app-shell files

The following six paths are intentionally not copied:
- `src/app.rs` — upstream top-level application shell and product-specific window setup
- `src/credits.rs` — About/credits screen containing upstream product identity, links and team presentation
- `src/updates_ui.rs` — upstream branded self-updater/launcher UI
- `icons/launcher.svg` — launcher icon associated with the upstream update/launcher flow
- `icons/discord.svg` and `icons/discordPill.svg` — upstream social/community branding

No product wordmark, logo, app icon, screenshot, theme pack or installer artwork is included in this subset.

## Intended Brightdesk use

Treat the files as examples of feature interaction and behaviour only. Rebuild appropriate interactions using Brightdesk's own React/Electron components, design system, icons and accessibility patterns. Do not link the upstream egui crate into the Pages workspace. Do not adopt network-dependent or external-service flows without separate review. Preserve upstream source notices and the repository-level licence/attribution materials.

The folder is intentionally incomplete and must not be built or presented as a working standalone UI.
