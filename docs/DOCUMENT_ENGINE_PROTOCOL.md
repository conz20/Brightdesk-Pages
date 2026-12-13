# Brightdesk Pages document-engine protocol

**Status:** Protocol v1 contract and disabled Electron capability handshake; native engine connection is not active.
**Owner:** Brightdesk Pages.
**Runtime boundary:** Renderer ↔ trusted Electron main process ↔ Brightdesk Rust adapter.

## Principles

- The renderer never imports Rust or upstream WordCraft types.
- The Electron main process validates sender identity and protocol envelopes.
- The Rust adapter is a separate implementation behind this Brightdesk-owned contract.
- Every request is correlated by a bounded request ID and carries an explicit protocol version.
- Payloads are plain JSON objects only; reject cycles, non-finite numbers, unsafe object keys, non-JSON values and excessive nesting.
- Request and response JSON are each limited to 1 MiB.
- Unsupported operations and protocol versions fail deterministically.
- No network, remote document service, PDF conversion, telemetry or customer-document upload is part of this protocol.

## Envelope

A request contains `protocolVersion`, `requestId`, `operation` and object-valued `payload`.

A success response contains `protocolVersion`, the same `requestId`, `ok: true` and an object-valued `result`.

A failure response contains `protocolVersion`, the same `requestId`, `ok: false` and an `error` object with a stable uppercase code, bounded message and boolean `retryable` flag.

## Initial operation catalogue

- `engine.capabilities`
- `document.create`
- `document.open`
- `document.snapshot`
- `document.layout`
- `document.render`

The Rust adapter now implements these six operations in a separate, session-local process binary. `document.layout` uses the pinned local font database and pagination engine; `document.render` returns a bounded PNG page preview. These native operations are not yet exposed as active Electron capabilities because Pages does not yet manage or package the sidecar.

## Limits and validation

- Protocol version: 1.
- Request ID: 1–128 ASCII letters, digits, dot, underscore, colon or hyphen.
- Request JSON: 1 MiB maximum.
- Response JSON: 1 MiB maximum.
- JSON nesting: 64 levels maximum.
- Payload and result: plain JSON objects; arrays and primitives are not top-level payloads.
- Failure code: 1–64 uppercase ASCII letters, digits or underscores.
- Failure message: 2,000 characters maximum.

## Electron capability handshake

The trusted Electron main process exposes `document-engine:capabilities` only to the Pages main frame. The context-isolated preload exposes one fixed `getDocumentEngineCapabilities()` method; it does not expose arbitrary IPC. The current response is protocol version 1 with `state: disabled`, `enabled: false`, no active operations, and reason `NATIVE_ADAPTER_NOT_CONNECTED`. This is capability negotiation only; no native process is started and no document content is sent to another process.

## Implementation status

PR #302 now includes a separate Rust adapter crate implementing create/open/snapshot, font-backed layout and page PNG rendering, with Rust acceptance tests. The JavaScript contract and sender-validated Electron capability handshake remain in place, but the handshake deliberately reports the adapter as unavailable: Electron process management, native-binary packaging, document save/reopen integration and end-to-end acceptance are still outstanding. Feature flags must remain off until each slice has exact-head automated and Windows/macOS/Linux acceptance evidence.
