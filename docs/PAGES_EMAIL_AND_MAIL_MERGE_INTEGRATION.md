# Brightdesk Pages — provider-neutral email and Mail Merge integration

**Status:** Product and integration contract proposal, 8 December 2026  
**Product:** Brightdesk Pages  
**Primary workflow reference:** Microsoft Word desktop Mailings and Send workflows  
**Supporting reference:** WordCraft's local document, command and merge architecture  
**Scope:** Pages is the first complete product integration for the shared Brightdesk Email system. This document does not create an eleventh customer product or claim that provider delivery is implemented.

## 1. Product decision

Brightdesk Pages includes a real email delivery workflow. Mail Merge must be able to create local documents **and**, when the user chooses, send personalised email through an email provider the user connects.

All ten Brightdesk products use one shared Brightdesk Email engine and one consistent composer/account-connection experience. Each product supplies its own content adapter; products must not implement ten separate provider stacks.

This is an email capability only. It is not a Microsoft 365 integration and does not add Outlook as a Brightdesk product or turn Pages into a full inbox application.

## 2. What the customer sees

### 2.1 Pages Mailings tab

The Mailings tab provides a guided workflow:

1. Choose Letters, Email Messages, Envelopes, Labels or Directory.
2. Select a local recipient source.
3. Map source fields to recipient fields and merge fields.
4. Sort, filter, deduplicate and choose the recipient range.
5. Preview individual records and the final message/document.
6. Choose **Finish & Merge** to create separate local documents, print, or send email.
7. Review the final count, sender account, subject, attachment and recipient summary.
8. Explicitly confirm Send.

The Email Messages workflow is only available when a supported sender account is connected. If no account is connected, Pages explains how to connect one or offers the local document/print workflows without blocking them.

### 2.2 Shared composer

The same reusable Brightdesk Email composer is available from all ten products. In Pages it supports:

- From account selection, including multiple connected sender accounts.
- To, Cc and Bcc fields, with recipient validation and clear duplicate detection.
- Subject, message body, plain-text/HTML mode where supported, and a preview.
- Attach the current document, a user-selected file, or a supported export generated locally.
- Remove an attachment before sending and inspect its name, type and size.
- Save a local draft, discard, return to editing and confirm sending.
- Clear progress, sent, partial-failure and failure states.
- Keyboard operation, accessible labels, focus handling and screen-reader announcements.

The composer is a shared component, not ten visually or behaviourally different implementations. Product-specific actions only determine what content is offered as an attachment or message context.

### 2.3 No full inbox requirement

Brightdesk Email is a send-and-compose integration for the productivity products. It does not require an inbox, calendar, contacts synchronisation, email hosting, mailbox search or a separate Brightdesk email application. A future request for those capabilities requires a separate product decision.

## 3. Provider-neutral account connections

The design target is compatibility with common consumer and business email providers, including Gmail, Microsoft Outlook.com/Outlook email, iCloud Mail, Yahoo Mail, AOL, Fastmail, Zoho Mail and other providers that expose a supported and documented sending interface.

Provider names in this list are targets, not a claim that every adapter is already implemented or that every account type permits third-party sending.

- Use the provider's current official authorisation method where available (OAuth or an equivalent delegated authorisation flow).
- Where a provider only supports standard mail submission, use documented secure SMTP submission with TLS and the provider's permitted app-specific credential method.
- Never ask users to type their normal mailbox password into a Brightdesk form.
- Do not scrape provider websites, automate a webmail UI, bypass MFA, or store credentials in application settings, logs, source files or documents.
- Store tokens or permitted app-specific credentials in the operating system's secure credential store (Windows Credential Manager/DPAPI, macOS Keychain, Linux Secret Service/libsecret where available). If secure storage is unavailable, fail closed and explain the limitation.
- Let users connect, rename, choose a default sender and disconnect accounts. Disconnect removes local tokens/credentials and does not delete the provider mailbox.
- Show the provider, sender address, permission scope and last successful connection check. Ask for only the permission required to send mail.
- Do not require a Brightdesk account, subscription, activation or Microsoft 365 entitlement. The user does need to authorise an existing email provider account to send from that address.

Microsoft Outlook email is treated only as an email provider. Brightdesk does not connect to Microsoft 365 apps, SharePoint, OneDrive, Teams, Office add-ins, Microsoft tenant administration or Microsoft document collaboration.

## 4. Local-first and network boundary

Email provider access is an explicit, narrowly scoped exception to Brightdesk's otherwise offline-first network policy.

- Network access is permitted only for user-initiated account authorisation, a user-requested connection check, and sending a message.
- No background mailbox polling, inbox synchronisation, contact sync, telemetry, analytics, remote draft storage, cloud document storage or automatic uploads.
- Recipient lists, merge data, document content, previews and attachments remain local until the user confirms a send.
- No message or attachment is sent merely because a document is opened, a merge is previewed, an account is connected or a product starts.
- The user sees the exact sender, recipient count, subject and attachment list before sending.
- Sending a document is an explicit transfer to the chosen email provider and onward to the recipients. Explain this at the point of confirmation.
- Provider tokens are not shared with other products directly. The shared engine exposes narrow send operations and product-scoped account selection.

## 5. Mail Merge email behaviour

### 5.1 Data sources

