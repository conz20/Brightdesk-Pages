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

- Write and format documents with headings, lists, tables and the existing document editor.
- Browse a document outline of Heading 1–3 paragraphs, search headings and jump to a selected section.
- Find text locally and use Find next, Replace and Replace all, with match-case and whole-word options.
- Use the Home style gallery for Normal, No Spacing, Heading 1, Title, Heading 2 and Subtitle paragraph styles.
- Export Heading 1–3 paragraphs to DOCX using the corresponding Word heading styles.
- Use the View ruler to measure the selected page width and margins in centimetres.
- Choose a Brightdesk, Editorial or Modern document design preset, set Draft or Confidential watermarks, and adjust page colour and border.
- Insert or refresh a linked table of contents from Heading 1–3 paragraphs.
- Switch the Pages workspace between Light and Dark, while keeping page paper readable.
- Use local Read Aloud controls when the operating system provides a local speech voice.
- Recover a recent unsaved copy of the active Pages document after an unexpected close; recovery data remains on this device.
- Flow content onto multiple paper pages and insert explicit page breaks. PDF export uses the selected paper size and orientation.

**DOCX import safety:** DOCX files are checked as Office Open XML ZIP packages before conversion. Imports reject malformed packages, missing required package parts, ZIP directories declaring more than 20,000 entries, unsafe or traversal-based ZIP part names, internal relationship targets that escape the package root, relationship XML containing DTD declarations, and packages whose declared total uncompressed content exceeds 200 MB. Relationship XML inspection is bounded to 2 MB per part and 8 MB in total; the existing 50 MB source-file limit also applies. This is a defensive import boundary, not a guarantee of full DOCX fidelity or malware detection. Pages also inspects the package for content that the current conversion pipeline does not reliably preserve—such as tracked changes, comments, notes, headers/footers, tables, list numbering, links, page layout, pictures, charts, embedded fonts, embedded objects and external links—and displays a local warning before the document is edited. Before conversion, Pages now builds a bounded read-only OPC inventory from [Content_Types].xml and every package/part relationship file. It resolves the unique root officeDocument relationship, validates internal targets and content-type mappings, leaves external relationships inert, and records non-main parts as opaque preservation candidates. This is package-structure validation, not a claim that those parts are editable. Pages also extracts a bounded, read-only WordprocessingML source model for paragraph/run formatting, style and numbering definitions, table structure, section settings, hyperlinks, revision markers and field instructions. The model is stored beside the retained original DOCX in the private application data folder, associated with the source package SHA-256, and validated on read; it is not copied into browser local storage or uploaded. It remains a source snapshot, not the editor's current content or a claim that these structures are editable. The reader recognises both Transitional and Strict WordprocessingML namespaces. If a valid document uses Strict conformance or a non-standard main document part path, Pages builds a safe, simplified preview from the source model instead of assuming that the document is located at /word/document.xml. This fallback is not a full visual renderer: advanced drawing, layout, numbering, fields and revision display remain incomplete. Pages is also adding a deliberately narrow copy-on-write text transaction layer. Its first supported operation replaces text in existing plain Word runs only, requires the exact expected old run text, retains the original run formatting and patches only the resolved main document part. Every unrelated package part (including unknown XML, relationships, styles, numbering, headers/footers and binary media) remains unchanged at the uncompressed part-content level. Paragraphs containing hyperlinks, tracked revisions, fields, drawings, markers, tabs/breaks or other unsupported structures are rejected for this first edit operation. This transaction engine is not yet wired to the editor's normal save/export flow, and it does not implement structural edits or general DOCX round-trip editing; the existing edited-document export warning and cancel-first fallback remain in effect. A separate strict source edit-map helper is being developed and tested for simple one-run paragraphs only; it is not yet connected to the editor or export flow. For the usual Transitional package path, Mammoth is used for the HTML preview with embedded style maps disabled. The main process exposes the model only through a source-ID-validated read operation. External resources are never fetched. This report is a best-effort feature scan, not a full OOXML validator. After a validated DOCX is opened, Pages can retain a content-addressed copy of the original package in this device's private application data folder (up to 50 MB per file and 500 MB total). An unchanged document can then be exported by copying that verified original package, preserving all its source parts exactly. Pages checks the current document against the saved edit baseline before using this path. If the document has changed, the source copy is unavailable, or local retention could not be completed, DOCX export uses the current conversion writer and displays a cancel-first warning. Retained package copies stay local and are not uploaded or fetched from external services. A .bdesk project stores only the local package reference, not another copy of the original DOCX; when that project is moved to a Brightdesk installation without the retained source, Pages warns and falls back to conversion.

