# Brightdesk Pages — maintainer operations

This guide contains engineering and repository-maintenance procedures for Brightdesk Pages maintainers. It is not part of the customer-facing product overview. Keep the root README focused on the Pages application and its verified user-facing scope.

### Repository-owner context for private checks

The private maintenance and Brightdesk-AI validation workflows derive the GitHub owner from the current repository context rather than embedding an account name in workflow configuration. Private project checkouts remain limited to the selected repository and use the existing short-lived Contents: read-only token. Targeted manual runs still validate only the selected project's exact branch, tag or commit on the GitHub-hosted Linux runner; they do not publish installers or expose private test output.

The portfolio archive workflow validates its Bash scripts and local tests on pull requests; the actual mirror runs only on the protected `main` branch after the owner enables the dedicated backup secrets and variables.

## Private maintenance checks

The Brightdesk-Pages maintenance controller checks each approved private project from its default `main` branch during scheduled, push and pull-request validation. For a manual run, the owner can choose one approved private project or all projects and provide that project's exact branch, tag or commit ref. A targeted manual run filters the Linux test matrix to that one project, skips the separate shared-foundation checks and does not start installer builds; selecting all projects retains the full maintenance behaviour. It uses short-lived, repository-scoped Contents: read-only tokens. The Pages controller itself uses Node.js 26.14.0; each private product job reads that product's exact `engines.node` value and installs it before invoking the shared checker, which fails closed if the installed runtime does not match. The Suite's combined Node.js and Vitest test command is run in two parts so the TAP reporter option is passed only to Node's test runner, not to Vitest. For failed Suite tests, a separate Issues-only token can post bounded failing-test names to the private Suite maintenance issue. One-time Suite installer checks build Windows, macOS and Linux packages, verify expected files and SHA-256 checksums, then perform temporary native install, startup and uninstall checks. The launch check sets `BRIGHTDESK_STARTUP_SMOKE_TEST=1`; the installed desktop runtime validates its packaged version, protected terms and default language resources, loads its actual hidden main window, checks the required navigation panels, and exits with a result code. Launch checks fail if the process exits unsuccessfully or exceeds the platform timeout. For installer failures, a separate Suite-only Issues token can post only the platform, approved failed stage, exit code and allow-listed diagnostic details to the private issue. Raw logs, source files, file paths, stack traces, credentials and installer binaries are not published in this repository; build files remain on ephemeral runners.

The exact-head private product PR validation workflow runs on GitHub-hosted Ubuntu. Its request file pins each selected PR's head SHA and base SHA; it verifies exact checkout, base ancestry and README freshness, then runs the private tests, licence checks and release preflight using a short-lived Contents: read-only token restricted to that repository. Raw private logs are not published. A request-file pull request is not used to run private product tests. The exact-head matrix runs only after the owner merges the approved request to `main` with a commit title containing `[validate-exact-head-private-prs]`; workflow maintenance and README-only changes use their dedicated checks and do not start unrelated product matrices. The committed request is being refreshed to 11 currently open priority PRs: Lists #29 and #7, Notes #39, Sheets #52, Forms #48, Database #48, Decks #52, Lists #28, Planner #27, To Do #25 and Notes #45. The batch covers official Brightdesk dictionary packs, GitHub-hosted CI, Linux installer artifact-name verification and Node.js 26.14.0 LTS upgrades. Each item is pinned to its exact PR head/base SHA and a dedicated private diagnostics issue in the same product repository. The push trigger uses the request file from the exact main commit and does not run builds or publish anything. Each entry is pinned to its reviewed PR head and base SHA; the job checks the exact head has not moved, applies the README freshness rule and runs the existing private test, lockfile, licence and release-preflight checks on a GitHub-hosted Linux runner. It uses one short-lived Contents: read-only token per repository, keeps raw test logs on the temporary runner, and does not build or publish installers. The currently approved head snapshot was reconciled on 29 November 2026. Refresh the pinned matrix in the workflow and tests before using it after any listed PR head changes.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals.


## Shared local storage foundation

