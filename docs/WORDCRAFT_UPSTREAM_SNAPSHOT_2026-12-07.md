# WordCraft upstream snapshot and Brightdesk Pages continuation

**Assessment date:** 7 December 2026 (Australia/Sydney)  
**Purpose:** Refresh the WordCraft research reference and record the exact Brightdesk Pages continuation point.  
**Scope:** Public source/documentation review and read-only review of upstream WordCraft. Brightdesk Pages changes are tracked in the linked Pages pull requests.

## 1. Current WordCraft upstream snapshot

Repository: [storytold/wordcraft](https://github.com/storytold/wordcraft)

- The current `main` reference checked for this assessment is commit [`71860561986104aed094e1208326d4b4c2edb744`](https://github.com/storytold/wordcraft/commit/71860561986104aed094e1208326d4b4c2edb744), dated 6 December 2026 UTC.
- The latest stable release listed is [`v0.20.1`](https://github.com/storytold/wordcraft/releases/tag/v0.20.1), published 4 December 2026 UTC. The newer `v0.20.1-nightly.20261205...` entry is a prerelease and must not be described as stable.
- The upstream README continues to label WordCraft **alpha**. The README, roadmap and parity documents are useful descriptions of the project, not proof that every listed capability is production-ready.
- The upstream parity report is dated 28 November 2026 and the gap register's latest update is dated 27 November 2026. They have not been re-measured against the 7 December source snapshot.
- The README and parity report also show different command/readiness figures. Do not repeat these as current measured facts until the maintainers reconcile the counts and date the measurement.
- The upstream gap register explicitly identifies the absence of a legally usable real-world DOCX corpus and page-by-page comparison with Word as an outstanding fidelity gap. Synthetic tests and a large feature catalogue do not replace this evidence.

Useful live references:
- [WordCraft README and UI tour](https://github.com/storytold/wordcraft#-a-tour)
- [WordCraft roadmap](https://github.com/storytold/wordcraft/blob/main/ROADMAP.md)
- [WordCraft target-app parity report](https://github.com/storytold/wordcraft/blob/main/docs/target-app-parity.md)
- [WordCraft gap register](https://github.com/storytold/wordcraft/blob/main/docs/gaps.md)
- [WordCraft architecture](https://github.com/storytold/wordcraft/blob/main/docs/architecture.md)
- [WordCraft agent and contribution rules](https://github.com/storytold/wordcraft/blob/main/AGENTS.md)
- [Craft clean-room standard](https://github.com/storytold/craft-contrib/blob/main/standards/clean-room.md)

## 2. What Brightdesk should learn — and what it must not copy

Microsoft Word desktop remains the primary feature and workflow benchmark. WordCraft is the supporting reference for document editing concepts, command-driven workflows, OOXML/package handling, local automation boundaries and the breadth of a modern desktop word processor. Craft Wiki remains the user-help reference for explaining workflows, language packs, recovery, installation and troubleshooting.

WordCraft is not a drop-in component for Brightdesk Pages. WordCraft is a Rust-native application built around egui/eframe with desktop, CLI and WebAssembly targets. Brightdesk Pages is an Electron desktop product. Reusing WordCraft's engine would be a separate architecture and dependency decision, not a simple integration.

Use observed behaviour and public format specifications only. Do not copy WordCraft or ArtCraft code, logos, screenshots, artwork, fonts, distinctive wording or other assets. The Craft clean-room standard expressly restricts source/asset reuse. Recreate useful interaction principles with original Brightdesk naming, artwork, colours, typography and implementation.

Do not add a ribbon tab, button or feature merely because WordCraft has one. A Pages command is ready to appear as working only when it has a real implementation, an honest enabled/disabled state, keyboard access, persistence and tests.

## 3. Brightdesk Pages baseline — what is actually on main

The Pages main branch checked for this handoff is [`c437f59f517570edf0c9552e65ee5f54dfaf903a`](https://github.com/conz20/Brightdesk-Pages/commit/c437f59f517570edf0c9552e65ee5f54dfaf903a).

Main contains the initial loss-aware DOCX foundation: bounded package inspection, an OPC inventory and relationship checks, a retained source package, a read-only WordprocessingML source model, strict paragraph mapping and a restricted copy-on-write text-edit/export path. The supported edit path is deliberately narrow. It must not be described as full DOCX round-trip parity or general editing of tables, lists, sections, graphics, comments, revisions, fields or other complex structures.

Main also contains the first UI slices documented in [the parity plan](WORDCRAFT_PARITY_PLAN.md): local recovery for the active Pages document, outline navigation, literal Find & Replace, page-size/ruler foundations, block-level multi-page flow, initial design presets, a linked table of contents, dark application chrome and local Read Aloud.

The boundaries remain important:
- Long paragraphs and tables are not yet split and paginated with full Word fidelity.
- The DOCX implementation does not yet provide full structural editing or a real-world interoperability corpus.
- Live Electron visual review and native Windows/macOS/Linux acceptance are not proven by unit tests.
- Recovery still needs multi-document and crash/relaunch acceptance.
- The broader Word parity matrix remains a requirements register, not a completion checklist.

## 4. Current open Pages work and blockers

The following status was checked against the live pull requests and exact-head workflow runs during this assessment.

| Work | Current status | What remains |
|---|---|---|
| [#184 — familiar workspace specification](https://github.com/conz20/Brightdesk-Pages/pull/184) | Open documentation PR; README, archive and Pages workflow checks passed | Review and integrate the design specification; it does not implement the full shell |
| [#185 — Quick Access and accessible ribbon](https://github.com/conz20/Brightdesk-Pages/pull/185) | Open, not merged; exact-head hosted checks passed | Live Electron keyboard/focus/screen-reader review and native platform acceptance |
| [#186 — File/backstage workspace](https://github.com/conz20/Brightdesk-Pages/pull/186) | Open draft; hosted checks passed, but GitHub currently marks the PR merge state dirty | Its target branch is behind the current #185 head: the PR base snapshot is `deb5fe560dad477f10c6d6d401ecdf5a35dc976e`, while #185 is at `74875e9b0f838bc45d190b8c7f9650a57711dfb5`. Rebase/reconcile and rerun exact-head checks after #185 is integrated |
| [#187–#191 — Home formatting, command search, status bar, Styles pane and custom-style model](https://github.com/conz20/Brightdesk-Pages/pulls) | Open stacked drafts; their hosted README/archive checks passed and their recorded test suites passed, with some cancelled/retried runs | Integrate in dependency order; revalidate the resulting head and perform live UI/accessibility review |
| [#192 — alternate custom Styles editor branch](https://github.com/conz20/Brightdesk-Pages/pull/192) | Open draft from main; exact-head desktop test workflow failed | Four tests fail around custom-style persistence, DOCX loss warnings, warning handoff and Styles-pane refresh. Do not merge this broad alternate branch without fixing and retesting it |
| [#193–#196 — custom Styles manager, keep-with-next pagination and Format Painter](https://github.com/conz20/Brightdesk-Pages/pulls) | Open stacked drafts; exact-head hosted checks passed | Review the implementation, keep the stack in order, verify undo/redo and visual behaviour, and complete native platform/accessibility acceptance |
| [#197 — Electron 45.6.1 update](https://github.com/conz20/Brightdesk-Pages/pull/197) | Open Dependabot PR; current stable Electron 45.6.1 is the correct target. Its exact-head checks failed because the stable-toolchain test still expected 45.6.0 and README freshness failed | Companion [#198](https://github.com/conz20/Brightdesk-Pages/pull/198) updates the test expectation and README/docs on top of the Dependabot branch; its full exact-head CI is still pending |

The PR descriptions' test counts are historical evidence for those exact heads. Any rebase, conflict resolution or new commit requires fresh exact-head validation. Green hosted unit checks do not equal native installation, runtime visual or screen-reader acceptance.

## 5. Recommended continuation order

1. **Finish the Electron baseline correction.** Wait for companion PR #198's full exact-head workflow results. Keep Node.js 26.14.0 and electron-builder 26.18.1 aligned; Electron 45.6.1 bundles Node.js 24.23.0.
2. **Integrate the shell foundation deliberately.** Review #185 first. Then repair/rebase #186 against the current #185 head; do not accept its current dirty merge state.
3. **Continue the tested UI stack in order.** Review #187, #188, #189, #190 and #191 as a dependency chain. Recheck their combined diff and exact-head tests after integration.
4. **Resolve the custom-style branch choice.** Compare #192's unique changes with the narrower #191 → #193 route. The current #192 test failures must be resolved; do not merge both alternatives blindly.
5. **Review #193 → #196 as one dependent sequence.** Confirm style persistence, pagination grouping, Format Painter selection/undo behaviour and error states. Keep all draft PRs unmerged until their review requirements are met.
6. **Complete actual desktop evidence.** Capture the real Electron workspace and inspect Home, File, Review, References, Design, Layout and Dark states. Verify keyboard focus, screen-reader names/states, responsive overflow and reduced motion. Use GitHub-hosted builds where feasible; do not introduce a permanent self-hosted Mac runner dependency.
7. **Return to the product-level parity gaps.** Prioritise a legally usable DOCX fixture corpus and open/edit/save/reopen evidence, true paragraph/table pagination, section layout, tables, headers/footers, review markup and references. Then progress proofing, multi-document recovery, print, accessibility and the offline dictation proof of concept.

## 6. Completion rules

The assessment is not complete just because a guide was read, a toolbar button exists or a test suite passes. For each capability, record separately:
- implemented on main;
- present only on an open PR;
- automated tests passed at an exact commit;
- visually inspected in the running Electron product;
- accepted on Windows, macOS and Linux;
- interoperable through open/edit/save/reopen DOCX fixtures.

Do not claim full Word compatibility, complete DOCX fidelity, offline dictation or cross-platform acceptance until the matching evidence exists. Preserve the existing ten-product Brightdesk scope and all local-first, privacy, no-telemetry, no-cloud-document and release-approval rules.