**Known boundaries:** This is not full Word feature parity. A long paragraph, table or table of contents is not split across pages; recovery currently covers the active document only; local Read Aloud voice availability varies by operating system and installed voices. The style gallery is not a complete editable Styles manager. Footnotes, citations, bibliography, tracked changes, comments, document comparison, Zotero, macros, collaboration and customer AI services are not included in this feature slice. DOCX conversion is not a guarantee of perfect round-trip fidelity.

## Desktop installers

Choose the installer for your computer:

| Computer | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) or archive (.zip) |
| Linux | x64 AppImage (.AppImage) or Debian package (.deb) |

Installers are published here after the release checks have passed and a release has been approved.

## Run from source

Use Node.js **26.14.0**. The exact-head support validation workflow uses the same version as its fallback when a checked-out source manifest does not declare an engine.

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


The automated dependency check runs on GitHub-hosted runners with read-only repository permissions. It verifies the committed package lock, installs the locked dependency tree and checks high-severity advisories; it does not rewrite or push dependency files.

## Private Brightdesk-AI exact-head validation

The public Pages controller includes an owner-gated GitHub-hosted exact-head validator for twelve approved private support repositories. The 4 December 2026 request pins fourteen platform jobs to live pull-request head and base SHAs: AI #39, Fonts #6, Localization #14, Engine #17, Common-Libs #14, Common-Actions #14, Developer Tools #19, Release Tools #10, Services #10, Type Preview #11, Printing #6 (macOS and Windows checks), and Voice #34. The current request JSON pins AI #39 to exact head `dc6f9509bd20098f7d213067830fd51b018f4128` and Developer Tools #19 to `f988455c0b1348e1fd9667a38ed6ac4b2411f9a1`, with their live base SHAs. Public Project #4 validation [run 47200205609](https://github.com/conz20/Brightdesk-Assets/actions/runs/47200205609) tested the preceding AI #39 source revision `c0d5019e751b52b4222720ac002ba1d6223fa740` on Linux and passed 18/18 focused monitor tests plus 249/249 full Node tests; that run does not validate the later README/SECURITY documentation commits or the current AI PR #39 head. The board step was skipped. This is not the private Pages support matrix and does not replace the separate cross-platform Developer Tools validation. Each eventual support-matrix job must use the relevant source-pinned toolchain, check out the exact commit with credentials disabled, verify base ancestry and README freshness, and run on temporary GitHub-hosted runners. Raw private logs remain on the temporary runner; no source artifacts are published. The broad portfolio audit is explicitly skipped because these jobs do not receive the separate broad read-only token.

**Owner gate:** editing the request file does not execute private code. The support matrix runs only after the owner approves and merges a Pages-main change whose commit title contains `[validate-support-policy-prs]`. This draft does not dispatch the workflow, modify permissions or change any backup configuration.

### 3 December 2026 — Brightdesk-AI PR #39 head refresh

The draft request updates both the Linux and macOS entries for Brightdesk-AI PR #39 to exact head 3ee6469faf6b4ced93e2810a64a9ac883535d23c and base 3ce481efd01a37fc67b288074683ddd1318ce8c0. The other approved repository/platform entries remain unchanged. The request PR's own checks validate the public controller and request format only. The private AI matrix will run only after the owner merges a Pages-main commit whose commit title includes [validate-support-policy-prs]. The earlier successful AI validation on e97bc20 does not validate this new head.

## Maintainer documentation