This product vendors the browser-compatible JSON storage helper from [Brightdesk Common Libraries](https://github.com/conz20/Brightdesk-Common-Libs/blob/0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c/src/browser/json-storage.js). The upstream commit is `0f1bd6bc1c4d88466dea4bd35f89f69660ad7d3c`; the source Git blob is pinned to `c32eed522d283bcf24aeda25729c79f655b37497`.

The checked-in copy is loaded locally before the renderer. It is not fetched from a package registry or any remote service at runtime. Existing document keys are preserved: current documents continue to save under `brightdesk-docs-v3`, legacy `brightdesk-docs-v2` data remains readable, and setup preferences remain under `brightdesk-app-setup-v1`. Document content and settings remain on this device.

## Customer network policy

Once installed, this product uses the internet only to check for, download and install official Brightdesk updates. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Catalogue entries that are not included in this build are reference information only and cannot be downloaded in-product. Future pack discovery, download and updates must use verified official Brightdesk resources; full online/offline/hybrid pack support remains pending until packs are licensed, built and tested. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product.


## Individual product window

When opened by itself, Brightdesk Pages goes straight to its document workspace. The Suite's generic product-management view and welcome banner are removed from this window. The Pages identity and file actions remain in the top bar; the document name, editing ribbon and page canvas stay within the focused workspace.

The interface preview is design artwork showing the intended workspace arrangement. It is not a screenshot from a verified running build.


## Installer and platform verification

The product build configuration defines desktop packages for all three supported operating systems:

- **Windows:** NSIS installer (.exe).
- **macOS:** DMG, PKG and ZIP packages.
- **Linux:** AppImage and Debian package (.deb).

The private installer smoke-test scripts are shared verification tooling. Their regression tests check that a test run uses product-specific names and unique temporary locations, refuses to overwrite an existing macOS installation or package receipt, and does not remove a pre-existing Linux package. These source and regression checks are not proof that a native installer has been executed on each operating system.

The Pages maintenance controller uses GitHub-hosted runners on this public repository to check out the ten private Brightdesk projects with short-lived, repository-scoped read-only tokens. Daily checks run on hosted Linux; installer verification uses hosted Windows, macOS and Linux runners. No self-hosted runner or owner's MacBook is required, and standard hosted runners are free for public repositories.

A platform is complete only after the matching current-version artifacts and SHA-256 records are verified, followed by actual install, first launch, upgrade, repair, uninstall and user-data-preservation checks on that platform. Wine compatibility checks must not be described as native Windows certification. A passing CI run or queued native job does not prove platform acceptance. No unverified platform is described as release-ready.


## Shared local JSON storage

Pages uses the Brightdesk Common-Libs JSON storage helper from a checked-in local copy at `src/vendor/brightdesk-common-libs/json-storage.js`. The renderer loads it before `app.js`; no package registry, GitHub access or runtime network request is required. `src/vendor/brightdesk-common-libs/UPSTREAM.json` records the exact upstream revision and Git blob SHA. The consumer test verifies that provenance and the local storage contract.



## Portfolio archive backup

The `brightdesk-archive-sync.yml` workflow is the scheduled/manual controller for the private Brightdesk-Archives repository. It runs on a standard GitHub-hosted runner from this public repository, so portfolio backups do not depend on the owner's MacBook or private-repository Actions compute. It clones 13 public sources anonymously and reads the 14 private sources with a narrowly scoped, read-only credential; a separate credential can write only to Brightdesk-Archives. It verifies cloned Git objects, preserves timestamped branch/tag refs without pruning older snapshots, and checks every uploaded ref by exact name and object SHA. Pull-request validation runs only syntax and inventory tests; it never receives backup secrets or runs a mirror. The initial full backup and restore checks remain pending until the owner configures the two Actions secrets and sets `BRIGHTDESK_ARCHIVE_BACKUP_ENABLED=true`. The six-hour and manual mirror job stays disabled until that switch is enabled. The controller reconciles every six hours (four times daily) using only GitHub-hosted runners; no local machine or MacBook is required. After owner setup enables the `BRIGHTDESK_ARCHIVE_CHANGE_CHECKS_ENABLED` Actions variable, a GitHub-hosted source-ref check runs every five minutes. It compares all 27 source repositories' current branch/tag SHAs with the stable archive refs, clones and snapshots only changed repositories, and does no clone or snapshot work when nothing has changed. The six-hour full reconciliation and manual full backup remain as safety nets. Pull requests never receive backup credentials. The separate private Archive self-recovery bundle is scheduled daily at 03:17 UTC, two hours after the 01:17 UTC mirror starts; the mirror has a 90-minute timeout. Before publishing a recovery point, the workflow checks that the live Archive refs match the cloned ref set immediately after clone and again after the uploaded bundle is read back and restored. If refs change or cannot be rechecked, publication is refused. The workflow remains inactive until its owner-controlled credentials and enable variable are configured. This Git mirror does not include GitHub settings, secrets, discussions, release assets, workflow artifacts, package data, Git LFS objects, local uncommitted files or an independent off-GitHub copy.

## Repository automation

The repository bootstrap templates use pinned GitHub Actions checkout v7.0.1 and setup-node v7.1.0 actions. README freshness checks run on GitHub-hosted Ubuntu.

## Exact-head private product PR validation

Brightdesk Pages can run targeted checks for approved private product pull requests without using those private repositories' Actions runners. The owner-maintained request file at `.github/requests/brightdesk-product-pr-validation.json` lists approved project/PR pairs and exact base/head commit IDs. A pull request that updates the request file does not run private product tests before approval. The matrix runs only after the owner merges that request to `main` with a commit title containing `[validate-exact-head-private-prs]`; the push job checks out the exact pushed commit, reads the committed request file and skips fork or non-owner runs. Each job uses a short-lived, repository-scoped **Contents: read-only** token, verifies the exact checked-out commit and base ancestry, checks README freshness, reads each product's exact `engines.node` pin and installs that runtime, then runs tests, third-party licence validation and release preflight. Raw private source logs and build output stay on the temporary runner; no private source or test artefacts are published, and no installer is built or release published by this validation workflow.

The current 11-entry request is labelled `currently-open-product-security-runner-installer-and-node-prs-2026-11-29`. It includes Lists #29 and #7; Notes #39; Sheets #52; Forms #48; Database #48; Decks #52; and current Node.js 26.14.0 LTS upgrade PRs Lists #28, Planner #27, To Do #25 and Notes #45. The request records the exact live head SHA, base SHA and private diagnostics issue number for every entry. Closed or already-merged PRs are excluded.


## Private PR test diagnostics

When a private product PR fails its automated tests in the public exact-head validation workflow, the controller keeps the raw TAP log only on the temporary GitHub-hosted runner. It extracts failing test names, redacts absolute paths and URLs, and updates one marked diagnostic comment in the matching product's dedicated **private CI diagnostics issue** using a short-lived GitHub App token with **Issues: write** permission for that one product repository only. The issue is inside the private product repository and is not visible from the public Pages repository. The token never requests Pull requests: write. Assertion details, source text, stack traces, raw logs and artifacts are not published to this public Pages repository. If the repository-scoped Issues permission is unavailable, the diagnostic step is best-effort and the test job remains failed without exposing its output.


## Private exact-head product PR validation

The owner-maintained request at `.github/requests/brightdesk-product-pr-validation.json` pins selected private product pull requests by exact head and base commit SHA. The GitHub-hosted controller uses a short-lived, repository-scoped read-only token to verify those commits, README freshness, tests, licence notices and release preflight. When automated tests fail, it can write only sanitized failing test names to a dedicated private CI diagnostics issue using a short-lived, repository-scoped Issues: write-only token. Raw TAP logs, assertions, stack traces, source files, paths, URLs and artifacts remain on the temporary hosted runner and are not published here. The request file and this README must be updated together whenever the validation batch changes.

## Exact-head private support PR validation

Brightdesk Pages validates approved supporting-repository PRs on public GitHub-hosted runners. The owner-controlled request pins each private repository's exact PR head and base commit. A short-lived **Contents: read-only** token is scoped to one private repository at a time. The workflow verifies exact checkout and base ancestry, checks README freshness, and runs the project's approved tests on the matching platform.

The workflow reads each source repository's own Node.js `engines.node` value and, for Rust repositories, its exact `rust-toolchain.toml` channel. The self-hosted-runner check only applies to workflow files changed by the PR; an unchanged legacy self-hosted workflow does not block a documentation-only change. Brightdesk-AI's whole-portfolio audit is not run through a single-repository read-only token: it is reported as not run unless the separate broad read-only credential is present.

Printing is checked on both macOS and Windows; native Rust, Core Text and audio-related checks use GitHub-hosted platform runners. Raw private logs and detailed command output stay on the temporary runner; public summaries contain only repository, platform, pass/fail and failed stage. No private source, logs, artifacts or releases are published, and no private repository write access is requested.

## Exact-head support repository validation

The support validation controller reads a reviewed pull request's exact current head and base SHA, checks ancestry and README freshness, and runs the selected repository's checks on the matching GitHub-hosted platform runner. A short-lived GitHub App token is scoped to the single selected repository with Contents: read. Raw command output remains on the temporary runner; only status and failed stage are reported. The controller selects the Node.js runtime from the source repository's exact `engines.node` declaration (Brightdesk-Engine uses the Node.js version pinned by its Engine quality workflow) and selects the Rust toolchain from the source repository's `rust-toolchain.toml`. It checks for newly added self-hosted runner declarations only in workflow files changed by the reviewed PR; an unchanged legacy workflow does not invalidate an otherwise documentation-only change. A whole-portfolio AI ecosystem audit is not run through this single-repository token; it requires its separate broad read-only credential and is explicitly reported as not run when unavailable.

### Validation batch — 8 December 2026

The current support-validation request contains **15 platform jobs across 13 supporting repositories**: Brightdesk-AI #39 (Linux and macOS), Brightdesk-Fonts #8, Brightdesk-Localization #14, Brightdesk-Engine #14, Brightdesk-Common-Libs #9, Brightdesk-Common-Actions #9, Brightdesk-Developer-Tools #11, Brightdesk-Release-Tools #6, Brightdesk-Services #7, Brightdesk-Type-Preview #7, Brightdesk-Printing #5 (macOS and Windows), Brightdesk-Voice #33, and Brightdesk-Resource-Delivery #1 (Linux). The Localization row now targets its separate Node.js 26.14.0 alignment PR #14 instead of the older Node.js 26.13.1 PR #11. Resource Delivery PR #1 is pinned to head `e8f7ed194d0a458f7656ff86ac9989ffd5a031f5` and base `a01e62e450f72ba02033ba1e52db21f77f845740`; its command is the package's exact-runtime, syntax and security suite, `npm run verify`. The separate public Brightdesk Assets workflow also ran that exact commit on GitHub-hosted Ubuntu 24.04, Windows Server 2025 and macOS 26 (Apple Silicon), with all three jobs passing. This validates the current suite on those runners; full platform filesystem/recovery qualification and product integration remain outstanding. Brightdesk-AI #39 remains pinned to head `e97bc201fba07250d88a49459af4c7ae7ba7025e` and base `3ce481efd01a37fc67b288074683ddd1318ce8c0`, with Node.js 26.14.0 and Rust 1.100.1. The controller uses one short-lived Contents: read token per private repository, verifies the exact head and base ancestry, and keeps raw logs on the temporary GitHub-hosted runner. The Resource Delivery addition is validation-only; it does not add a runtime dependency to products or enable customer resource downloads. The support matrix still runs only after the owner merges the approved request to Pages `main` with `[validate-support-policy-prs]` in the commit title. Refresh all pinned SHAs before every run; stale or closed PRs must not be included.

The request change itself does **not** run private source tests. The controller is deliberately owner-merge gated: only after an owner-approved push to Pages `main` with a commit title containing `[validate-support-policy-prs]` does it run the 13-job matrix. This keeps unreviewed request changes from triggering private source execution. Each target receives a short-lived Contents: read token limited to that one repository. Raw source logs stay on the temporary GitHub-hosted runner. The AI job skips the cross-repository portfolio audit because that requires a separate broad read credential; it still runs AI unit tests, Rust formatting/Clippy/tests and native Node-API build.


### Support validation regression coverage

The support validation regression tests require two behaviours: dependency-free Node repositories may be checked without a lockfile, but a package that declares dependencies must have its lockfile before installation; and changed workflow files are collected with a Bash array, avoiding command-substitution parsing errors on Linux, macOS and Windows Git Bash. Runner rejection applies only to newly added self-hosted `runs-on` lines in the PR's changed workflow files.


### Empty-workflow and release-tool validation safeguards

Changed-workflow inspection iterates over the changed-file list directly and must be safe when the list is empty. Do not expand an empty Bash array under `set -u` on macOS; use a simple read loop and apply the runner check only to paths under `.github/workflows/`. Brightdesk-Release-Tools exposes an audit CLI that requires a manifest path and artifact directory. The support validator runs its fixture-based regression suite with `npm test`; it must not invoke that CLI without arguments or invent release artifacts.

### Printing Windows build verification update

Brightdesk-Printing PR #5 now includes a regression test requiring the native Windows helper build script to locate the installed Visual Studio C++ toolchain via vswhere and initialise the Visual Studio developer environment itself. The exact PR head is bca771906b1a941cb525931025455959c7f2b48b. Validate both macOS and Windows against that same head before treating the support change as verified.

### Printing Windows toolchain bootstrap

Brightdesk-Printing PR #5 currently tests exact head `a9417acf83f297aab9dcd9ab415571b74172f823` on both macOS and Windows. The Windows helper build discovers the installed Visual Studio C++ toolchain with `vswhere`, starts `VsDevCmd.bat` for x64 and imports its environment into the PowerShell process before invoking `cl.exe`. This removes the requirement to start an interactive Developer PowerShell but does not bypass or skip the native C++ compilation.
