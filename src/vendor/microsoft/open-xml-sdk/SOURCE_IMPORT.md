# Microsoft Open XML SDK source import — Brightdesk Pages

This folder contains selected, unmodified original C# source files copied from Microsoft's Open XML SDK repository.

- Upstream: https://github.com/dotnet/Open-XML-SDK
- Branch inspected: `main`
- Licence: MIT
- Imported: 2026-12-12
- Product scope: WordprocessingML / DOCX package entry points.

## Important build status

These files are an upstream source acquisition, **not a compiled or integrated runtime**. They are part of a much larger .NET SDK and depend on other SDK projects, generated schema classes, package infrastructure and .NET libraries. Brightdesk Pages currently uses an Electron/JavaScript runtime. Do not import these C# files into the JavaScript bundle or claim they run without a compatible local .NET integration.

No Microsoft cloud service, account, hosted API or CDN is needed for local document processing. A future integration must use a local/offline helper, include the complete dependency closure and its licence notices, preserve document compatibility, and pass cross-platform tests.

## Imported source files

- `WordprocessingDocument.cs` — document package API and part-management implementation
  - Upstream: https://github.com/dotnet/Open-XML-SDK/blob/main/src/DocumentFormat.OpenXml/Packaging/WordprocessingDocument.cs
- `WordprocessingDocument.FlatOpc.cs` — Flat OPC package import/export helpers
  - Upstream: https://github.com/dotnet/Open-XML-SDK/blob/main/src/DocumentFormat.OpenXml/Packaging/WordprocessingDocument.FlatOpc.cs

## Licence and notices

- `LICENSE` reproduces the upstream MIT licence and copyright.
- `NOTICE` reproduces the upstream third-party notices for the SDK repository.
- Keep these files with the copied source. Additional third-party dependencies and source files added during any later integration require their own licence review.
