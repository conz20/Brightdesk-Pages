# Local document media workflow

> **Status:** Product implementation brief. This is not a claim that every workflow below is already implemented.

## Scope

Brightdesk Pages owns its document media model and user experience. It may use shared Brightdesk file-inspection and preview capabilities for user-selected local images and embedded attachments.

## Required behaviour

- Insert an image or attachment from a local file picker; never fetch a URL automatically.
- Inspect the actual file signature and enforce format, byte-size, image-dimension and decompression limits before decoding.
- Keep the original attachment intact and store derived previews separately.
- Render previews asynchronously so large images do not freeze the document editor.
- Keep a bounded preview cache and release stale decoded resources.
- Preserve document layout and the original media bytes when saving.
- During export, include the visible media snapshot and portable content only; never leak absolute local paths, machine usernames or device identifiers.
- Large document imports and exports should report progress and support cancellation where safe. A cancelled or failed export must not replace a previous successful output.

## Ownership

Pages owns its document schema, media references, save state, undo history, import/export UX and accessibility announcements. Common Libraries may provide validated metadata contracts; Engine may provide local image inspection and resizing.

## Acceptance checks

Test supported and unsupported formats, misleading extensions, corrupt headers, very large dimensions, repeated insertions, missing source files, cache eviction, restart recovery, cancellation, export portability and unchanged source documents.