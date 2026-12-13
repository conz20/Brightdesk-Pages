# Additional upstream technical references

**Source:** `storytold/wordcraft`, exact Git tree `286aa144262585486645b852ae64dd36ece6478b`, version 0.21.0.  
**Purpose:** Preserve additional useful technical source and documentation for Brightdesk Pages research.  
**Status:** Reference-only. Nothing under this directory is wired into the Pages runtime or included in the curated workspace's build.

## Preserved material

This directory is an additional technical-reference tranche pinned to the same upstream commit as the curated core source. It is deliberately kept outside the Brightdesk application workspace and does not change the Pages app at runtime.

- `apps/cli/`: command-line argument parsing, automation/scripting, document operations and CLI integration tests.
- `apps/desktop-modules/`: selected desktop platform support modules for preferences, profiles, native menus, process identity, build channel/flavour and Linux environment handling. The upstream desktop app entrypoint, build script, UI shell and brand assets are excluded.
- `apps/desktop-tests/`: selected platform/argument integration tests.
- `apps/web-host/`: selected host API, preferences, font-store and page-parameter modules for portability research. The web app entrypoint, HTML shell and UI are excluded; this does not establish a Brightdesk web product.
- `xtask/`: upstream maintenance tooling for asset validation, document corpus checks, dependency layering, parity, statistics, versions and visual diffs. Source reference only; not an active Brightdesk task runner.
- `docs/`: architecture, control protocol, feature catalogues, file-format/layout/localisation parity, recovery, spelling, testing, typing/UI parity, MCP/Zotero protocols and multi-window plans.
- `workflows/`: selected upstream CI, platform, printing and packaging-lint examples, deliberately stored outside `.github/workflows/` so they cannot execute as Brightdesk workflows.
- `project-config/`: upstream Rust, nextest, Clippy and shellcheck examples.
- `packaging/`: selected FreeBSD/Linux/macOS/Windows package scripts, archive validation, release archive checks and installer-policy tests. These files are inert technical references, not executable Brightdesk packaging or signing steps.
- `ui-egui/`: 564 files from the upstream UI crate—generic command icons, feature modules, controls, canvas interactions, backstage, dialogs, panes, ribbon, print preview, accessibility/announcements and UI regression tests. This is an incomplete, reference-only subset, not a buildable or integrated UI. The app shell, credits/about module, updater UI, launcher icon and Discord social icons are excluded.
- `corpus/`: DOCX regression-corpus documentation only; no source corpus documents/fixtures are included here.
- `docs/ROADMAP.md`, `docs/SECURITY.md` and the selected source release/localization documents are retained for technical context. Their policies and schedules are upstream material, not Brightdesk policy or release promises.
- Packaging and release examples are documentation/source references only; no installers, signing keys, secrets, brand-specific manifests or runnable release workflows are enabled.

## Exclusions

No `docs/brand/`, `docs/images/`, `assets/app-icon/`, screenshots, product logos, wordmarks, app icons, themes, installer artwork, original app shells, UI frontends, branded packaging manifests, nightly signing keys, signing policies, release/publishing workflows or external service notification workflows are copied.

The upstream CLI source includes command names and module/package identifiers that retain the original source provenance. Those references are not Brightdesk branding or a customer-facing feature commitment. The upstream application shell is not imported.

## Brightdesk integration boundaries

Treat every item as research material. Select only components that fit Pages' Electron/Node architecture and local-first/offline requirements. Do not activate upstream desktop/web applications or MCP network services. Do not bring in PDF conversion, hosted AI, cloud document workflows or customer-document uploads. Any adaptation must pass file-level licensing, dependency, security, platform and regression-test review.

The original upstream code and documentation are preserved as source references. Required copyright notices, MIT/Apache licence files, NOTICE and ATTRIBUTION remain alongside the curated snapshot; these legal notices are not product branding.