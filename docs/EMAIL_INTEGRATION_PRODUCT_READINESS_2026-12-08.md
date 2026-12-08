# Brightdesk Email integration readiness — 8 December 2026

## Purpose

Record a source-backed integration map for the fixed ten Brightdesk customer products. The shared Email presentation layer is validated and Pages has a working local default-mail draft handoff. The remaining nine products have not yet had an Email UI or mail IPC added. This audit prevents copying Pages changes blindly into applications with different Electron main-process services.

## Current shared foundations

- [Brightdesk-Design-System PR #27](https://github.com/conz20/Brightdesk-Design-System/pull/27) contains the framework-neutral Email composer and batch-review presentation layer. Tested snapshot: `0d238c4645876450d30c942fbbbaa894455242dd`; GitHub-hosted run [47975985269](https://github.com/conz20/Brightdesk-Design-System/actions/runs/47975985269): **53 passed, 0 failed, 0 skipped**.
- [Brightdesk Pages PR #248](https://github.com/conz20/Brightdesk-Pages/pull/248) contains the first complete product integration: local composer, safe bounded `mailto:` builder, sender-validated main-process IPC, narrow preload API and explicit preview/confirmation before opening the OS default mail application.
- Pages exact-head run [47981289463](https://github.com/conz20/Brightdesk-Pages/actions/runs/47981289463), head `b6c4e4f4f1141e33181d73bb84ef2f27bd3da90d`: **561 tests total, 559 passed, 0 failed, 2 skipped**. Dependency installation and licence verification passed. The same workflow built and verified Windows, macOS and Linux standalone installer formats, then inspected each packaged Electron ASAR and verified the 11 required Email/app files and pinned component/style hashes. The hash comparison is stable for LF and Windows CRLF checkouts. SHA-256 manifests were generated; no release was published. README freshness [run 47981289465](https://github.com/conz20/Brightdesk-Pages/actions/runs/47981289465) passed.
- [Common-Libs PR #18](https://github.com/conz20/Brightdesk-Common-Libs/pull/18) remains the proposed provider-neutral contract. Its current private-repository CI is unverified: GitHub repeatedly ended jobs before runner allocation (`runner_id: 0`, no steps).
- [Engine ADR PR #19](https://github.com/conz20/Brightdesk-Engine/pull/19) proposes the single trusted provider runtime location but remains documentation-only and pending review. Its private-repository CI also ends before runner allocation.

## Product source audit

All nine remaining repositories were inspected on their `main` branches on 8 December 2026. Each has an Electron entry point at `src/main.js`, a context-isolated `src/preload.js`, an app-specific `brightdeskAppId` in `package.json`, and a document bar containing `#doc-title` in `src/index.html`. Each current HTML entry loads `app.js`. No Email- or Mail-specific element ID was found in these nine `src/index.html` files.

| Product | Repository visibility | `brightdeskAppId` | Main-process source group | Preload source group | Email UI |
|---|---|---|---|---|---|
| Pages | Public | `pages` | Pages PR #248 integration | Pages PR #248 narrow mail bridge | Implemented in draft PR #248 |
| Sheets | Public | `sheets` | Shared baseline A | Shared baseline A | Not present |
| Decks | Public | `slides` | Shared baseline A | Shared baseline A | Not present |
| Notes | Private | `notes` | Shared baseline A | Shared baseline A | Not present |
| Database | Public | `database` | Shared baseline A | Shared baseline A | Not present |
| Forms | Public | `forms` | Shared baseline A | Shared baseline A | Not present |
| Lists | Private | `lists` | Native-engine extension B | Native-engine preload B | Not present |
| Planner | Public | `planner` | Native-engine extension C | Native-engine preload C | Not present |
| To Do | Public | `todo` | Native-engine extension C | Native-engine preload C | Not present |
| Workspace | Public | `loop` | Native-engine extension C | Native-engine preload C | Not present |

### Source identity evidence

**Shared baseline A**
- [Sheets `src/main.js`](https://github.com/conz20/Brightdesk-Sheets/blob/main/src/main.js), [Decks `src/main.js`](https://github.com/conz20/Brightdesk-Decks/blob/main/src/main.js), [Notes `src/main.js`](https://github.com/conz20/Brightdesk-Notes/blob/main/src/main.js), [Database `src/main.js`](https://github.com/conz20/Brightdesk-Database/blob/main/src/main.js), and [Forms `src/main.js`](https://github.com/conz20/Brightdesk-Forms/blob/main/src/main.js) returned the same Git blob SHA: `735dc0694dace18025c2ac075bcd9ddbee6a91e7`.
- The same five repositories' `src/preload.js` files returned blob SHA `f7f9495135abdd55656bf9e28596cce1fa541de1`.
- This group already has a shared `senderIsMain(event)` guard and the standard file/project/update handlers. Its main-process import does not currently include Electron's `shell` module.

**Native-engine extension B — Lists**
- [Lists `src/main.js`](https://github.com/conz20/Brightdesk-Lists/blob/main/src/main.js) blob SHA: `ca225e96a568bb66b1f5d4f15cde8ceda526fe08`.
- [Lists `src/preload.js`](https://github.com/conz20/Brightdesk-Lists/blob/main/src/preload.js) blob SHA: `b6fccda508c27e6843f8719409cd23ea0c14e6b4`.
- Lists includes native-engine IPC methods and already imports Electron's `shell`. Any mail bridge must retain existing IPC and add a single allow-listed method; it must not replace the existing shell usage or expose a generic renderer URL opener.

**Native-engine extension C — Planner, To Do and Workspace**
- [Planner `src/main.js`](https://github.com/conz20/Brightdesk-Planner/blob/main/src/main.js) blob SHA: `6e2bd5f9a27e8f54b52fbf87a9db01d3ebe91ed6`.
- [To Do `src/main.js`](https://github.com/conz20/Brightdesk-To-Do/blob/main/src/main.js) blob SHA: `ddea3a95168d87db51403fe5b42a7b35676b62df`.
- [Workspace `src/main.js`](https://github.com/conz20/Brightdesk-Workspace/blob/main/src/main.js) blob SHA: `3a21193de52361567d4279bc042fdc577c1ecc63`.
- These three repositories share preload blob SHA `79ad2582dc21a393fee89b0cb0c69f0440a85037`.
- Their main processes already contain selected-product identification, the main-window sender guard and additional native-engine IPC handlers. A mail integration must preserve those handlers and their validation.

### Common UI insertion point

All nine inspected product HTML files contain the same document-bar markup with `#doc-title` and a local-storage indicator, followed by the shared ribbon and editor/app shell. This is a consistent place for an Email action. However, the current composer in Pages is not automatically enabled in another product simply by copying the button: the product's own preload and trusted main-process bridge must also be reviewed and tested.

## Recommended integration sequence

1. Complete review of the canonical Common-Libs contract and the Engine ADR/runtime boundary. Do not duplicate provider authentication, credentials, transport, retry behaviour or delivery state across product repositories.
2. Keep the reusable composer as locally vendored Design-System source with the exact tested upstream commit and blob hashes recorded in each product's vendor manifest. Do not use a package registry, CDN or runtime download.
3. Introduce one narrow, sender-validated, product-authorised default-mail bridge for the no-provider fallback. It must accept only a validated `mailto:` payload and must not expose arbitrary URL opening to the renderer.
4. Port the first integration to the shared-baseline group (Sheets, Decks, Notes, Database and Forms) using a single reviewed patch pattern, then separately adapt Lists and the Planner/To Do/Workspace native-engine groups while preserving their existing IPC handlers.
5. For every product, run its complete locked dependency install, licence verification, full test suite and non-publishing Windows/macOS/Linux installer build and verifier. Add product-specific tests for the app ID guard, preload API, default-mail URI bounds, preview/confirmation, update-only network policy and vendor source hashes.
6. Keep every product change in its own draft PR until exact-head hosted checks pass. No PR is merged and no release is published as part of this integration sequence.

## Boundaries that remain

The Pages handoff is a draft in the user's default mail application, not provider-based sending. The current document is not attached; users export a copy and attach it themselves in their mail app. No Brightdesk mailbox/account is created. No inbox, contacts or calendar data is read. Provider authentication, direct sending, actual attachment-file handling and Mail Merge remain blocked on the approved shared contract and trusted runtime, including their cross-platform credential-vault security and end-to-end tests.
