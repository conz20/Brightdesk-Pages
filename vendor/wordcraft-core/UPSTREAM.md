# WordCraft 0.21.0 technical source snapshot and provenance

This directory preserves a curated, isolated technical source snapshot from WordCraft for Brightdesk Pages research and selective adaptation. It is not a second application. Selected document, DOCX, font, layout and rendering crates are now connected through the Brightdesk-owned Pages adapter behind an explicit development opt-in; the sidecar remains disabled by default.

## Pinned source identity

- Upstream repository: https://github.com/storytold/wordcraft
- Upstream branch at capture: `main`
- Exact upstream Git tree: `286aa144262585486645b852ae64dd36ece6478b`
- Upstream version: `0.21.0`
- Snapshot date: 2026-12-12
- The applicable upstream source is dual-licensed MIT or Apache-2.0 at the recipient's option. Individual third-party resources retain their own terms.

Do not replace this pinned tree with a moving upstream branch without a fresh source comparison, licence review and test run.

## What is preserved on Brightdesk Pages main

### Curated document-engine workspace

The selected Rust source/test snapshot preserves **489 of 489** selected source and test files across:

- `control-key`
- `doc`
- `docbin`
- `docx`
- `fonts`
- `formats`
- `geom`
- `layout`
- `render`
- isolated `engine` source

The curated Cargo workspace builds the first nine groups and includes the Brightdesk-owned `adapters/brightdesk-document-engine` package. That adapter selectively connects `doc`, `docx`, `fonts`, `layout` and `render` behind the Pages protocol; it does not activate the upstream application engine. The upstream engine source is retained for study but is not an active workspace member because it depends on the separate PDF crate. Brightdesk's no-PDF-conversion requirement remains in force.

### Supporting libraries and data

- Craft support libraries are pinned to `storytold/craft-libs` commit `823197fcff9ec689f6e09abca9d6976f64f06f84`.
- Offline English proofing resources include Australian, Canadian, British and US English from `storytold/craft-i18n` revision `02f5956811881daad9ea25c87501671b1e140a97`.
- German, Polish, Portuguese and Italian hyphenation pattern files are retained with original licence and copyright metadata.
- The font engine's 16 bundled OFL font binaries and accompanying OFL licence texts are preserved unchanged under `assets/fonts/`. Brightdesk Pages now uses these same local files for its Inter, Source Sans 3, Source Serif 4 and JetBrains Mono UI/document font choices and packages the original OFL notices with the application. The opt-in Rust sidecar uses the pinned WordCraft font-shaping, layout and rendering crates and registers the additional local Brightdesk font files (Archivo, Geist Mono, Roboto, Open Sans, IBM Plex Sans, Playfair Display and Carter One) through the supported process-local font API. The standard Electron editor is not yet migrated to this engine. This does not adopt WordCraft branding.

### Additional application, tooling and technical references

The `reference/` directory preserves selected technical source, tests, engineering documents and scripts as **inert reference material**. It is not included in the curated workspace, Pages runtime, active workflow set or Brightdesk installer execution.

- `reference/apps/cli/`: command-line argument parsing, automation/scripting, document operations and integration tests.
- `reference/apps/desktop-modules/`: selected preferences, profiles, native menus, process identity, build channel/flavour, region and Linux environment modules.
- `reference/apps/desktop-tests/`: selected desktop argument, environment and platform regression tests.
- `reference/apps/web-host/`: selected host API, preferences, font-store and page-parameter modules. These are portability examples, not a Brightdesk web product.
- `reference/xtask/`: maintenance tools for assets, DOCX corpus, dependency-layer checks, parity, statistics, versions and visual diffs.
- `reference/docs/`: architecture, control protocol, feature names, file-format/layout/localisation parity, recovery, spelling/proofing, testing, typing/UI parity, MCP/Zotero protocol and multi-window research.
- `reference/workflows/`: selected upstream CI, platform, printing and packaging-lint examples stored outside `.github/workflows/`; they cannot run as Brightdesk workflows from this location.
- `reference/packaging/`: selected FreeBSD/Linux/macOS/Windows package scripts and archive/installer-policy tests. These are source references, not Brightdesk packaging or signing steps.
- `reference/project-config/`: upstream Rust, nextest, Clippy, shellcheck and dependency configuration examples.
- `reference/corpus/`: DOCX regression-corpus guidance only; no source corpus documents/fixtures are copied here.
- `reference/ui-egui/`: **564 selected generic UI feature files** plus a local README. This incomplete, non-buildable reference includes feature modules, controls, ribbon, backstage, dialogs, panes, document canvas, printing/preview, accessibility, keyboard/IME/selection behaviour, regression tests and generic command glyphs. It is not a runnable frontend and must not be wired into Pages as an egui application. Adapt suitable behaviour using Brightdesk-owned Electron/React components and Brightdesk assets.

