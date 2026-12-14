# WordCraft source, dependency and resource coverage

This file describes what is preserved in `vendor/wordcraft-core/`, what is active in its curated workspace, and what remains source-only. Nothing in this vendor directory is automatically a Brightdesk runtime feature.

## Pinned source

- Repository: https://github.com/storytold/wordcraft
- Exact Git tree: `286aa144262585486645b852ae64dd36ece6478b`
- Version: `0.21.0`
- Snapshot date: 2026-12-12
- Selected Rust source/test files: **489 of 489** across the document, geometry, fonts, layout, DOCX, format, rendering, binary-document, control-key and isolated engine groups.

The upstream source is dual-licensed under MIT or Apache-2.0 where applicable. The top-level MIT/Apache licence texts, NOTICE and ATTRIBUTION inventory are preserved. Third-party assets/data retain their own notices and licence terms.

## Curated Rust workspace

The active vendor Cargo workspace includes:

- `control-key`
- `doc`
- `docbin`
- `docx`
- `fonts`
- `formats`
- `geom`
- `layout`
- `render`

The `engine` source is also preserved under `crates/engine/`, but is not an active workspace member because it depends on the upstream PDF crate. The no-PDF-conversion requirement must remain in force when evaluating or adapting engine commands.

The MCP and Zotero source crates are preserved but are not workspace members. They are not built, enabled, launched or connected to Pages.

## Pinned supporting libraries

The selected crates use supporting packages from `storytold/craft-libs`:

- Exact commit: `823197fcff9ec689f6e09abca9d6976f64f06f84`
- The curated Cargo manifest pins this source revision.
- Cargo may retrieve these Git source dependencies during a development build unless they are later vendored or replaced with reviewed local paths.
- This is a build-time dependency, not a customer runtime service or hosted document-processing service.
- `UPSTREAM-Cargo.lock` is kept as the original full-workspace lockfile reference; the curated workspace has its own committed `Cargo.lock`.
- The curated validation workflow uses the committed lockfile and `--locked`; generated lockfile changes must be reviewed and committed separately.

A fully offline developer build would additionally require all registry/Git dependency sources to be present in a local cache or vendored. Do not describe Cargo builds as network-independent unless that has been tested with network access disabled.

## Offline proofing and language resources

The included data comes from `storytold/craft-i18n` revision `02f5956811881daad9ea25c87501671b1e140a97`.

- English spelling/proofing locales: Australian (`en-au`), Canadian (`en-ca`), British (`en-gb`) and US (`en-us`).
- Hyphenation patterns: German (`de`), Polish (`pl`), Portuguese (`pt`) and Italian (`it`).
- The Polish regression test uses a small synthetic Polish spelling dictionary; no complete non-English spelling dictionaries are bundled.
- Included resources include spelling dictionaries/affix files, US hyphenation, English supplemental/variant lists and the four named non-English hyphenation sets.
- SCOWL, proofing-data, language-data and hyphenation attribution/licence documents are retained beside the resources. The pattern files remain unmodified with original MIT/BSD copyright/licence headers.
- `CRAFT_I18N_DIR`, `CRAFT_PROOF_EMBED=all` and `CRAFT_I18N_REQUIRED=1` are set by the curated validation workflow. English is embedded by the selected proofing crate; `all` opts in the non-English pattern sets compiled in this revision.
- Do not claim proofing for languages whose spelling dictionaries and required language resources have not been imported and tested.

## Font source resources

The font engine's **16 OFL font binaries** and their accompanying OFL licence texts are preserved under `assets/fonts/` solely as source/test references. They are not Brightdesk product font choices, and no WordCraft font presentation or brand identity is adopted. Brightdesk's chosen fonts and typography remain governed by the Brightdesk design system and their own licence review. The optional CJK font data from the separate craft-fonts repository is not included.

## Additional reference archive

The `reference/` directory contains selected source and docs that are deliberately outside the curated Cargo workspace and Pages runtime:

- CLI automation and its tests.
- Selected desktop preference/profile/native-menu/platform modules and tests.
- Selected web-host API/preferences/font-store modules, not a web app shell.
- `xtask` maintenance/parity/layering/asset-check references.
- Architecture, feature, format/layout, recovery, spelling/proofing, testing, localization, MCP/Zotero and release documentation.
- Selected CI/platform/printing/packaging examples stored outside active `.github/workflows/`.
- Selected Rust/project configuration and DOCX corpus guidance.
- A 564-file generic egui UI feature subset plus its local README. This contains generic interaction/feature source, tests and generic command icons, but excludes branded app shell, credits/about, updater and launcher/social icons. It is not a buildable or integrated UI.

See [REFERENCE_INDEX.md](reference/REFERENCE_INDEX.md) for exact categories and exclusions. Generic UI icons are reference-only examples and must not become Brightdesk brand assets.

## Explicit non-imports and exclusions

- No WordCraft/ArtCraft/Craft product branding, logos, wordmarks, product/application/launcher icons, screenshots, themes, promotional artwork or installer artwork.
- No branded upstream app shell, credits/About module, updater/launcher UI, web UI shell or social-community icons.
- No upstream PDF crate or PDF conversion implementation.
- No signing keys, credentials, secrets, branded release manifests or executable upstream release workflows.
- No upstream UI crate is built or linked into the Pages Electron application.
- No upstream app, web or CLI binary is shipped as a Brightdesk customer application.

Selected inert workflow/packaging examples in `reference/` are source material only, not active automation. The Pages repository keeps its own CI, build, install, upgrade and uninstall workflows.

## Validation status and interpretation

The Git tree comparison for the pinned upstream revision verified complete coverage for the **489 selected Rust source/test files** in the ten selected source areas. The font binaries, English dictionaries, German/Polish/Portuguese/Italian hyphenation patterns and corresponding notices were also copied.

The WordCraft core validation GitHub Actions workflow uses Rust 1.100.1, the committed vendor Cargo.lock, pinned language resources and `cargo test --manifest-path vendor/wordcraft-core/Cargo.toml --workspace --all-targets --locked`. The WordCraft core source validation workflow passed on the PR #293 and PR #294 merge commits.

Additional reference tranches were merged in PR #294 and PR #297. The recorded checks included README freshness, archive validation and Pages test validation; PR #297's installer/release build steps were skipped because it added only inert reference files.

These checks do **not** prove:
- Pages runtime integration or a customer-visible feature.
- Complete Microsoft Word or DOCX/OOXML parity.
- Full third-party distribution licence clearance.
- Production security approval.
- Native Windows, macOS and Linux behaviour for any adapted feature.
- Fully offline developer builds when Cargo sources are not cached/vendor-pinned.
- Brightdesk product font selection or readiness.

No reused component should be marked integrated until its exact source revision, Brightdesk adapter, file-level licence/dependency review, security review, automated tests, visual/accessibility review and native Windows/macOS/Linux acceptance are recorded.

## Related documentation

- [Upstream source and provenance](UPSTREAM.md)
- [Additional technical-reference index](reference/REFERENCE_INDEX.md)
- [Brightdesk WordCraft integration blueprint](../../docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md)
