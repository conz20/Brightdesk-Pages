# WordCraft dependency and source coverage

This is a curated, isolated source snapshot for Brightdesk Pages, not the entire WordCraft or Craft Apps product suite.

## WordCraft source

- Repository: https://github.com/storytold/wordcraft
- Exact upstream tree: `286aa144262585486645b852ae64dd36ece6478b`
- Version: `0.21.0`
- Imported Rust source and test files: **489 of 489** across `doc`, `geom`, `fonts`, `layout`, `docx`, `formats`, `render`, `docbin`, `control-key` and the isolated `engine` source.

## Pinned supporting code

The selected crates use supporting packages from **storytold/craft-libs**:

- Exact commit: `823197fcff9ec689f6e09abca9d6976f64f06f84`
- The curated `Cargo.toml` pins the Craft workspace dependencies to this commit. Cargo will retrieve those source packages from GitHub when building unless they are later vendored into this repository. This is a build-time source dependency, not a customer runtime service.
- `Cargo.lock` is the exact full upstream lockfile snapshot. It is retained as the initial dependency lock for the curated workspace; the GitHub-hosted Rust check uses `--locked` to verify that the selected workspace can use it without changing dependency resolution.
- `crates/engine` is kept as source but is not a workspace member yet: it depends on the upstream PDF crate. Brightdesk's no-PDF-conversion product requirement must be preserved when the engine is adapted.

## Offline English proofing data

The relevant English Language data has been copied into `craft-i18n/language-data/` from:

- Repository: https://github.com/storytold/craft-i18n
- Exact revision: `02f5956811881daad9ea25c87501671b1e140a97`
- English locales included: Australian (`en-au`), Canadian (`en-ca`), British (`en-gb`) and US (`en-us`).
- Includes the spelling dictionaries, affix files, US hyphenation patterns, English supplemental words, variant list and applicable SCOWL licence texts.
- The language-data `ATTRIBUTION.md`, `LICENSE-MIT` and `language-data/README.md` are preserved alongside the data.

For a build of this curated workspace, set `CRAFT_I18N_DIR` to the absolute path of this `craft-i18n` folder, set `CRAFT_PROOF_EMBED=en`, and set `CRAFT_I18N_REQUIRED=1`. This requests English-only embedding and makes missing English data a build error. Other languages from craft-i18n have not been bundled; do not claim multilingual proofing until additional language packs and their licences are reviewed and imported.

## Font assets

The upstream font engine's 16 bundled OFL font binaries and four OFL licence texts are preserved under `assets/fonts/` solely as vendor source/test resources. They are not Brightdesk brand fonts. Brightdesk's final product font selection remains separate. The optional CJK font data from the separate craft-fonts repository is not included.

## Product and integration boundaries

The selected workspace includes `control-key`, `doc`, `docbin`, `docx`, `fonts`, `formats`, `geom`, `layout` and `render`. The UI-egui crate, WordCraft desktop app, MCP bridge, Zotero connector, PDF crate, validation harness, ArtCraft branding, product icons, screenshots, installer resources and upstream release workflows were not imported.

The existing Brightdesk Pages Electron/Node application has not been replaced or connected to this source snapshot. Ordinary customer document editing must remain local/offline; these pinned GitHub dependencies are for source builds only.

## Validation status

The upstream Git tree comparison confirms complete file coverage for the ten selected WordCraft crates. The English dictionary files and OFL font assets have also been copied with their notices. This is a source and dependency handover, not a completed build: the curated Cargo workspace has not yet passed the new GitHub-hosted Rust validation, and no integration, functional test, security review or full third-party distribution licence review has been completed.