For the detailed path inventory and exclusions see [REFERENCE_INDEX.md](reference/REFERENCE_INDEX.md) and [the generic UI reference README](reference/ui-egui/README.md).

## Explicit exclusions

The following are intentionally not copied into the Brightdesk product or this curated technical source set:

- WordCraft/ArtCraft/Craft product logos, wordmarks, product identity artwork, application/launcher icons, screenshots, promotional artwork, themes and installer artwork.
- Branded app-shell, credits/About and updater/launcher UI modules.
- Social/community icons and external service branding.
- `docs/brand/`, `docs/images/`, upstream application shells and branded HTML/web app entrypoints.
- Upstream PDF crate and PDF-conversion code paths.
- Private signing keys, signing credentials, product-specific signing policy material, release secrets and upstream publishing/release workflows.
- Unreviewed source archives, binary samples or assets that are not needed for the selected technical references.

Generic command icons preserved under `reference/ui-egui/` are technical interaction examples only. They are not Brightdesk icons, logos or product branding and must not replace Brightdesk-owned icon assets.

## Legal provenance

The upstream `LICENSE-MIT`, `LICENSE-APACHE`, `NOTICE` and `ATTRIBUTION.md` are retained. Individual font OFL licences, SCOWL/proofing notices, hyphenation-pattern MIT/BSD notices and other third-party terms remain alongside the applicable resources. Do not remove or rewrite required copyright, licence or attribution notices when adapting source.

These legal notices identify source provenance and satisfy applicable notice obligations; they are not customer-facing WordCraft/ArtCraft product branding.

## Brightdesk implementation boundary

The upstream source archive remains reference-only except where a Brightdesk change explicitly imports/adapts selected crates behind a reviewed Brightdesk-owned interface and tests. The current exception is the opt-in Pages document-engine adapter described below; it is not a wholesale connection of the upstream application or UI.

- Brightdesk Pages remains the existing Electron/Node application with Brightdesk-owned UI, assets, design system, local persistence, DOCX package handling and recovery. The Rust adapter now uses the selected local document/DOCX/formats/font/layout/render crates for temporary, read-only WordCraft previews of the current Pages HTML and retained DOCX package. The HTML preview uses `wordcraft-formats::html`; it is disabled by default and does not replace the current editor or DOCX export path.
- Do not activate the upstream egui UI, desktop application, web frontend, CLI, MCP server, Zotero protocol service or upstream release workflows as part of the Pages runtime.
- MCP/Zotero crates, upstream egui/UI modules, CLI and desktop application shells remain isolated references. The upstream engine source is still excluded; only the Brightdesk-owned adapter is in the active curated workspace.
- The pinned Craft Git dependencies are build-time source dependencies, not customer runtime services.
- No hosted AI, cloud document storage, customer-document uploads, telemetry, advertising or collaboration service is introduced.
- No PDF-to-editable conversion dependency is introduced.
- Each future adaptation requires exact source-path/revision evidence, file-level licence/dependency review, security review, tests and Windows/macOS/Linux acceptance.

## Merge and validation record

- [PR #293](https://github.com/conz20/Brightdesk-Pages/pull/293): curated document-engine source, fonts and language data merged.
- [PR #294](https://github.com/conz20/Brightdesk-Pages/pull/294): additional CLI, desktop/web-host modules, xtask, documentation, configuration, workflow and packaging references merged.
- [PR #297](https://github.com/conz20/Brightdesk-Pages/pull/297): 564 generic UI feature-reference files merged, with six identity/app-shell files intentionally excluded.
- [PR #298](https://github.com/conz20/Brightdesk-Pages/pull/298): integration blueprint updated to record the merged state and remaining gates.
- [PR #285](https://github.com/conz20/Brightdesk-Pages/pull/285): superseded and closed without merge; retained for provenance only.

The WordCraft core validation workflow passed on the PR #293 and PR #294 merge commits. The Pages desktop-installer and README freshness workflows also passed on those merge commits. PR #297's recorded checks covered the Pages tests, README freshness and archive checks; installer/release build steps were skipped because the change added inert reference files. These results validate the stated import checks, not production runtime integration or native application compatibility.

For the full feature inventory, adaptation plan, risks and outstanding acceptance gates, see [the Brightdesk integration blueprint](../../docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md).
