# Brightdesk Security Policy

**Repository:** Brightdesk Pages  
**Owner model:** Owner-controlled; repository access is granted only with explicit owner approval.

## Supported versions

The 0.1.0 release is in preparation. Until a stable release is published, security fixes are assessed against the default `main` development branch and the exact affected commit. After publication, supported releases must be listed here.

## Reporting a vulnerability

Do not publish vulnerability details, exploit steps, credentials, private data or unreleased security information in public issues, pull requests, discussions or commits.

- **Public repositories:** Use GitHub's **Security → Report a vulnerability** option only when it is visible and enabled for this repository. A `SECURITY.md` file alone does not enable private vulnerability reporting.
- **If private reporting is unavailable:** Request a private reporting route without including technical details, reproduction steps, exploit code, secrets or sensitive material.
- **Private repositories:** Use an owner-approved private channel. Do not copy private source, customer content or build output to an unapproved external service.

No bug bounty or fixed response-time commitment is offered. Use synthetic data and include only the affected component, version or commit, potential impact and minimum reproduction information needed to investigate. Never attach customer files, personal information, credentials, tokens, signing keys or recovery codes.

## Scope and privacy

This policy covers source code, dependencies, build and release workflows, installers, update and download paths, local data handling, repository configuration and distributed packages.

Brightdesk products are intended to remain local-first. Security changes must not silently introduce telemetry, advertising, analytics, cloud synchronisation, remote AI processing or customer-content uploads.

## Response and handling

- Treat reports as confidential and share details only with people explicitly approved by the project owner.
- Preserve only the minimum non-sensitive evidence needed to investigate and reproduce the issue.
- Revoke or rotate any credential that may have been exposed; removing it from a later commit is not sufficient.
- Review affected dependencies, workflows and release artefacts where applicable.
- Record the affected component, fix commit and verification without retaining unnecessary sensitive material.
- Coordinate public disclosure after the issue and fix have been assessed.

## Repository access

A report, issue, pull request, fork or contribution does not grant repository access. Collaboration permissions remain repository-specific and require explicit owner approval. CODEOWNERS requests review but does not enforce it unless the applicable GitHub branch rule requires code-owner review.

## Release security

Official Brightdesk packages must pass the applicable release gates for tests, licence review, dependency review, checksums and provenance, plus signature verification where signing is enabled. A checksum is not a digital signature. Do not describe signing or customer-side verification as active until signed releases and verification steps have actually been implemented and tested.


Private product validation currently requires the selected product's `engines.node` field to declare exactly Node.js **26.14.0**, installs that value, and verifies that the active runtime matches before tests or packaging. The shared runner accepts the exact three-part version declared by the manifest; the portfolio-wide gate is the workflow's current `26.14.0` requirement. The Pages controller itself is pinned independently to Node.js 26.14.0 and must not override a product's runtime pin.

The exact-head private product matrix runs only on an owner-only push to `main` with `[validate-exact-head-private-prs]` in the commit title, after the owner-approved request has been merged. A request-file pull request does not run private product checks before approval. Workflow maintenance and README-only changes must not start unrelated product validation matrices.

The separate Brightdesk-Archives recovery workflow must wait until after the six-hour mirror window, compare live Archive refs with the cloned and restored ref set, and refuse to publish a recovery point if refs move or cannot be rechecked. This controller remains inactive until the owner has configured its dedicated credentials and enable variable.

The private product CI diagnostic reporter writes only bounded, sanitised failing test names to a dedicated issue in the same private product repository. Its short-lived GitHub App token requests Issues: write only and is scoped to that single repository. It must never request Pull requests: write or publish raw logs, assertions, source contents, local paths, URLs, credentials or stack traces.
