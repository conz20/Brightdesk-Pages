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
- The curated `Cargo.toml` pins the Craft workspace dependencies to this commit. Cargo retrieves these source packages from GitHub when building unless they are later vendored into this repository. This is a build-time source dependency, not a customer runtime service.
- `UPSTREAM-Cargo.lock` is preserved as the original full-workspace lockfile for reference. The curated workspace has its own committed `Cargo.lock`; CI uses `--locked` and does not push generated lockfile changes to the branch.
- `crates/engine` is kept as source but is not a workspace member yet: it depends on the upstream PDF crate. Brightdesk's no-PDF-conversion product requirement must be preserved when the engine is adapted.

## Offline English proofing and four non-English hyphenation pattern sets

The relevant English language data and German, Polish, Portuguese and Italian TeX hyphenation patterns have been copied into `craft-i18n/language-data/` from:

- Repository: https://github.com/storytold/craft-i18n
- Exact revision: `02f5956811881daad9ea25c87501671b1e140a97`
- English locales included: Australian (`en-au`), Canadian (`en-ca`), British (`en-gb`) and US (`en-us`). German (`de`), Polish (`pl`), Portuguese (`pt`) and Italian (`it`) hyphenation patterns are included for language-aware layout and regression tests. The Polish test installs a small synthetic Polish spelling dictionary rather than bundling a full Polish spelling dictionary; no full non-English spelling dictionaries are bundled.
- Includes spelling dictionaries, affix files, US hyphenation patterns, English supplemental words, variant list, German, Polish, Portuguese and Italian hyphenation patterns and applicable SCOWL/licence attribution texts. The four pattern files are unmodified and retain their original MIT/BSD licence and copyright headers; their complete attribution records are preserved in `craft-i18n/ATTRIBUTION.md`.
- The language-data `ATTRIBUTION.md`, `LICENSE-MIT` and `language-data/README.md` are preserved alongside the data.

The curated Rust check sets `CRAFT_I18N_DIR` to this `craft-i18n` folder, `CRAFT_PROOF_EMBED=all` and `CRAFT_I18N_REQUIRED=1`. English data is always embedded by `craft-proof`; `all` opts in every non-English pattern set compiled into this version of `craft-proof` (German, Polish, Portuguese and Italian), while English data is always embedded. Missing any required embedded resource is a build error. Other languages from craft-i18n have not been bundled; do not claim multilingual proofing until additional language packs and their licences are reviewed and imported.

## Font assets

The upstream font engine's 16 bundled OFL font binaries and four OFL licence texts are preserved under `assets/fonts/` solely as vendor source/test resources. They are not Brightdesk brand fonts. Brightdesk's final product font selection remains separate. The optional CJK font data from the separate craft-fonts repository is not included.

## Product and integration boundaries

The selected workspace includes `control-key`, `doc`, `docbin`, `docx`, `fonts`, `formats`, `geom`, `layout` and `render`. The MCP and Zotero crates are now preserved as source-only references outside the workspace; they are not built, enabled or connected to Pages. The UI-egui crate, WordCraft desktop app, PDF crate, validation harness, ArtCraft branding, product icons, screenshots, installer resources and upstream release workflows were not imported.

The existing Brightdesk Pages Electron/Node application has not been replaced or connected to this source snapshot. Ordinary customer document editing must remain local/offline; these pinned GitHub dependencies are for source builds only.

## Brightdesk integration plan

See [WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md](../../docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md) for the selected crate scope, shared-engine architecture, dependency boundaries, PDF exclusion and verification gates.

## Validation status

The upstream Git tree comparison confirms complete file coverage for the ten selected WordCraft crates. The English dictionaries, German/Polish/Portuguese/Italian hyphenation patterns and OFL font assets have also been copied with their notices. The GitHub-hosted workflow uses the committed workspace `Cargo.lock`, Rust 1.100.1 and the pinned language data to run the selected Rust workspace tests with `--locked`. The committed lockfile is the fixed build input; the exact-head test log is the evidence for the run. Any lockfile regeneration or change must be reviewed and committed separately.

No Pages application integration, security review or full third-party distribution licence review has been completed.
