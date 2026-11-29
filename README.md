# Brightdesk Pages

<p align="center"><img src="assets/brand/brightdesk-logo.svg" alt="Brightdesk logo" width="420"></p>
<p align="center"><img src="assets/icons/pages.svg" alt="Brightdesk Pages application icon" width="112" height="112"></p>

<p align="center"><strong>Create letters, reports and formatted documents.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Pages/main/assets/previews/pages-workspace.svg"><img src="assets/previews/pages-workspace.svg" alt="Brightdesk Pages interface design" width="100%"></a></p>

<p align="center"><sub>Select the interface image to open the full-size design.</sub></p>

> **Interface design artwork — not a screenshot.** This image shows the intended Brightdesk interface. It is not a capture from the running desktop build. A genuine product screenshot will be added after the current desktop build has been launched and its primary workflow verified.

Brightdesk Pages is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Pages.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Product navigation

Individual Pages windows use the canonical [Brightdesk Design System product-window shell](https://github.com/conz20/Brightdesk-Design-System/blob/main/css/product-window.css). Navigation expands to 232 px at 1008 px and wider, and starts compact at 76 px between 641 px and 1007 px. Compact labels remain available to assistive technology. Brightdesk is desktop-only for Windows, macOS and Linux; no mobile application, mobile edition or mobile navigation mode is built or supported. The Suite keeps its fixed 192 px labelled rail and does not receive the individual-product window class.

The product stylesheet is mirrored into the Pages source so the installed product works offline. It does not load the Design System over the network at runtime. Keep `src/product-window.css` aligned with the canonical Design System file.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.


**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed.

## Current first-use workflows

- Create and edit letters, reports and other text documents.
- Apply basic text formatting, headings, paragraph alignment, lists and simple tables.
- Set paper size to A4, US Letter or US Legal, choose portrait or landscape, and select margin presets.
- Save and reopen Brightdesk project data; use the supported document import and export options, including PDF export.

**Known boundaries:** Pages is an early document-editor foundation, not complete Word feature parity. Advanced page-layout tools, macros, collaboration and perfect round-trip conversion are not promised.
## Desktop installers

Choose the installer for your computer:

| Computer | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) or archive (.zip) |
| Linux | x64 AppImage (.AppImage) or Debian package (.deb) |

Installers are published here after the release checks have passed and a release has been approved.

## Run from source

Use Node.js **24.22.3**. The exact-head support validation workflow uses the same version as its fallback when a checked-out source manifest does not declare an engine.

```sh
npm ci
npm start
```

To build and verify an installer on its native operating system:

```sh
npm run dist:desktop:mac
npm run verify:desktop:mac
```

Use `win` on Windows or `linux` on Linux instead of `mac`.

## Project files

- `src/` — the Brightdesk Pages editor and supporting desktop code.
- `assets/icons/pages.svg` — original Brightdesk Pages application icon.
- `assets/previews/pages-workspace.svg` — workspace interface design.
- `scripts/` — build and release verification tools.
- `tests/` — automated checks.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings the approved Brightdesk products together in one desktop installation.


## Maintainer documentation

The [Brightdesk Pages maintainer operations guide](docs/MAINTAINER-OPERATIONS.md) records exact-head validation, source-pinned runtimes, dependency-free package handling and automatic native Windows toolchain setup.

The maintainer-only archive diagnostic uses short-lived, repository-scoped GitHub App installation tokens. It checks read access to all 14 private source repositories, Contents write access to Brightdesk-Archives and Brightdesk-Release-Tools, and the custom `refs/archive` Git namespace. Temporary probe refs are removed before the diagnostic succeeds. The workflow never prints token values and does not create a backup, snapshot, Safe checkpoint or recovery release.

## Automated archive

The GitHub Actions controller runs on GitHub-hosted Ubuntu runners in this repository. It does not depend on the owner's MacBook or any self-hosted computer.

- Five-minute scheduled ref-change checks can archive changed repositories only.
- A full reconciliation runs every six hours and snapshots all 27 working repositories.
- A separate daily workflow creates a private recovery bundle of Brightdesk-Archives in Brightdesk-Release-Tools, reads every release asset back and tests a round-trip restore.
- An hourly watchdog checks the last successful full mirror and daily self-recovery; it opens or updates a generic GitHub issue if a run fails or becomes overdue, and closes the alert after recovery.
- Git LFS objects are fetched, uploaded to the private archive and read back for integrity verification.
- Every run uses unique snapshot refs, Git object checks, exact ref/SHA read-back and fail-closed handling. Earlier snapshots are not pruned.
- The controller uses short-lived GitHub App tokens: Contents read for the 14 private source repositories, Contents write for Brightdesk-Archives only, and Contents write for Brightdesk-Release-Tools only.

The workflows remain gated by owner-controlled Actions variables, including BRIGHTDESK_ARCHIVE_WATCHDOG_ENABLED for failure and freshness monitoring. Scheduled execution is best-effort: GitHub may delay or drop scheduled events during periods of high load. These schedules are not a guarantee of instant per-push backup. Issues and pull-request discussions, repository settings, secrets, Actions artifacts/logs, Packages and other release assets require separate capture procedures. Secrets are never copied into the archive.

## Archive version controls

Brightdesk Pages contains a proposed owner-only GitHub Actions workflow for the private Brightdesk-Archives repository. The current proposal has two archive-side operations:

- **Save a Safe version:** create a new, uniquely named archive tag for an exact commit after the owner confirms the required tests and review evidence. The register keeps one current Safe designation; earlier tags and approval events remain in history.
- **Prepare a restore:** verify the selected checkpoint and current archived main commit, preserve the current source commit in the archive, and create a separate staging branch at the selected checkpoint.

The wider Brightdesk Archives operating model uses one chronological Version History per repository and one owner-protected Safe designation. A complete restore must preview and compare the selected point, require explicit owner confirmation, preserve the current working state as a pre-restore point, and then apply the selected checkpoint as the active working version.

The workflow is limited to the repository owner, runs from main, uses GitHub-hosted runners and is gated by BRIGHTDESK_ARCHIVE_VERSION_CONTROL_ENABLED. It mints a short-lived Contents: write GitHub App token scoped only to Brightdesk-Archives; it does not use a source-read token or a long-lived personal access token.

**Current status:** this capability is proposed in [PR #129](https://github.com/conz20/Brightdesk-Pages/pull/129) and is not yet merged or activated. Restore preparation creates references inside Brightdesk-Archives only; it does not modify a source repository or replace main. The full preview, comparison, confirmation and source-replacement flow is not implemented by this proposal. The archive credential must pass its live diagnostic before any version operation can run. Safe-version evidence URLs are recorded as owner-supplied references and still require owner verification.

Each operation requires the exact archive branch or saved branch-snapshot reference that resolves to the supplied commit SHA inside the selected repository's own archive namespace. Restore preparation also requires the archived main reference and its matching current SHA. This prevents a commit from another Brightdesk repository, or an unrelated archive reference, from being accepted as the selected version. The workflow uses GitHub's matching-reference endpoint and selects only the exact returned ref; it does not accept a near-match prefix. See the [GitHub REST documentation for matching references](https://docs.github.com/en/rest/git/refs#list-matching-references).
