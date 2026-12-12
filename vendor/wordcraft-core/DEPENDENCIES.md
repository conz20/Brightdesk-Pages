# WordCraft dependency and source coverage

This is a curated vendor snapshot, not the entire WordCraft or Craft Apps product suite.

## Pinned source dependencies

The imported Rust crates use supporting packages from **storytold/craft-libs** at commit:

- Repository: https://github.com/storytold/craft-libs
- Exact commit: `823197fcff9ec689f6e09abca9d6976f64f06f84`
- The vendored workspace manifest pins its Craft library dependencies to this commit. Cargo may retrieve these source packages from GitHub at build time; no customer runtime connection is added by this source snapshot.
- `UPSTREAM-Cargo.lock` is the matching full upstream lockfile for reference. A tailored lockfile must be generated and validated when the selected workspace is first built.

## Language and font data

- `craft-i18n.rev` records upstream language-data revision `02f5956811881daad9ea25c87501671b1e140a97`. The data checkout itself is not included. WordCraft's proofing crate can build without it, but language coverage must be selected and tested before Brightdesk enables spelling, grammar or hyphenation.
- The font engine's bundled upstream OFL font files and their four OFL licence texts are preserved under `assets/fonts/` solely as vendor source/test resources. They are not Brightdesk brand fonts. Brightdesk's final font selection remains a separate product decision.
- WordCraft's optional `CRAFT_FONTS_DIR` input from the separate craft-fonts repository is not included.

## Workspace scope

The standalone vendor workspace includes: control-key, doc, docbin, docx, fonts, formats, geom, layout and render. Source for `crates/engine` is also preserved, but it is intentionally not a workspace member yet because the upstream engine imports the separate PDF crate. Brightdesk's no-PDF-conversion requirement must be preserved when adapting engine commands.

The egui UI, WordCraft desktop app, MCP bridge, Zotero connector, PDF crate, validation harness, ArtCraft branding, product icons, screenshots, installer resources and release workflows were not imported. Brightdesk Pages keeps its existing Electron/Node application and will use its own interface, branding and product assets.

## Validation status

The source-file inventory was compared with the upstream Git tree for the selected crates. This establishes file coverage only. It does not establish that the curated workspace compiles, that third-party dependency licences have been approved for Brightdesk distribution, or that any source has been integrated into the Pages application. Those checks remain mandatory before production use.
