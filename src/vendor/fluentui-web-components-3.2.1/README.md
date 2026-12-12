# Microsoft Fluent UI Web Components source intake

This directory contains selected, unchanged source files copied from Microsoft's Fluent UI Web Components package.

- Upstream: https://github.com/microsoft/fluentui/tree/%40fluentui/web-components_v3.2.1/packages/web-components
- Package: `@fluentui/web-components` 3.2.1
- Upstream licence: MIT; the original licence text is in this directory's `LICENSE`.
- Copied source files: Fluent design tokens, button styles/template/options, and checkbox styles/template.

## Integration status

These files are a source-code intake only. They are **not wired into the Brightdesk runtime** yet. The upstream components depend on the wider Fluent UI Web Components source graph and packages including `@microsoft/fast-element`, `@fluentui/tokens`, and `tslib`; copying only these files does not make a complete working component library. Keep them separate until the required dependency files are brought in, compatibility is checked against Brightdesk's Electron/Node setup, and UI tests pass.

## Brightdesk boundaries

- Retain Brightdesk's own product names, branding, icons, fonts, colours and artwork.
- Fluent UI's fonts and icons are not included; Microsoft's repository states those assets have separate licensing terms.
- No OneDrive, cloud drive, SharePoint storage, file-sync, cloud-sharing or remote document-storage code is included.
- Do not load code from a CDN; any future integration must ship locally and work offline.
- Preserve the original Microsoft copyright and MIT licence notice in this directory.
