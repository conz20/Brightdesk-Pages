# Brightdesk Email Integration and Mail Merge Specification

**Status:** Product and security design; implementation not yet verified  
**Tracking:** [Brightdesk Pages issue #241](https://github.com/conz20/Brightdesk-Pages/issues/241)  
**Scope:** One shared email-delivery capability for all ten Brightdesk products

## 1. Product decision

Brightdesk will provide email as a shared capability inside the existing ten products: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace. It is not an eleventh product, a separate mail client, a Brightdesk account system or a Microsoft 365 integration. Document editing remains local-first. Email network access is an explicit user-approved exception: access is allowed only when the user connects an email provider or explicitly sends a message/batch, including provider token refresh required for that operation. No background sending, inbox polling, telemetry, tracking or unrelated network activity is permitted.

A user connects an existing sender account directly with its email provider. This is an email-provider authorisation, not a Brightdesk sign-in. No Brightdesk account, subscription, Microsoft 365 licence, Microsoft 365 tenant, OneDrive, SharePoint, Teams, Office Add-in or hosted Brightdesk mail service is required.

**Recipient compatibility and sender-provider compatibility are different:** a message may be addressed to any valid email address, regardless of whether the recipient uses Gmail, Outlook, Yahoo, iCloud, a work domain or another provider. The connected sender must use an authentication and submission method that its provider supports.

## 2. User experience

### Shared account setup

A single **Email accounts** area in Brightdesk Settings is shared by all products. It lists only locally connected sender identities and provider status.

- Add an account by choosing a supported provider or entering supported provider details.
- Complete the provider's own OAuth sign-in/consent flow in the system browser or a securely isolated authentication window.
- Request send-only access wherever the provider supports it.
- Show the email address, provider, granted permission summary, last validation result and a Disconnect action.
- Allow multiple sender accounts and let the user choose the sender for each message.
- Never request a Brightdesk username or password.
- Never ask the user to paste an ordinary mailbox password into a Pages web form.
- If a provider requires a provider-specific app password and does not offer OAuth for the selected protocol, treat this as a separately reviewed optional path; request it only through a native secure credential prompt and store it only in the OS credential vault.
- If no account is connected, offer **Open in my default mail app**. This is a user-controlled fallback, not an assertion that an attachment was added.

### Compose and send

Every product uses the same accessible compose surface:

- From: selected connected sender identity.
- To, Cc and Bcc: recipient fields with syntax validation and duplicate warnings.
- Subject and message body: plain text and safely generated HTML.
- Attachments: visible filenames, formats, sizes and remove controls.
- Optional signature: local per-sender text/HTML, explicitly selected.
- Preview: final recipient list, sender, subject, body and attachments.
- Send: a separate explicit action after preview.
- Result: accepted, rejected or unknown delivery state per message, with provider error explanation where safe.

Do not send automatically when a user clicks a generic Share, Export, Save or Finish button. A send always requires a clear send action and confirmation.

### Default mail application fallback

When the user has no connected sender, Brightdesk may open the operating system's default mail application with recipient, subject and body prefilled where supported. A mailto handoff does not reliably attach local files across operating systems. Therefore the UI must say that attachments may need to be added manually and must never display an attachment as sent unless the mail application confirms it through a supported integration.

## 3. Provider compatibility

### Gmail

Use the Gmail API send method with the narrow gmail.send scope where feasible, or SMTP submission authenticated with OAuth2/XOAUTH2. Do not request inbox, contacts, calendar or broad mailbox permissions for send-only workflows. Google may require OAuth application verification for public use of sensitive scopes; this is a release gate, not something to bypass.

### Personal Outlook.com

Support personal Outlook.com addresses using Microsoft's documented OAuth2/Modern Authentication flow with SMTP submission, where the account and protocol settings permit it. IMAP is not required for sending. Do not connect OneDrive, SharePoint, Teams, Exchange administration, Microsoft 365 files or Microsoft 365 app services. Work/school Exchange accounts are not automatically included just because the address resembles an Outlook address; they require their own provider/tenant compatibility review and must not silently expand the product into a Microsoft 365 integration.

### Other providers

Support standards-based providers through secure SMTP submission when the provider documents OAuth2 or another approved modern authentication method. Provider-specific API adapters may be added where they materially improve reliability or attachment support. Additional providers to evaluate after Gmail and personal Outlook.com are iCloud Mail, Yahoo Mail, AOL Mail, Fastmail, Zoho Mail and common ISP/custom-domain services. These are candidate integrations, not promised support: verify the provider's current auth method, account-plan restrictions, server configuration, TLS, attachment limit, anti-abuse rules and desktop-app behaviour before enabling it. Where the provider only offers an app-specific password, evaluate that path separately and store it only in the OS credential vault; never collect an ordinary mailbox password in the Pages renderer.

- Require TLS (implicit TLS or STARTTLS as documented by the provider).
- Reject clear-text authentication and insecure transport.
- Do not assume every provider supports SMTP, OAuth, app passwords or attachments.
- Maintain a reviewed provider capability catalogue with documentation URL, supported auth, endpoint source, scopes, attachment limits, date checked and test status.
- Proton Mail and other providers requiring a local bridge or proprietary client are not automatically supported; evaluate only through a user-installed, documented local integration with explicit consent.

## 4. Shared technical architecture

All ten products must use one versioned email contract, one visually consistent Brightdesk compose experience and one trusted local delivery implementation. The repository boundaries are deliberately separated:

- **Brightdesk-Common-Libs:** owns versioned provider-neutral schemas, capability descriptions, delivery states and pure validation helpers. It must not contain HTTP/SMTP clients, OAuth handlers, credentials, Electron APIs, filesystem access or product UI.
- **Brightdesk-Design-System:** owns reusable Brightdesk visual and interaction components for sender selection, recipient fields, compose, attachment lists, message preview, confirmation, batch progress and accessible delivery states. These framework-neutral components and styles are developed under [Brightdesk-Design-System issue #26](https://github.com/conz20/Brightdesk-Design-System/issues/26), tested in that repository and copied/vendor-pinned into each product's packaged source tree. They receive data and callbacks; they do not authenticate with providers or send messages.
- **Trusted email runtime — proposed architecture decision pending review:** one shared provider adapter implementation must handle OAuth/PKCE, provider API/SMTP submission, OS credential-vault operations and selected-file attachment access behind a trusted desktop main-process boundary. [Brightdesk-Engine ADR-001](https://github.com/conz20/Brightdesk-Engine/blob/docs/shared-email-interoperability-2026-12-08/docs/ADR-001-SHARED-EMAIL-RUNTIME.md), carried by [Engine PR #19](https://github.com/conz20/Brightdesk-Engine/pull/19), proposes an isolated Node.js ESM package within Brightdesk-Engine, separate from its existing Rust crates, with thin trusted main-process adapters and exact-commit local vendoring by each product. This remains a proposal pending review; no provider runtime exists. Do not force email networking into Common-Libs or duplicate provider adapters in ten product repositories.
- **Each product repository:** owns its context-specific Send/Email entry points, content-to-attachment conversion, local main-process integration and product-specific wording. Each calls the same contract and trusted delivery implementation; it must not create its own provider adapter or bypass preview and confirmation.
- **Brightdesk-Common-Actions:** is the GitHub Actions/engineering-quality repository. It is not a customer-facing UI library and is not part of the runtime email architecture.

This gives the ten products one provider capability and consistent user experience without making Pages a mailbox application or creating an eleventh customer product.

    Brightdesk product action
            |
    Local product adapter / trusted main process
            |
    Common provider-neutral contract (Common-Libs)
            |
    Shared trusted Email Delivery runtime (location requires ADR)
            |
    Provider adapter registry
       |          |            |
    Gmail API   OAuth SMTP   Other approved provider API/SMTP
            |
    OS credential vault + TLS
            |
    Provider acceptance / rejection / unknown result
            |
    Local per-message delivery status

Suggested contract boundaries (names are design placeholders, not implemented APIs):

- listSenders() — return connected sender identities and capabilities, never tokens.
- beginConnect(providerId) — start a user-initiated provider consent flow.
- disconnect(senderId) — revoke/delete local credentials and sender metadata.
- getCapabilities(senderId) — return supported To/Cc/Bcc, HTML, attachments and batch constraints.
- validateMessage(draft) — validate recipients, body, attachment references and limits.
- previewMessage(draft) — produce a safe preview without sending.
- sendMessage(draft, explicitConfirmation) — submit one message only after a confirmed user action.
- sendBatch(drafts, explicitConfirmation) — submit a bounded, user-approved batch with provider-aware throttling and per-item outcomes.
- getDeliveryResult(messageId) — return only the local send operation's known status; do not imply final inbox delivery from provider acceptance.
- cancelPendingBatch(batchId) — stop messages not yet submitted.

The renderer must never receive OAuth refresh tokens, access tokens, passwords, SMTP credentials or raw credential-vault contents. The main process owns authentication, network submission and attachment access. Only user-selected files are attached. Validate file paths, symlinks, size, type and current file identity before sending.

## 5. Authentication, privacy and security

- OAuth 2.0 Authorization Code with PKCE for desktop public clients where supported; use exact registered redirect URIs and state/nonce validation.
- Do not embed a client secret in the desktop application. Public desktop clients cannot keep embedded secrets confidential.
- Store refresh/access tokens in the operating system credential vault (for example, Keychain, Windows Credential Manager/DPAPI-backed storage or a Linux Secret Service/KWallet integration). Test availability and fail closed if secure storage is unavailable.
- Keep sender metadata local. Never store secrets in localStorage, IndexedDB, document files, settings exports, crash logs, telemetry or GitHub.
- Request only send permissions. Do not sync inboxes, read messages, access contacts, calendars or scrape address books. All provider network requests occur only during explicit user-initiated connection or sending actions.
- Do not upload document files to Brightdesk. A file attachment is sent directly from the user's device to the chosen email provider through its supported API/protocol.
- Show the provider and sender identity before send; warn when the sender does not match the expected organisation/domain.
- Sanitize HTML, validate headers and reject CR/LF header injection, invalid addresses, dangerous attachment names, executable attachments where policy disallows them and malformed MIME parts.
- Use attachment size limits from the provider and a Brightdesk conservative cap; show total size before sending.
- Avoid logging message bodies, recipient lists, attachment contents or authentication data. A local delivery history may store timestamp, sender alias, recipient count, subject only if user opts in, attachment names and outcome; default to minimal metadata and provide clear local deletion.
- No background sending, silent retries, hidden tracking pixels, read receipts, telemetry or analytics.
- Provider rate limits, spam controls and anti-abuse policies must be respected. Never attempt to bypass them.

## 6. Pages Mailings: email mail merge

Pages Mailings retains Word-familiar steps and adds email as a genuine Finish & Merge destination.

1. **Start Mail Merge:** letters, email messages, envelopes, labels or directories.
2. **Select Recipients:** local CSV, supported XLSX range, Brightdesk Lists or Brightdesk Database.
3. **Edit Recipient List:** choose records, sort, filter, deduplicate and validate.
4. **Match Fields:** map source columns to recipient email, name, address and any custom fields.
5. **Write Message:** compose the email subject and body; insert merge fields and supported conditional rules.
6. **Preview Results:** inspect individual messages, missing fields, recipient addresses, formatting and attachments.
7. **Finish & Merge:** generate local documents, print, or send email messages through the shared Email Delivery Service.

Email merge requirements:

- The recipient email column must be explicitly mapped; do not infer it from an arbitrary field.
- The user chooses the sender account and confirms the total recipient count.
- Preview first, next, previous, selected recipient and a sample batch.
- Send one personalised message per selected recipient; do not expose the full recipient list to other recipients.
- Allow an optional common attachment and explicitly selected per-record attachments only when the source mapping and file access are validated.
- Show provider limits, estimated batch size and throttling before confirmation.
- Require a final confirmation showing sender, recipients/count, subject template, attachment names and total size.
- Pause/cancel the unsent remainder; do not retry ambiguous submissions automatically.
- Record each message's provider-accepted/rejected/unknown state. Provider acceptance is not proof that the recipient's inbox received or displayed the message.
- Keep the original template and recipient source unchanged. A saved merge connection is a local reference to the source, not a copied cloud list.
- If no email sender is connected, allow local document generation or the default-mail-app fallback for a single manually composed message; do not pretend a bulk mail merge can be completed by opening hundreds of mail windows.

## 7. Entry points across all ten products

| Brightdesk product | Email actions |
|---|---|
| **Pages** | Send document, send as attachment, send PDF export, personalised email mail merge |
| **Sheets** | Send workbook, selected sheet or selected range export; include original workbook or supported PDF export |
| **Decks** | Send presentation attachment or supported PDF export |
| **Notes** | Email a note, selected page or selected content |
| **Database** | Send a user-selected query/result export with fields and row count preview |
| **Forms** | Send a locally generated form document, invitation text or response summary; no hosted form links or remote response collection |
| **Lists** | Send selected records or a filtered list export |
| **Planner** | Send selected plan, milestone or task summary |
| **To Do** | Send selected tasks or a task-list summary |
| **Workspace** | Send a selected page, block or workspace summary |

All ten products share the same sender setup, provider adapter, security checks, compose surface and delivery reporting. Each product owns its own content conversion and attachment generation. No product may bypass the shared confirmation or credential boundary.

## 8. Explicit exclusions and boundaries

- No Brightdesk-branded mailbox, inbox, mail server, SMTP relay or eleventh email application.
- No Brightdesk account, subscription, user profile or activation.
- No Microsoft 365 sign-in requirement, OneDrive, SharePoint, Teams, Office Add-ins, Microsoft Graph document services or Microsoft 365 storage dependency.
- No inbox reading/sync, contacts, calendar, address-book harvesting or mail search.
- No Brightdesk cloud document storage or customer-document upload. The user's chosen email provider receives only the message and attachments the user explicitly sends.
- No background or automatic sending, marketing automation, tracking pixels or bulk-spam features.
- No guarantee that every sender provider exposes the same features or attachment limits.
- No guarantee of final inbox delivery based solely on an SMTP/API acceptance response.

## 9. Acceptance gates

- Contract tests for all ten product entry points using the same shared interface.
- OAuth success, denial, cancellation, expired token, refresh, revoked consent, invalid state and secure-vault unavailable tests.
- Gmail API and Gmail SMTP OAuth tests; personal Outlook.com SMTP OAuth tests; at least one standards-based third-party SMTP OAuth provider test.
- TLS/certificate validation, malformed server response, provider outage, throttling and quota tests.
- Recipient parsing, duplicate handling, injection prevention, HTML sanitisation and MIME tests.
- Attachment path traversal, symlink, changed-file, oversize, unsupported type and interrupted read tests.
- Single-send and batch-send explicit confirmation, cancel, partial failure and ambiguous-result tests.
- Verify no inbox/contact/calendar scopes or endpoints are called.
- Verify no secrets, body text, recipient addresses or attachment contents appear in logs, crash reports, settings exports or documents.
- Test Windows, macOS and Linux installed applications and default-mail-app fallback.
- User-visible help explains provider consent, disconnection, limitations, sender identity, mail-merge preview and delivery status.

## 10. Research sources

- [Gmail API — send a message](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)
- [Gmail IMAP, POP and SMTP with OAuth 2.0](https://developers.google.com/workspace/gmail/imap/imap-smtp)
- [Gmail XOAUTH2 protocol](https://developers.google.com/workspace/gmail/imap/xoauth2-protocol)
- [Outlook.com POP, IMAP and SMTP settings](https://support.microsoft.com/en-au/outlook/pop-imap-and-smtp-settings-for-outlook-com)
- [Microsoft OAuth for IMAP, POP and SMTP](https://learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth)
- [Microsoft Graph Mail.Send permission reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [Apple iCloud Mail server settings for third-party email apps](https://support.apple.com/en-ie/102525)
- [Yahoo secure third-party mail access and app passwords](https://au.help.yahoo.com/kb/account/securely-access-yahoo-mail-sln27791.html)
- [AOL secure third-party mail access](https://help.aol.com/articles/allow-apps-that-use-less-secure-sign-in)
- [Fastmail IMAP/POP/SMTP and app-password requirements](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP)
- [Zoho SMTP server configuration](https://www.zoho.com/mail/help/zoho-smtp.html)

The Microsoft references are used to understand the public authentication and protocol requirements of Outlook email providers. They do not authorise or require Microsoft 365 product integration. For Brightdesk's initial scope, personal Outlook.com SMTP OAuth is preferred over adding Microsoft Graph or Exchange Online dependencies.

**Implementation status:** Design specification only. No provider credentials, OAuth client registrations, runtime network code, email package or sending UI are added by this documentation change.

## Shared UI implementation handover — 8 December 2026

The reusable Brightdesk Email presentation layer is now developed in [Brightdesk-Design-System PR #27](https://github.com/conz20/Brightdesk-Design-System/pull/27):

- Framework-neutral `createEmailComposer()` for sender selection, To/Cc/Bcc, subject/body, attachment metadata, preview and explicit Send confirmation.
- `createEmailBatchReview()` for message-by-message preview, sender/recipient counts, batch confirmation, per-message outcomes and pause/resume/cancel-unsent actions.
- Shared local stylesheet and package exports, with a requirement for each product to vendor the exact reviewed source commit into its packaged source tree.
- Provider capability handling: unsupported Cc/Bcc recipients remain visible and block preview/batch confirmation until removed; attachment metadata is display-only and never contains file paths or bytes.

Brightdesk-Design-System PR #27 current tested snapshot `6c37ffb6ea589aa8fdd53cc7a5c369fbef88ee26` passed GitHub Actions run [47975205925](https://github.com/conz20/Brightdesk-Design-System/actions/runs/47975205925) on Node.js 26.14.0 with **53 tests passed, 0 failed, 0 skipped**. This includes the no-connected-sender flow's preview and explicit confirmation before opening the default mail application. This is source-level Design-System validation only. The PR remains draft; Electron visual review, keyboard/screen-reader testing and packaged Windows/macOS/Linux acceptance are not yet complete.

The component is presentation only. It does not authenticate, store provider credentials, read attachments, make network requests or deliver email. A selected local text signature is appended to the previewed `textBody` and returned draft; the signature ID is not added as an unknown delivery-contract field. When a text signature is selected, the component suppresses the draft HTML body so the sent plain-text body matches the preview until a sanitised HTML signature path is separately implemented. Pages must not advertise a working Send or Mail Merge action until the exact component source is vendored, the approved Common-Libs contract and Engine runtime are integrated behind a trusted main-process boundary, and real provider sends pass owner-controlled end-to-end acceptance.

## Pages local default-mail handoff — 8 December 2026

[Pages PR #248](https://github.com/conz20/Brightdesk-Pages/pull/248) now implements the first Pages-only Email action using the operating system's configured default mail application:

- The Email button opens an accessible Pages dialog using the locally vendored Design-System composer.
- The user enters To/Cc/Bcc, subject and message, previews the message, then explicitly confirms before the trusted Electron main process opens a validated `mailto:` URI.
- The main process checks the existing main-window sender and the Pages product ID. The renderer receives only the narrow `openDefaultMailApp(payload)` preload method; no general URL-opening API is exposed.
- The mailto builder rejects malformed addresses and C0/C1 control characters, encodes reserved recipient characters, bounds message size and rejects unknown/credential fields.
- The current document is not attached. The user must export a copy and attach it manually in the mail application. Brightdesk does not read the document or attachment bytes through this handoff.
- The external mail application remains responsible for final review and sending. An OS handoff success is not proof of message delivery.

Pages PR #248 current head `b6c4e4f4f1141e33181d73bb84ef2f27bd3da90d` passed [GitHub Actions run 47981289463](https://github.com/conz20/Brightdesk-Pages/actions/runs/47981289463): **561 tests total, 559 passed, 0 failed, 2 skipped** on Node.js 26.14.0; dependency installation and licence verification passed. Windows built and verified its NSIS EXE, macOS built and verified universal DMG/PKG/ZIP, and Linux built and verified x64 AppImage/DEB. All three jobs also inspected the packaged `app.asar` and confirmed the 11 required files, Pages-only Email UI, trusted preload/main bridge and pinned Email component/style hashes. The Git blob hash check normalizes CRLF checkout files to canonical LF before comparing. SHA-256 checksum manifests were generated on each platform. README freshness [run 47981289465](https://github.com/conz20/Brightdesk-Pages/actions/runs/47981289465) also passed. These are PR CI artifacts only; no release was published. The installers are unsigned, and GUI launch/accessibility/real-device installation checks remain separate acceptance gates.

This is a default-mail draft handoff, not a provider integration or Mail Merge. Named provider authentication, direct sending, document attachment support and batch delivery remain blocked on the Common-Libs contract, reviewed Engine runtime and packaged-platform tests.

- [Email integration readiness across all ten Brightdesk products](EMAIL_INTEGRATION_PRODUCT_READINESS_2026-12-08.md): source-backed audit of each product's Electron main/preload, launch ID, shared document-bar insertion point, and native-engine IPC differences. This is the implementation sequence for safely extending the Pages fallback and the later provider runtime across the remaining nine apps.
Related shared work:
- [Brightdesk-Common-Libs PR #18](https://github.com/conz20/Brightdesk-Common-Libs/pull/18): canonical provider-neutral contract candidate, current head `081fd3c764cdac26daaf45ab3a5beefc6dc56c9d`, with 23 email-contract tests and 9 existing JSON-storage tests. The contract now rejects C0/C1 header controls, malformed authentication-method declarations and mismatched batch confirmations. Its workflow uses GitHub-hosted `ubuntu-slim`, but the exact-head run [47972801950](https://github.com/conz20/Brightdesk-Common-Libs/actions/runs/47972801950) for `081fd3c764cdac26daaf45ab3a5beefc6dc56c9d` ended before runner allocation (`runner_id: 0`, no steps); the 23 email-contract and 9 storage tests have not run on this head, and the PR remains draft.
- [Brightdesk-Engine ADR-001 / PR #19](https://github.com/conz20/Brightdesk-Engine/pull/19): proposed trusted provider-runtime location; pending review, no runtime implemented. Its exact-head quality run [47969325596](https://github.com/conz20/Brightdesk-Engine/actions/runs/47969325596) also ended before runner allocation (`runner_id: 0`, no steps).
