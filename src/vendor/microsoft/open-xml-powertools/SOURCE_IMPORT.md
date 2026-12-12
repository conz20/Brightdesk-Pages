# Microsoft Open XML PowerTools source import — Brightdesk Pages

Selected original C# source files copied from Microsoft's archived Open-Xml-PowerTools repository.

- Upstream: https://github.com/OfficeDev/Open-Xml-PowerTools/tree/vNext
- Upstream status: archived by Microsoft and no longer maintained; retain as a historical source snapshot and review carefully before use.
- Licence: MIT. The upstream LICENSE is included unchanged in this directory.
- Copied modules: WmlDocument, WmlToHtmlConverter, HtmlToWmlConverter, OpenXmlRegex, TextReplacer, RevisionProcessor and DocumentBuilder.
- Product purpose: DOCX package handling, document HTML conversion, content search/replace, tracked revisions, document composition and related Word-processing workflows.
- Source branch/version: vNext; imported 2026-12-12.

## Integration status

These files are C# source and are not connected to the Electron/JavaScript runtime. They have dependencies on Open XML SDK types and other PowerTools helpers; the copied files are not a standalone engine. Use as actual source material for a future local/offline .NET helper or carefully ported implementation. Do not claim the features are working until the entire dependency closure is imported, licence-checked, built and tested.

No Microsoft account, Microsoft Graph, OneDrive, SharePoint, cloud storage, sync, CDN or remote service code is included. Brightdesk's own name, UI, fonts, icons and artwork remain separate.