The [Brightdesk Pages maintainer operations guide](docs/MAINTAINER-OPERATIONS.md) records exact-head validation, source-pinned runtimes, dependency-free package handling and automatic native Windows toolchain setup.

The portfolio archive mirror is designed to cover **28 working repositories** (13 public and 15 private), excluding Brightdesk-Archives itself. This includes the private [Brightdesk-Resource-Delivery repository](https://github.com/conz20/Brightdesk-Resource-Delivery), which provides shared secure resource downloading and installation infrastructure. The source-read token must have read access to all 15 private source repositories before an activated mirror can include them. Configuration and test coverage do not prove that a backup has run or completed.\n\nThe owner-only GitHub App access diagnostic runs from `main` and creates one short-lived, repository-scoped Contents: Read token for each of the 15 private working repositories, plus separate Contents: Write tokens for Brightdesk-Archives and Brightdesk-Release-Tools. Each source is checked independently, so one missing repository does not prevent the other source and destination checks from running. The summary reports the number of readable sources and the outcome of both destination write probes without printing token values or private repository names. Temporary probe refs are removed after the checks. The diagnostic does not run the full mirror, populate Version History or restore a source repository. A successful diagnostic proves only the App's tested access paths at that time; it is not evidence of a portfolio backup or restore.


## Local image preview fallbacks

App Centre preview cards now use a shared Brightdesk placeholder when a local preview image cannot be loaded. The browser component, stylesheet and eight original SVG placeholder files are bundled locally under `src/vendor/brightdesk-design-system/`; they do not use a CDN, remote image service or runtime network request. The `UPSTREAM.json` file records the exact Design System source commit and file hashes. The fallback is for unavailable preview media and is not a verified product screenshot.

## Portfolio backup and Version History

Brightdesk Pages contains the GitHub-hosted controller for the Brightdesk portfolio archive. Its intended source scope is **28 working repositories** (13 public and 15 private), with the separate private Brightdesk-Archives repository as the destination. The complete portfolio count is **29 repositories** (13 public and 16 private). Brightdesk-Resource-Delivery is included as a private supporting source; it is not an additional customer product. Brightdesk-Archives is never mirrored into itself.

The controller verifies copied Git refs by exact name and commit SHA, checks Git object integrity, and separately verifies Git LFS payloads when they are present. After those checks pass, the optional `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` feature appends an idempotent snapshot event to the private Archive's Version History register. The write is limited to Brightdesk-Archives, preserves the Safe designation and verifies the stored event by reading it back. The register is present on Archive `main` but starts empty; it is populated only by a successful live mirror.

**Owner setup and status:** backup and Version History ingestion remain inactive until the owner confirms the existing GitHub App has the required repository access and the Pages Actions variable `BRIGHTDESK_APP_ID` plus secret `BRIGHTDESK_APP_PRIVATE_KEY` are configured. The Version Register is now available on Archive `main`; keep `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` false until the owner has completed the first full mirror and verified its refs, Git objects and Git LFS payloads. A passing code test is not evidence that any repository has been backed up. Do not describe the first backup, Safe checkpoint or restore as complete until the corresponding live verification has succeeded.

The Pages Controller runs on standard GitHub-hosted runners; it does not require a MacBook, self-hosted runner, paid runner or external server.


## WordCraft reference plan

The [Microsoft Word parity matrix](docs/MICROSOFT_WORD_PARITY_MATRIX.md) tracks current Pages coverage, gaps and acceptance requirements. The [WordCraft reference and Pages implementation plan](docs/WORDCRAFT_PARITY_PLAN.md) records supporting workflows, local-first constraints and staged engineering work. These documents are research and planning references, not a claim of complete Word feature parity.

The [offline speech engine evaluation](docs/PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md) records the current offline dictation/transcription research and the cross-platform proof-of-concept requirements. Offline dictation is not implemented or verified yet.

## Current desktop runtime

Brightdesk Pages uses Electron **45.6.0** (stable) with electron-builder **26.18.1**. The development runtime is Node.js **26.14.0 LTS**. Electron bundles Node.js **24.23.0** internally; that embedded runtime is separate from the development runtime. Customers do not need Node.js installed to use the desktop application.


### 3 December 2026 — refreshed Brightdesk-AI exact head

Brightdesk-AI PR #39 has advanced to exact head d4e22c4503b91ac2017958ba879893fce6b4e775. The support request updates both its Linux and macOS entries to that head and keeps the exact base 3ce481efd01a37fc67b288074683ddd1318ce8c0. This head includes Project #4 monitor safe-log and case-insensitive repository discovery hardening, plus manual-only Qwen smoke workflow updates using Node.js 26.14.0 and Rust 1.100.1 on the existing owner-managed Apple Silicon runner. It does not move Qwen inference to paid hosted macOS runners. The private AI matrix remains owner-gated and has not run on this head.


### 3 December 2026 — final pre-validation documentation refresh

Brightdesk-AI PR #39 advanced to exact head ec51d21c3e4f9c1d3516b511b116a3cba9032db8; the Linux and macOS support request entries are updated to this head and base 3ce481efd01a37fc67b288074683ddd1318ce8c0. This commit corrects the current README and security policy statements about Project #4 scheduling and GitHub App permissions. It is documentation/status-policy correction only; no monitor workflow was activated. The private AI matrix remains owner-gated and has not run on this revision.


### 3 December 2026 — consolidated Project #4 safety revision

Brightdesk-AI PR #39 now includes the latest PR #45 monitor safety changes at exact head 6a612d77dc8769adb74fc87f000da405bb005a57: actual GitHub changed-file counts (fail-closed if unavailable) and protection of the owner-selected Ready Status. The request updates both AI platform entries to this exact head and base 3ce481efd01a37fc67b288074683ddd1318ce8c0. The private matrix remains owner-gated and has not run on this revision.


### 3 December 2026 — Project #4 credential-isolation test

Brightdesk-AI PR #39 now adds a regression test that scans all GitHub workflow definitions and fails if the write-capable `BRIGHTDESK_PROJECT_TOKEN` is injected into any CI job. The token is required for board reads as well as writes, so a dry-run does not make it read-only. The current workflow set does not pass it to any job; any future use must be separately owner-approved and protected-main-only. The Linux and macOS support request entries now point to exact head 507335fa4ad9a5f2696b8579ada95fcd597c9ed6, base 3ce481efd01a37fc67b288074683ddd1318ce8c0.


### 3 December 2026 — final Brightdesk-AI PR #39 head refresh

The support request now pins both Brightdesk-AI Linux and macOS entries to exact head 1d7a2c74e8f86c15285114f2750965508ff594b7 and base 3ce481efd01a37fc67b288074683ddd1318ce8c0. This is a documentation/status-only follow-up to the workflow-token boundary test: the Project #4 CLI token is write-capable even during dry-run and must not be injected into pull-request workflows. The current AI workflow set has no reference to the token, with a regression test added to keep it that way. The private AI matrix remains gated on the owner-approved Pages-main marker and has not been run on this head.

### 3 December 2026 — Project #4 test matcher correction

Brightdesk-AI PR #39 now corrects over-escaped regular expressions in the monitor's GraphQL query and workflow-file policy tests. The source test change is not yet validated; the private CI startup problem remains unresolved. Both Linux and macOS entries in this support request are pinned to exact AI head 7c6e95c9dfb7991f5a54b6901dc84a1c56e84330 and base 3ce481efd01a37fc67b288074683ddd1318ce8c0.


### 3 December 2026 — current exact AI head and validation record

The support request now targets Brightdesk-AI PR #39 exact head 631d3177515d1863fae005fcd6ce8da5b3aaba36, base 3ce481efd01a37fc67b288074683ddd1318ce8c0, on both Linux and macOS. The associated source-test revision includes the corrected Project #4 monitor test regexes. Its private CI has not executed any source steps despite two retries; public Pages checks on the previous exact request revision passed and are repeated for this documentation-only head.

### 4 December 2026 — refreshed twelve-repository exact-head request

The support request was refreshed against live GitHub PR metadata. It now contains fourteen platform jobs across twelve approved supporting repositories, using current heads and their current base SHAs. The formerly referenced Fonts #8, Developer Tools #11, Printing #5 and Voice #33 are closed and have been replaced with current open candidates: Fonts #6, Developer Tools #19, Printing #6 and Voice #34. The Engine entry uses current toolchain PR #17; the other entries use their current open PR candidates. All selected Node-based candidates declare Node.js 26.14.0 at their exact selected heads; Brightdesk-AI PR #39 and Brightdesk-Engine use Rust 1.100.1.

This refresh changes only the public request and documentation on this draft branch. It does not execute private source tests. The controller still requires an owner-approved Pages-main push with `[validate-support-policy-prs]` in the commit title, and the board-write token remains unavailable to branch validation.

### 4 December 2026 — Common Actions support head correction

Common Actions PR #14 advanced after a fixture-only test correction to exact head `a0225c16ced40f8762106635cf00f159052af4f5`, preserving base `a55942cd6d51ea27ed081570b5946235bc33c637`. The support request now pins this latest head. The change adds the missing `visual-quality.yml` fixture to both temporary contract-test roots so permission-policy tests can reach the intended assertions instead of failing with a missing fixture file.

### 4 December 2026 — Common Actions Windows portability fix

Common Actions PR #14 advanced to exact head `2277b3b20cc6aafc46b6a6678c2a39c5bc81c0f9`, preserving base `a55942cd6d51ea27ed081570b5946235bc33c637`. Its two temporary permission-contract test fixtures now normalize CRLF workflow files to LF before applying string replacements. The earlier public-runner attempt passed Linux and macOS but failed Windows during the private contract-test stage; that Windows-specific fixture issue is the target of this correction. The public validation request is pinned to the new head; no validation result is claimed for it yet.

### 4 December 2026 — AI PR #39 exact-head refresh after action-pin update

Brightdesk-AI PR #39 advanced to exact head `ffdd8ba31e93e4779ca6fbebb5e716870176b742` after its README, SECURITY policy, seven workflow files and Qwen workflow-policy regression test were updated to record current status and pin `actions/setup-node` v7.2.0. The Pages support request JSON now uses this exact AI head for both Linux and macOS entries, retaining base `3ce481efd01a37fc67b288074683ddd1318ce8c0`. The previous exact-head public run 47197900399 validated the immediately preceding AI head e16725f...; it does not validate this newer action-pin/documentation head. Fresh validation is required. PR #155 remains a draft owner-gated request and does not itself start the private test matrix.

### 4 December 2026 — AI PR #39 test-pin correction and exact-head refresh

Brightdesk-AI PR #39 moved to exact head `bab77c200b667fe9980ade98d9bcf897b6ed18dd` after two regression assertions were corrected to expect `actions/setup-node` v7.2.0. The previous exact-head public validation at `ffdd8ba31e93e4779ca6fbebb5e716870176b742` passed the 18 focused Project #4 tests but failed two full-suite test buckets because the test assertions still expected v7.1.0. The two assertions and their corresponding workflow pins are now consistent. The Pages support request JSON has been refreshed to the new AI head for both Linux and macOS. This is a new candidate; no test pass is claimed until the refreshed exact-head run completes.

### 4 December 2026 — AI PR #39 documentation-only exact-head refresh

Brightdesk-AI PR #39 now has documentation-only follow-up head `c0d5019e751b52b4222720ac002ba1d6223fa740`, based on `3ce481efd01a37fc67b288074683ddd1318ce8c0`. The source/test revision immediately before this docs-only update, `bab77c200b667fe9980ade98d9bcf897b6ed18dd`, passed the public exact-head test run [47199700017](https://github.com/conz20/Brightdesk-Assets/actions/runs/47199700017): 18/18 focused Project #4 monitor tests and 249/249 full AI Node tests using Node.js 26.14.0. The new support request JSON now pins the c0d... head for both Linux and macOS so the documentation-only candidate can be independently rechecked. No new exact-head result is claimed until that run completes.