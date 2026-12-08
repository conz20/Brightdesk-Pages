# Brightdesk Pages — local Office Suite integration contracts

**Status:** Design and acceptance specification, 7 December 2026. This document defines the Pages-side contract requirements; it does not claim that the shared transport, adapters or product integrations are implemented.
**Owner:** Brightdesk Pages
**Related:** [Product experience blueprint](PAGES_PRODUCT_EXPERIENCE_BLUEPRINT.md), [Feature completeness catalogue](PAGES_FEATURE_COMPLETENESS_CATALOG.md), [Brightdesk Suite integration map](https://github.com/conz20/Brightdesk-suite/blob/main/docs/REFERENCE_PRODUCT_INTEGRATION_MAP.md), [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md), [umbrella issue #200](https://github.com/conz20/Brightdesk-Pages/issues/200).

## 1. Purpose and product boundary

Brightdesk Pages must feel like a complete desktop word processor first. Integrations are available from familiar document workflows (Insert, Mailings, File and contextual object tools); they must not turn Pages into a product launcher or make users understand internal service names.

The ten approved Brightdesk products remain: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace. This specification covers Pages' use of the other nine products. Product names, file ownership, icons, artwork, layout and wording remain Brightdesk-original.

Each source product owns its data and authoritative editing experience. Pages may receive a user-selected snapshot, a supported embedded object, or an explicitly created local link. Pages must never silently edit another product's records, impersonate its UI, or require that product to be installed for ordinary document editing.

The Suite's shared visual standard says each product opens as its own top-level application window and process. A Pages integration must respect that boundary: launch or focus the owning product when the user chooses **Open in source**; do not embed its renderer, replace the Pages window, or silently swap the active product.

## 2. Contract principles

1. **Local only.** Transfer and resolve data on the device. No cloud endpoint, remote document service, account, upload, telemetry or background sync.
2. **User initiated.** The user selects the source, object, fields and insertion mode. No scanning every installed product or importing every record automatically.
3. **Versioned and capability checked.** A source advertises only the object types and operations it actually supports. Pages checks compatibility before showing an enabled action.
4. **Source ownership is preserved.** A copied snapshot becomes Pages content. A linked object remains owned by its source product and is updated only by an explicit user action.
5. **Optional dependencies.** An absent, older or unready product does not prevent Pages from opening, editing or saving ordinary documents.
6. **Loss is visible.** Unsupported objects or properties must be previewed and explained before import, conversion, unlink or export. Never silently discard source content.
7. **No unsafe execution.** Interchange payloads are data, not code. Never execute macros, scripts, embedded applications, external relationships or active content.
8. **Accessible by default.** Every picker, preview, field map, status and error must work with keyboard navigation and supported screen readers.

## 3. Contract layers and proposed payload

The integration should be implemented as a Pages-owned adapter over a shared Brightdesk contract, not as direct renderer-to-renderer calls. The exact IPC/file transport is deliberately **not selected by this document**: the current Common-Libs API reviewed for this assessment exposes local JSON storage helpers, not a cross-product capability broker. Before implementation, the relevant shared-foundation owner must document the transport, trust boundary, process identity, sender validation, lifecycle and platform behaviour in a separate reviewed design decision. Do not invent a custom protocol inside the Pages renderer.

The logical contract has four layers:

- **Capability description:** source product ID, contract major/minor version, supported object types, permitted operations, available representations, declared size limits and whether it supports snapshots, links, refresh or selected-field reads.
- **Source reference:** source product ID, object type, opaque stable object ID, source revision/token and user-facing display name. This is not a local filesystem path.
- **Interchange envelope:** schema identifier and version, request/correlation ID, operation, source reference, representation media type, payload, payload byte length and integrity digest.
- **Local resolver state:** a separate application-local mapping used to resolve an explicitly linked source on this device. It must not be confused with the portable document payload.

Illustrative logical envelope (field names are a proposal for the shared-contract review, not an implemented API):

~~~json
{
  "schema": "brightdesk.local-object",
  "schemaVersion": "1.0",
  "operation": "preview-export",
  "requestId": "opaque-request-id",
  "source": {
    "productId": "sheets",
    "objectType": "chart",
    "objectId": "opaque-object-id",
    "revision": "source-revision",
    "displayName": "Quarterly revenue"
  },
  "representation": {
    "mediaType": "application/vnd.brightdesk.snapshot+json",
    "byteLength": 1234,
    "sha256": "hex-digest",
    "payload": {}
  }
}
~~~

The example is illustrative only. The shared contract review must choose canonical identifiers, schema validation, maximum sizes, serialization rules and error codes before implementation. Reject malformed envelopes, unknown required versions, invalid digests, unsafe media types and over-limit payloads. Preserve unknown optional metadata only when it is safe and bounded.

### Versioning rules

- Use an explicit major/minor contract version and a separate source-product version.
- A minor revision may add optional fields or capabilities without changing existing meanings.
- A major revision is required for incompatible field semantics, operation behaviour or payload meaning.
- Pages must query capabilities instead of guessing them from product version strings.
- Unknown optional fields may be ignored safely; unknown required capabilities must disable that action with a useful explanation.
- Each supported operation has an exact schema, positive/negative fixtures and compatibility tests against the minimum supported contract version.
- Do not add a runtime dependency on all product repositories. Shared contracts belong in a shared foundation after ownership and API review.

## 4. Supported integration operations

The first contract review should define these logical operations. Names are descriptive placeholders; they are not callable APIs until implemented and published.

| Operation | Purpose | Required user-visible behaviour |
|---|---|---|
| Discover capabilities | Ask an installed source which safe object operations it supports | Show only supported actions; explain when a product is unavailable or too old |
| Choose source | Let the user choose a file, page, range, chart, record set or object | Use a native local file/object picker; show the source product and item name |
| Preview export | Render the selected content before Pages receives it | Show what will be inserted, omitted or converted |
| Export snapshot | Return a bounded, inert representation of the selected object | Include source identity, revision, format and digest |
| Insert snapshot | Insert a static/copy representation into Pages | Make it editable as Pages content only where the conversion is supported |
| Create local link | Keep an optional reference to a source object on this device | Ask before linking; show that the link is local and may not travel with the document |
| Resolve/status | Check whether a previously linked source can still be found | Show current, changed, missing, unsupported or stale state without auto-refresh |
| Refresh link | Preview and apply a source update | Show a before/after preview; apply only after confirmation |
| Break link | Replace a linked object with its last-known snapshot | Keep visible content; remove its live source dependency |
| Open in source | Open or focus the owning product at the selected object | Use the normal OS application window and preserve the Pages document state |
| Read selected fields | Provide only user-selected records/columns for a local mail merge | Show field names, filters and record count before generation |

A source product may implement only a subset. Pages must not display an active command for a capability that the provider does not advertise and pass.

## 5. Pages interface and user journeys

### 5.1 Insert from Brightdesk

Add a **Brightdesk** group to the Insert workflow, not a permanent second navigation rail. The picker should use a consistent sequence:

1. Choose a source product (only installed and compatible sources are enabled).
2. Choose the source item: file, page, range, chart, slide, note, list or supported object.
3. Preview the selection and confirm the included content.
4. Choose **Insert a copy** (the default) or **Link to source** (only when the provider supports it).
5. Confirm insertion. Pages reports success or a clear reason it could not complete.

The dialog must show the source product, object name, data date/revision where available, expected size and any unsupported content. It must not show account, cloud or sharing options.

### 5.2 Linked-object tools

When a linked Brightdesk object is selected, show a contextual **Brightdesk Object** group/tab only if the selection is genuinely linked and the provider supports the actions. It may expose:

- Source and last-known update status.
- **Open in source**.
- **Preview update** and **Update link**.
- **Change source** / relink, when safe.
- **Break link** (keep current snapshot).
- **Remove object** (with clear confirmation).

Show the source name and last-refresh time in a small status area. Do not use a green “live” indicator for a stale or unresolved source. A static inserted copy must not show link controls.

### 5.3 Mail merge source picker

Mailings > Select Recipients may offer **Brightdesk Lists**, **Brightdesk Database**, supported local CSV and supported local workbook ranges. The user must choose the source and explicitly choose fields. Provide:

- Field list with human-readable names and data types.
- Sort, filter, deduplicate and record-selection controls.
- Preview of the current record and a small sample of the selected recipient set.
- Clear record count and validation errors before generating.
- A preview of merge fields in the document, with missing-field handling.
- Generate separate local documents, print a batch, or send personalised email messages through the shared Email Delivery Service after explicit confirmation. Map the recipient email address explicitly and preview sender, recipient count, subject, message and attachments before sending.

Do not let Pages silently modify the source table or list. A mail merge run should use a stable read snapshot so records changing during generation cannot mix two revisions.

### 5.4 Shared email delivery entry points

Email is a shared capability, not an eleventh product. Each of the ten products uses the same provider-neutral local Email Delivery Service and compose/send contract. The user connects an existing sender identity directly with its provider; no Brightdesk login or Microsoft 365 integration is required. The default mail application is available as a fallback when no sender is connected.

Product-specific entry points are: Pages sends documents and supports email mail merge; Sheets sends a workbook or selected range; Decks sends a presentation; Notes sends a note/page; Database sends a selected query result; Forms sends local invitation/form content or a response summary; Lists sends selected records; Planner sends plan/task summaries; To Do sends task lists; Workspace sends selected pages or blocks. Each product owns content conversion; all products share authentication, secure credential storage, preview, confirmation, attachment validation and result reporting.

Use send-only OAuth permissions where available. Gmail uses the Gmail send API or SMTP OAuth2; personal Outlook.com uses documented Modern Authentication/OAuth2 SMTP where available; other providers require a documented secure submission method. Any valid recipient address may be a destination. Provider acceptance must not be represented as guaranteed inbox delivery. No inbox, contact, calendar or address-book access is included. No Brightdesk mail relay, cloud document store, customer-document upload or background sending is permitted. See [PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md](PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md) and [issue #241](https://github.com/conz20/Brightdesk-Pages/issues/241).

### 5.5 Local object details pane

An optional task pane may show **Source details** for the current selection: source product, source object name, snapshot/link type, last refreshed date, source status, available actions and any conversion warning. It must close independently, preserve editor focus, and never obscure the document by default.

## 6. Product-specific integration matrix

| Source product | Supported Pages workflow target | Initial safe representation | Later capability, only after tests |
|---|---|---|---|
| **Sheets** | Select a cell range, formatted table or chart; use selected ranges as a local mail-merge source | Pages table or static chart/image snapshot with source attribution | Linked table/chart with explicit refresh; embedded editable workbook only after DOCX package and security support |
| **Decks** | Select one or more slides for a report or appendix | Static slide snapshot with accessible alternative text and source label | Bounded embedded presentation or linked slide snapshot with explicit relink/update |
| **Notes** | Insert a selected note, section or block as document content or a source reference | Copied Pages content plus optional source note | Local linked note with explicit refresh and stale-state handling |
| **Database** | Select a query result and fields for a mail merge or data appendix | Read-only result snapshot; selected fields only | Repeatable local query source with explicit refresh and stable revision |
| **Forms** | Map supported local form definitions to Pages fillable content controls; insert a form summary | Reviewed field-definition preview; no response data imported automatically | Versioned form-schema import/export and local response export after Forms contract tests |
| **Lists** | Select a filtered view/columns for Mailings; insert selected rows as a table | Read-only selected-record snapshot | Explicit refresh of list-derived tables and repeatable mail-merge source |
| **Planner** | Insert chosen plan/task summaries into a status report | Static formatted summary with source labels | Linked summary with explicit refresh; no assignment or task mutation from Pages |
| **To Do** | Insert selected task lists or task summaries | Static formatted summary with completion state captured at insertion | Linked summary with explicit refresh; no task mutation from Pages |
| **Workspace** | Insert selected page/block content into a document or appendix | Copied supported blocks with clear source attribution | Linked page/block where the Workspace contract and offline resolver support it |

Initial representations are deliberately conservative. A snapshot is not the same as an editable native object. If an object is flattened to an image or text, the preview and confirmation must say so. Unsupported parts are preserved opaquely only when the DOCX package-safety layer can prove that preservation is safe; otherwise the user receives a cancel-first warning.

## 7. Copy, embed and link semantics

These three modes must never be presented as interchangeable:

- **Insert a copy (default):** Pages receives a snapshot and owns the resulting Pages content. It does not update when the source changes.
- **Embed:** a supported object is stored inside the document package and is portable with the document. Pages must identify the actual embedded format, editability boundary and size. Do not claim an editable embedded workbook, slide deck or form until package relationships, round-trip and security fixtures pass.
- **Link to source:** a local reference resolves to the original source and may have a cached last-known snapshot. Refresh is manual and previewed. If the source product is missing, the file moves or the source object is deleted, Pages displays the cached snapshot as stale/unavailable; it must not delete content or fetch anything remotely.

Do not serialize an absolute user path, machine username, device ID or local resolver database key into a normal DOCX export. Such values can expose private device information and will not resolve on another computer. A portable file should contain the visible snapshot. Local resolver information stays in application-controlled local metadata. Exporting a document that contains local-only links must explain that the recipients receive the cached snapshot rather than a working link, unless a future documented portable format is approved.

Breaking a link must preserve the last-known content and become a normal Pages snapshot. Refreshing must never overwrite document content without a preview and confirmation. Relinking must show both the old and new source identities before switching.

## 8. Security, privacy and data handling

- All input is treated as untrusted, even when it comes from another Brightdesk product.
- Validate file signatures, content type, declared and actual size, structure depth, record counts, image dimensions and decompression limits.
- Use allow-listed object types and serialization; never accept executable payloads, arbitrary paths, scripts, macros, ActiveX, external hyperlinks as fetch instructions or embedded app launch commands.
- Keep import/preview work in a bounded process. Never give the renderer raw filesystem or unrestricted process access.
- Validate the sender and expected product identity at the trusted main-process boundary when the shared transport is selected.
- Do not auto-open, auto-refresh, auto-execute or auto-install anything during document open or application launch.
- A source may return data only for the exact object/fields the user selected. Do not request all database rows or a whole workspace by default.
- Do not log document text, recipient values, source data or personal information. Diagnostics must omit payloads and require explicit user action.
- Apply size and count limits before allocating large payloads; show clear cancellation and failure messages.
- Preserve the existing original source file. Import, convert, break-link and export operations create a new Pages state or output; no implicit overwrite.
- No shared folder watcher or background network polling is required for a link to exist. Link status is checked only when the user asks or an explicitly documented foreground action occurs.

## 9. Accessibility and platform consistency

- All dialogs, menus, panes and contextual tools have programmatic names, roles, states and accessible descriptions.
- Keyboard users can choose a source, navigate previews, map fields, confirm/cancel and break links without a pointer.
- Focus returns to the prior document selection after closing the picker or completing an insertion.
- Announce object type, source name, stale/missing status and conversion warnings without relying only on colour.
- Test long names, large field lists, high-DPI scaling and 200% text scaling.
- Keep the same workflow on Windows, macOS and Linux; only the native file picker, security permission boundary and OS window activation may differ.
- Test right-to-left and CJK source labels, sorting and inserted text. Preserve Unicode and document language metadata.

## 10. Required implementation evidence

Before claiming any integration complete, record:

1. The owning product's accepted contract version, capability declaration and source revision.
2. The exact Pages adapter/transport implementation and trusted process boundary.
3. Positive and negative contract fixtures, schema validation, size limits and compatibility tests.
4. User-flow tests for choose, preview, insert-copy, link, status, refresh, relink, break-link, cancel and source-unavailable.
5. DOCX open/edit/save/reopen tests for each representation, including preservation warnings and portable export behaviour.
6. Keyboard and screen-reader acceptance for the picker, object pane and Mailings source flow.
7. Packaged Windows, macOS and Linux tests with the source product installed and absent.
8. Evidence that no remote requests, cloud uploads or hidden background refresh occur.
9. README and customer Help updates for every workflow that is actually shipped.

No integration is “complete” because its product card or command label exists. The feature is complete only when its source contract, Pages UI, data handling, failure states, file fidelity, accessibility and native desktop behaviour pass.

## 11. Explicit exclusions

This contract does not add OneDrive, SharePoint, Teams, Office Add-ins, cloud storage, collaboration, Brightdesk mailboxes/relays, inbox/contact/calendar synchronisation, accounts, subscriptions, hosted AI, telemetry or customer-document uploads. Provider-authorised outbound email is defined separately in [PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md](PAGES_EMAIL_INTEGRATION_AND_MAIL_MERGE_SPEC.md); it is not a Microsoft 365 integration. It does not authorise PDF-to-editable conversion, VBA or arbitrary scripts. Optional Zotero remains a separate local external-app integration, not one of the ten Brightdesk products.

**Implementation status:** design only. The Pages blueprint and feature catalogue define the user-facing target. Shared transport/API design, provider adapters and every product-to-Pages integration remain unimplemented until their own PR and platform evidence exist.