Initial sources are local CSV, supported XLSX ranges, Brightdesk Lists and Brightdesk Database. The user explicitly selects the source, records and fields. Pages reads a stable snapshot so source changes during a merge cannot silently mix revisions.

### 5.2 Personalisation and preview

- Support merge fields in subject and message body.
- Support field mapping, conditional text/rules, date/number/currency formatting and leading-zero preservation.
- Preview any selected recipient and a sample of the recipient set.
- Show unresolved fields, invalid email addresses, empty required values and duplicate recipients before sending.
- Permit record exclusion and a final recipient count.
- Keep the original document template and source data unchanged.
- Make the message preview and attachment choice explicit. Do not silently attach every source file or the entire workbook/database.

### 5.3 Safe delivery

- Send one personalised message per recipient by default. Never expose the entire merge recipient list in To or Cc.
- Require an explicit confirmation showing sender, recipient count, subject pattern, attachment(s) and provider.
- Apply provider-aware rate limits and bounded batches; stop when the provider rejects or throttles delivery.
- Report per-recipient sent, failed, skipped and not-yet-attempted outcomes. Do not claim a batch succeeded if only part succeeded.
- Provide a safe retry list for failed recipients only. Use message/batch identifiers where supported to reduce duplicate sends; explain when the provider cannot guarantee exactly-once delivery.
- Never automatically retry an ambiguous send outcome. Ask the user to inspect the result before retrying.
- Do not include recipient addresses in routine diagnostic logs.
- Include a final review step for large batches and clear safeguards against accidental repeated sending.

## 6. Shared architecture and ownership

The target is one shared, locally executed Brightdesk Email engine with a versioned provider-neutral contract and provider adapters. It is not a hosted Brightdesk mail relay and is not a runtime dependency on Brightdesk-Services.

- **Shared Email engine:** owns provider authorisation, credential access, provider adapters, send queue state, retry rules, message validation and delivery results.
- **Brightdesk Design System:** owns reusable composer, account picker, recipient fields, attachment rows, confirmation and status UI patterns.
- **Brightdesk Pages:** owns Mailings workflow, merge-field mapping, local recipient preview, per-recipient message generation and Pages attachment adapter.
- **Other nine products:** consume the same shared engine and composer through small product-specific adapters; each adapter declares the content it can attach or send.
- **Common-Libs:** may own stable data contracts and pure validation only where its existing package boundary permits. Its current README explicitly excludes network APIs; do not silently place provider transport there without a separate reviewed architecture decision.
- **Common-Actions:** remains CI/workflow infrastructure, not a runtime email library.
- **Brightdesk-Engine:** remains shared native/language foundations unless a separate approved architecture decision assigns it a narrowly scoped email component.

The shared engine must be distributed to offline desktop builds as checked-in, provenance-pinned local source or an approved local package. No product may download the engine or provider code at runtime. The exact repository ownership, language boundary and versioning approach must be settled in a cross-repository architecture decision before provider implementation begins.

## 7. Security, privacy and failure handling

- Validate addresses, header values, message size, attachment count/type/size and provider response size.
- Reject CR/LF header injection, malformed addresses, unsafe attachment paths and unsupported content types.
- Use allow-listed attachment sources and open files through the existing safe file boundary; do not accept arbitrary shell commands or paths from message content.
- Sanitize HTML message content and prevent remote image/resource loads by default. Warn before including externally hosted content.
- Use TLS and provider-supported modern authentication; validate certificates and fail closed on insecure transport.
- Keep tokens out of renderer JavaScript. Provider operations run in the trusted main/native boundary with a narrow preload/API surface.
- Protect local drafts and account metadata with OS file permissions; secrets belong in the OS credential vault.
- Handle offline state, revoked consent, expired tokens, MFA requirements, provider throttling, attachment rejection, partial batch delivery and uncertain send outcomes.
- Disconnect and local-data deletion must be testable and documented.

## 8. Acceptance requirements

A capability is not complete because a button is visible. Pages must demonstrate:

1. Provider connection and disconnection using real test accounts, with secrets held only in the OS credential store.
2. A successful one-recipient send with a real attachment and verified receipt.
3. Correct merge-field expansion in subject and body for multiple recipients.
4. Individual delivery that does not reveal other recipients.
5. Accurate partial-failure reporting, throttle handling and safe failed-recipient retry.
6. No network activity before explicit user action, and no background polling after send.
7. Offline document editing and local merge generation still work with no email account connected.
8. Security tests for header injection, malicious HTML, path traversal, oversized attachments and token leakage.
9. Windows, macOS and Linux packaged-app acceptance, including secure credential storage and native authorisation return paths.
10. Keyboard, screen-reader and focus acceptance for the shared composer and Mailings workflow.
11. Tests for provider-specific capability limits; do not claim generic provider support from a mock adapter.
12. Updated customer Help covering provider connection, send confirmation, privacy, disconnection and troubleshooting.

## 9. Scope exclusions

This work does not add Microsoft 365 application integration, Outlook inbox/calendar/contact sync, OneDrive, SharePoint, Teams, Office add-ins, cloud collaboration, Brightdesk-hosted email, Brightdesk user accounts, subscriptions, telemetry, advertisements, remote AI, or customer-document storage. It does not create a new customer product. Email delivery is a user-initiated provider connection only.

**Implementation status:** design and integration contract only. No provider adapter, shared composer or successful real email delivery is claimed by this document.
