use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, OnceLock};

use base64::Engine as _;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use wordcraft_doc::{CharProps, Document, Path, Pos, SectionProps, StoryRef};
use wordcraft_fonts::FontDb;
use wordcraft_layout::{LayoutCache, LayoutOptions, layout};
use wordcraft_render::{RenderOptions, render_page};

pub const PROTOCOL_VERSION: u64 = 1;
pub const MAX_MESSAGE_BYTES: usize = 1024 * 1024;
pub const MAX_DOCUMENT_TEXT_BYTES: usize = 200 * 1024;
pub const MAX_DOCUMENT_HTML_BYTES: usize = 700 * 1024;
pub const MAX_DOCUMENT_DOCX_EXPORT_BYTES: usize = 700 * 1024;
pub const MAX_DOCX_EXPORT_BYTES: usize = 50 * 1024 * 1024;
pub const MAX_DOCX_IMPORT_BYTES: usize = 50 * 1024 * 1024;
pub const MAX_DOCX_IMPORT_CHUNK_BYTES: usize = 256 * 1024;
pub const MAX_RENDER_PNG_BYTES: usize = 700 * 1024;
pub const MAX_LAYOUT_PAGE_SUMMARIES: usize = 200;
const MAX_OPEN_DOCUMENTS: usize = 4;
const MAX_HISTORY_STEPS: usize = 10;

const OPERATIONS: &[&str] = &[
    "engine.capabilities",
    "document.create",
    "document.open",
    "document.snapshot",
    "document.layout",
    "document.render",
    "document.replaceText",
    "document.undo",
    "document.redo",
    "document.close",
    "document.importDocx.start",
    "document.importDocx.chunk",
    "document.importDocx.finish",
    "document.importDocx.cancel",
    "document.importHtml",
    "document.exportHtml",
    "document.exportDocx",
    "document.exportDocx.start",
    "document.exportDocx.chunk",
    "document.exportDocx.finish",
    "document.exportDocx.cancel",
];

struct StoredDocument {
    title: String,
    model: Document,
    layout_cache: LayoutCache,
    undo: Vec<Document>,
    redo: Vec<Document>,
}

struct PendingDocxImport {
    transfer_id: String,
    title: String,
    expected_bytes: usize,
    expected_sha256: String,
    next_chunk_index: usize,
    bytes: Vec<u8>,
}

struct PendingDocxExport {\n    transfer_id: String,\n    expected_bytes: usize,\n    expected_sha256: String,\n    next_chunk_index: usize,\n    bytes: Vec<u8>,\n}\n\nstruct EngineError {
    code: &'static str,
    message: &'static str,
    retryable: bool,
}

impl EngineError {
    fn new(code: &'static str, message: &'static str) -> Self {
        Self { code, message, retryable: false }
    }
}

const BRIGHTDESK_DOCUMENT_FONT_BYTES: &[(&str, &[u8])] = &[
    ("Archivo", include_bytes!("../../../../brightdesk-fonts/assets/fonts/Archivo-Variable.ttf")),
    ("Geist Mono", include_bytes!("../../../../brightdesk-fonts/assets/fonts/GeistMono-Variable.ttf")),
    ("Roboto", include_bytes!("../../../../brightdesk-fonts/assets/fonts/Roboto[wdth,wght].ttf")),
    ("Roboto", include_bytes!("../../../../brightdesk-fonts/assets/fonts/Roboto-Italic[wdth,wght].ttf")),
    ("Open Sans", include_bytes!("../../../../brightdesk-fonts/assets/fonts/OpenSans[wdth,wght].ttf")),
    ("Open Sans", include_bytes!("../../../../brightdesk-fonts/assets/fonts/OpenSans-Italic[wdth,wght].ttf")),
    ("IBM Plex Sans", include_bytes!("../../../../brightdesk-fonts/assets/fonts/IBMPlexSans[wdth,wght].ttf")),
    ("IBM Plex Sans", include_bytes!("../../../../brightdesk-fonts/assets/fonts/IBMPlexSans-Italic[wdth,wght].ttf")),
    ("Playfair Display", include_bytes!("../../../../brightdesk-fonts/assets/fonts/PlayfairDisplay[wght].ttf")),
    ("Playfair Display", include_bytes!("../../../../brightdesk-fonts/assets/fonts/PlayfairDisplay-Italic[wght].ttf")),
    ("Carter One", include_bytes!("../../../../brightdesk-fonts/assets/fonts/CarterOne.ttf")),
];

/// Add the Brightdesk-only font families to the process-local WordCraft font database.
/// These are the same licensed TTF assets used by the Pages UI, embedded at build time so
/// native DOCX previews work offline even when the families are not installed on the OS.
fn register_brightdesk_document_fonts() {
    static REGISTERED: OnceLock<()> = OnceLock::new();
    REGISTERED.get_or_init(|| {
        let files = BRIGHTDESK_DOCUMENT_FONT_BYTES
            .iter()
            .map(|(family, bytes)| (bytes.to_vec(), (*family).to_owned()))
            .collect();
        let _ = FontDb::global().add_document_fonts(files);
    });
}

pub struct DocumentEngine {
    documents: BTreeMap<String, StoredDocument>,
    next_document_id: u64,
    pending_docx_import: Option<PendingDocxImport>,\n    pending_docx_export: Option<PendingDocxExport>,\n}

impl DocumentEngine {
    pub fn new() -> Self {
        register_brightdesk_document_fonts();
        Self { documents: BTreeMap::new(), next_document_id: 1, pending_docx_import: None, pending_docx_export: None }
    }

    pub fn handle_line(&mut self, line: &[u8]) -> String {
        if line.len() > MAX_MESSAGE_BYTES {
            return failure_response("invalid-request", "REQUEST_TOO_LARGE", "The request line exceeds the adapter limit.", false);
        }

        let envelope: Value = match serde_json::from_slice(line) {
            Ok(value) => value,
            Err(_) => return failure_response("invalid-request", "REQUEST_INVALID", "The request is not valid JSON.", false),
        };

        let request_id = envelope.get("requestId").and_then(Value::as_str).unwrap_or("invalid-request");
        if !valid_request_id(request_id) {
            return failure_response("invalid-request", "REQUEST_INVALID", "The request identifier is invalid.", false);
        }

        if envelope.get("protocolVersion").and_then(Value::as_u64) != Some(PROTOCOL_VERSION) {
            return failure_response(request_id, "PROTOCOL_VERSION_UNSUPPORTED", "The document-engine protocol version is not supported.", false);
        }

        let Some(operation) = envelope.get("operation").and_then(Value::as_str) else {
            return failure_response(request_id, "REQUEST_INVALID", "The operation name is missing.", false);
        };
        if !OPERATIONS.contains(&operation) {
            return failure_response(request_id, "OPERATION_NOT_SUPPORTED", "The requested document-engine operation is not supported.", false);
        }

        let Some(payload) = envelope.get("payload").filter(|value| value.is_object()) else {
            return failure_response(request_id, "PAYLOAD_INVALID", "The request payload must be a JSON object.", false);
        };
        if payload.to_string().len() > MAX_MESSAGE_BYTES {
            return failure_response(request_id, "PAYLOAD_TOO_LARGE", "The request payload exceeds the adapter limit.", false);
        }

        let dispatched = catch_unwind(AssertUnwindSafe(|| self.dispatch(operation, payload)));
        let response = match dispatched {
            Ok(Ok(result)) => json!({
                "protocolVersion": PROTOCOL_VERSION,
                "requestId": request_id,
                "ok": true,
                "result": result
            }),
            Ok(Err(error)) => failure_value(request_id, error.code, error.message, error.retryable),
            Err(_) => failure_value(request_id, "ENGINE_OPERATION_FAILED", "The document-engine operation could not be completed.", false),
        };

        let encoded = match serde_json::to_string(&response) {
            Ok(value) => value,
            Err(_) => return failure_response(request_id, "RESPONSE_INVALID", "The adapter could not encode its response.", false),
        };
        if encoded.len() > MAX_MESSAGE_BYTES {
            return failure_response(request_id, "RESPONSE_TOO_LARGE", "The response exceeds the adapter limit.", false);
        }
        encoded
    }

    fn dispatch(&mut self, operation: &str, payload: &Value) -> Result<Value, EngineError> {
        match operation {
            "engine.capabilities" => Ok(json!({
                "protocolVersion": PROTOCOL_VERSION,
                "adapterVersion": env!("CARGO_PKG_VERSION"),
                "operations": OPERATIONS,
                "storage": "session-memory",
                "networkAccess": false
            })),
            "document.create" => self.create_document(payload),
            "document.open" => self.open_document(payload),
            "document.snapshot" => self.snapshot_document(payload),
            "document.layout" => self.layout_document(payload),
            "document.render" => self.render_document_page(payload),
            "document.replaceText" => self.replace_text(payload),
            "document.undo" => self.undo_document(payload),
            "document.redo" => self.redo_document(payload),
            "document.close" => self.close_document(payload),
            "document.importDocx.start" => self.import_docx_start(payload),
            "document.importDocx.chunk" => self.import_docx_chunk(payload),
            "document.importDocx.finish" => self.import_docx_finish(payload),
            "document.importDocx.cancel" => self.import_docx_cancel(payload),
            "document.importHtml" => self.import_html_document(payload),
            "document.exportHtml" => self.export_html_document(payload),
            "document.exportDocx" => self.export_docx_document(payload),\n            "document.exportDocx.start" => self.export_docx_start(payload),\n            "document.exportDocx.chunk" => self.export_docx_chunk(payload),\n            "document.exportDocx.finish" => self.export_docx_finish(payload),\n            "document.exportDocx.cancel" => self.export_docx_cancel(payload),
            _ => Err(EngineError::new("OPERATION_NOT_SUPPORTED", "The requested document-engine operation is not supported.")),
        }
    }

    fn import_docx_start(&mut self, payload: &Value) -> Result<Value, EngineError> {
        self.ensure_document_capacity()?;
        if self.pending_docx_import.is_some() {
            return Err(EngineError::new("DOCX_IMPORT_BUSY", "Another retained DOCX import is already in progress."));
        }
        let transfer_id = validated_transfer_id(payload.get("transferId"))?;
        let title = validated_title(payload.get("title"))?;
        let total_bytes = payload.get("totalBytes").and_then(Value::as_u64)
            .and_then(|value| usize::try_from(value).ok())
            .filter(|value| *value > 0 && *value <= MAX_DOCX_IMPORT_BYTES)
            .ok_or_else(|| EngineError::new("DOCX_IMPORT_SIZE_INVALID", "The retained DOCX package size is invalid or exceeds 50 MB."))?;
        let expected_sha256 = validated_sha256(payload.get("sha256"))?;
        self.pending_docx_import = Some(PendingDocxImport {
            transfer_id: transfer_id.to_owned(),
            title,
            expected_bytes: total_bytes,
            expected_sha256,
            next_chunk_index: 0,
            bytes: Vec::with_capacity(total_bytes),
        });
        Ok(json!({ "accepted": true, "maxChunkBytes": MAX_DOCX_IMPORT_CHUNK_BYTES }))
    }

    fn import_docx_chunk(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?;
        let index = payload.get("index").and_then(Value::as_u64)
            .and_then(|value| usize::try_from(value).ok())
            .ok_or_else(|| EngineError::new("DOCX_IMPORT_CHUNK_INVALID", "The retained DOCX chunk index is invalid."))?;
        let encoded = payload.get("dataBase64").and_then(Value::as_str)
            .ok_or_else(|| EngineError::new("DOCX_IMPORT_CHUNK_INVALID", "The retained DOCX chunk must be base64 text."))?;
        if encoded.len() > ((MAX_DOCX_IMPORT_CHUNK_BYTES + 2) / 3) * 4 {
            return Err(EngineError::new("DOCX_IMPORT_CHUNK_TOO_LARGE", "The retained DOCX chunk exceeds 256 KB."));
        }
        let bytes = base64::engine::general_purpose::STANDARD.decode(encoded)
            .map_err(|_| EngineError::new("DOCX_IMPORT_CHUNK_INVALID", "The retained DOCX chunk is not valid base64."))?;
        if bytes.is_empty() || bytes.len() > MAX_DOCX_IMPORT_CHUNK_BYTES {
            return Err(EngineError::new("DOCX_IMPORT_CHUNK_TOO_LARGE", "The retained DOCX chunk must contain 1 to 256 KB."));
        }
        let pending = self.pending_docx_import.as_mut()
            .filter(|pending| pending.transfer_id == transfer_id)
            .ok_or_else(|| EngineError::new("DOCX_IMPORT_NOT_FOUND", "The retained DOCX transfer is not active."))?;
        if index != pending.next_chunk_index {
            return Err(EngineError::new("DOCX_IMPORT_CHUNK_ORDER", "Retained DOCX chunks must arrive once in their original order."));
        }
        if pending.bytes.len().saturating_add(bytes.len()) > pending.expected_bytes {
            return Err(EngineError::new("DOCX_IMPORT_SIZE_MISMATCH", "The retained DOCX transfer exceeds its declared package size."));
        }
        pending.bytes.extend_from_slice(&bytes);
        pending.next_chunk_index = pending.next_chunk_index.saturating_add(1);
        Ok(json!({ "accepted": true, "nextIndex": pending.next_chunk_index }))
    }

    fn import_docx_finish(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?.to_owned();
        let finish_sha256 = validated_sha256(payload.get("sha256"))?;
        if !self.pending_docx_import.as_ref().is_some_and(|pending| pending.transfer_id == transfer_id) {
            return Err(EngineError::new("DOCX_IMPORT_NOT_FOUND", "The retained DOCX transfer is not active."));
        }
        let pending = self.pending_docx_import.take()
            .ok_or_else(|| EngineError::new("DOCX_IMPORT_NOT_FOUND", "The retained DOCX transfer is not active."))?;
        if finish_sha256 != pending.expected_sha256 || pending.bytes.len() != pending.expected_bytes {
            return Err(EngineError::new("DOCX_IMPORT_SIZE_MISMATCH", "The retained DOCX package did not match its declared size or SHA-256 identifier."));
        }
        let actual_sha256 = Sha256::digest(&pending.bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        if actual_sha256 != pending.expected_sha256 {
            return Err(EngineError::new("DOCX_IMPORT_INTEGRITY_FAILED", "The retained DOCX package failed its SHA-256 integrity check."));
        }
        self.ensure_document_capacity()?;
        let model = wordcraft_docx::read(&pending.bytes)
            .map_err(|_| EngineError::new("DOCX_IMPORT_INVALID", "The retained file could not be read as a valid Word document."))?;
        if model.body.len() > 10_000 {
            return Err(EngineError::new("DOCUMENT_TOO_LARGE", "The imported Word document contains too many top-level blocks."));
        }
        let document_id = self.insert_document(pending.title.clone(), model);
        Ok(json!({
            "documentId": document_id,
            "title": pending.title,
            "schemaVersion": 1,
            "importedFrom": "docx"
        }))
    }

    fn import_docx_cancel(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?;
        let cancelled = self.pending_docx_import.as_ref()
            .is_some_and(|pending| pending.transfer_id == transfer_id);
        if cancelled {
            self.pending_docx_import = None;
        }
        Ok(json!({ "cancelled": cancelled }))
    }

    fn import_html_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        self.ensure_document_capacity()?;
        let title = validated_title(payload.get("title"))?;
        let html = payload.get("html").and_then(Value::as_str)
            .ok_or_else(|| EngineError::new("DOCUMENT_HTML_INVALID", "A Pages HTML document is required."))?;
        if html.trim().is_empty() {
            return Err(EngineError::new("DOCUMENT_HTML_INVALID", "The Pages HTML document cannot be empty."));
        }
        if html.len() > MAX_DOCUMENT_HTML_BYTES {
            return Err(EngineError::new("DOCUMENT_HTML_TOO_LARGE", "The Pages HTML document exceeds the 700 KB import limit."));
        }

        let page = validated_pages_section(payload.get("pageSettings"))?;
        let mut model = wordcraft_formats::html::import_on(html, &load_pages_html_image, &page)
            .map_err(|_| EngineError::new("DOCUMENT_HTML_INVALID", "The Pages HTML could not be converted into a WordCraft document."))?;
        model.ensure_nonempty();
        if model.body.len() > 10_000 {
            return Err(EngineError::new("DOCUMENT_TOO_LARGE", "The imported Pages document contains too many top-level blocks."));
        }
        model.core.title = title.clone();
        let document_id = self.insert_document(title.clone(), model);
        Ok(json!({
            "documentId": document_id,
            "title": title,
            "schemaVersion": 1,
            "importedFrom": "html"
        }))
    }

    fn export_html_document(&self, payload: &Value) -> Result<Value, EngineError> {
        let stored = self.get_document(payload)?;
        let html = wordcraft_formats::html::export(&stored.model)
            .map_err(|_| EngineError::new("DOCUMENT_HTML_EXPORT_FAILED", "The native document could not be exported to Pages HTML."))?;
        if html.len() > MAX_DOCUMENT_HTML_BYTES {
            return Err(EngineError::new("DOCUMENT_HTML_TOO_LARGE", "The exported Pages HTML exceeds the 700 KB output limit."));
        }
        Ok(json!({
            "html": html,
            "mediaType": "text/html",
            "schemaVersion": 1
        }))
    }

    fn export_docx_start(&mut self, payload: &Value) -> Result<Value, EngineError> {
        if self.pending_docx_export.is_some() {
            return Err(EngineError::new("DOCX_EXPORT_BUSY", "Another WordCraft DOCX export is already in progress."));
        }
        let transfer_id = validated_transfer_id(payload.get("transferId"))?.to_owned();
        let stored = self.get_document(payload)?;
        let bytes = wordcraft_docx::write(&stored.model)
            .map_err(|_| EngineError::new("DOCUMENT_DOCX_EXPORT_FAILED", "The native document could not be exported as a Word DOCX package."))?;
        if bytes.is_empty() || bytes.len() > MAX_DOCX_EXPORT_BYTES {
            return Err(EngineError::new("DOCUMENT_DOCX_TOO_LARGE", "The Word document exceeds the 50 MB export limit; the document has not been changed."));
        }
        let expected_bytes = bytes.len();
        let expected_sha256 = Sha256::digest(&bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        let chunk_count = expected_bytes.div_ceil(MAX_DOCX_IMPORT_CHUNK_BYTES);
        self.pending_docx_export = Some(PendingDocxExport {
            transfer_id: transfer_id.clone(),
            expected_bytes,
            expected_sha256: expected_sha256.clone(),
            next_chunk_index: 0,
            bytes,
        });
        Ok(json!({
            "accepted": true,
            "transferId": transfer_id,
            "totalBytes": expected_bytes,
            "sha256": expected_sha256,
            "chunkBytes": MAX_DOCX_IMPORT_CHUNK_BYTES,
            "chunkCount": chunk_count
        }))
    }

    fn export_docx_chunk(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?;
        let index = payload.get("index").and_then(Value::as_u64)
            .and_then(|value| usize::try_from(value).ok())
            .ok_or_else(|| EngineError::new("DOCX_EXPORT_CHUNK_INVALID", "The Word DOCX export chunk index is invalid."))?;
        let pending = self.pending_docx_export.as_mut()
            .filter(|pending| pending.transfer_id == transfer_id)
            .ok_or_else(|| EngineError::new("DOCX_EXPORT_NOT_FOUND", "The Word DOCX export transfer is not active."))?;
        if index != pending.next_chunk_index {
            return Err(EngineError::new("DOCX_EXPORT_CHUNK_ORDER", "Word DOCX export chunks must be requested once in their original order."));
        }
        let start = index.saturating_mul(MAX_DOCX_IMPORT_CHUNK_BYTES);
        if start >= pending.expected_bytes {
            return Err(EngineError::new("DOCX_EXPORT_CHUNK_NOT_FOUND", "There are no more Word DOCX export chunks."));
        }
        let end = start.saturating_add(MAX_DOCX_IMPORT_CHUNK_BYTES).min(pending.expected_bytes);
        let encoded = base64::engine::general_purpose::STANDARD.encode(&pending.bytes[start..end]);
        pending.next_chunk_index = pending.next_chunk_index.saturating_add(1);
        Ok(json!({
            "index": index,
            "dataBase64": encoded,
            "nextIndex": pending.next_chunk_index,
            "complete": pending.next_chunk_index == pending.expected_bytes.div_ceil(MAX_DOCX_IMPORT_CHUNK_BYTES)
        }))
    }

    fn export_docx_finish(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?.to_owned();
        let finish_sha256 = validated_sha256(payload.get("sha256"))?;
        let pending = self.pending_docx_export.as_ref()
            .filter(|pending| pending.transfer_id == transfer_id)
            .ok_or_else(|| EngineError::new("DOCX_EXPORT_NOT_FOUND", "The Word DOCX export transfer is not active."))?;
        let required_chunks = pending.expected_bytes.div_ceil(MAX_DOCX_IMPORT_CHUNK_BYTES);
        if pending.next_chunk_index != required_chunks || finish_sha256 != pending.expected_sha256 {
            return Err(EngineError::new("DOCX_EXPORT_INCOMPLETE", "The Word DOCX export has missing chunks or an invalid integrity digest."));
        }
        let completed = self.pending_docx_export.take()
            .ok_or_else(|| EngineError::new("DOCX_EXPORT_NOT_FOUND", "The Word DOCX export transfer is not active."))?;
        Ok(json!({
            "completed": true,
            "totalBytes": completed.expected_bytes,
            "sha256": completed.expected_sha256
        }))
    }

    fn export_docx_cancel(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let transfer_id = validated_transfer_id(payload.get("transferId"))?;
        let cancelled = self.pending_docx_export.as_ref()
            .is_some_and(|pending| pending.transfer_id == transfer_id);
        if cancelled {
            self.pending_docx_export = None;
        }
        Ok(json!({ "cancelled": cancelled }))
    }

    fn export_docx_document(&self, payload: &Value) -> Result<Value, EngineError> {
        let stored = self.get_document(payload)?;
        let bytes = wordcraft_docx::write(&stored.model)
            .map_err(|_| EngineError::new("DOCUMENT_DOCX_EXPORT_FAILED", "The native document could not be exported as a Word DOCX package."))?;
        if bytes.is_empty() || bytes.len() > MAX_DOCUMENT_DOCX_EXPORT_BYTES {
            return Err(EngineError::new("DOCUMENT_DOCX_TOO_LARGE", "The DOCX export exceeds the 700 KB first-pass transfer limit; the document has not been changed."));
        }
        Ok(json!({
            "dataBase64": base64::engine::general_purpose::STANDARD.encode(&bytes),
            "mediaType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "byteLength": bytes.len(),
            "schemaVersion": 1
        }))
    }

    fn create_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        self.ensure_document_capacity()?;
        let title = validated_title(payload.get("title"))?;
        let text = match payload.get("text") {
            None => "",
            Some(value) => value.as_str().ok_or_else(|| EngineError::new("PAYLOAD_INVALID", "Document text must be a string."))?,
        };
        if text.len() > MAX_DOCUMENT_TEXT_BYTES {
            return Err(EngineError::new("DOCUMENT_TOO_LARGE", "The initial document text exceeds the adapter limit."));
        }
        let model = Document::from_text(text);
        let document_id = self.insert_document(title.clone(), model);
        Ok(json!({ "documentId": document_id, "title": title, "schemaVersion": 1 }))
    }

    fn open_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        self.ensure_document_capacity()?;
        let title = validated_title(payload.get("title"))?;
        let model_value = payload.get("model").filter(|value| value.is_object())
            .ok_or_else(|| EngineError::new("DOCUMENT_MODEL_INVALID", "A structured document model is required."))?;
        if !model_value.get("body").is_some_and(Value::is_array) {
            return Err(EngineError::new("DOCUMENT_MODEL_INVALID", "The document model is missing its block body."));
        }
        if model_value.to_string().len() > MAX_MESSAGE_BYTES {
            return Err(EngineError::new("DOCUMENT_TOO_LARGE", "The structured document model exceeds the adapter limit."));
        }
        let model: Document = serde_json::from_value(model_value.clone())
            .map_err(|_| EngineError::new("DOCUMENT_MODEL_INVALID", "The structured document model is not valid."))?;
        if model.body.len() > 10_000 {
            return Err(EngineError::new("DOCUMENT_TOO_LARGE", "The document contains too many top-level blocks."));
        }
        let document_id = self.insert_document(title.clone(), model);
        Ok(json!({ "documentId": document_id, "title": title, "schemaVersion": 1 }))
    }

    fn replace_text(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let document_id = document_id(payload)?;
        let path = if let Some(value) = payload.get("paragraphPath") {
            let components = value.as_array()
                .ok_or_else(|| EngineError::new("PARAGRAPH_PATH_INVALID", "The paragraph path must be an array of non-negative indexes."))?;
            if components.is_empty() || (components.len() - 1) % 3 != 0 || components.len() > 55 {
                return Err(EngineError::new("PARAGRAPH_PATH_INVALID", "The paragraph path must identify a paragraph within the supported table nesting depth."));
            }
            let mut indexes = Vec::with_capacity(components.len());
            for (position, component) in components.iter().enumerate() {
                let index = component.as_u64()
                    .and_then(|value| u32::try_from(value).ok())
                    .ok_or_else(|| EngineError::new("PARAGRAPH_PATH_INVALID", "Paragraph path indexes must be bounded non-negative integers."))?;
                let max = match position % 3 {
                    0 => 9_999,
                    1 => 32_766,
                    _ => 62,
                };
                if index > max {
                    return Err(EngineError::new("PARAGRAPH_PATH_INVALID", "A paragraph path index exceeds its document-model bound."));
                }
                indexes.push(index);
            }
            Path(indexes)
        } else {
            let index = payload.get("paragraphIndex").and_then(Value::as_u64)
                .filter(|value| *value <= 9_999)
                .ok_or_else(|| EngineError::new("PARAGRAPH_INDEX_INVALID", "A bounded top-level paragraph index is required."))?;
            Path::top(index as usize)
        };
        let start = payload.get("startOffset").and_then(Value::as_u64)
            .ok_or_else(|| EngineError::new("TEXT_OFFSET_INVALID", "A byte offset is required."))? as usize;
        let expected = payload.get("expectedText").and_then(Value::as_str)
            .ok_or_else(|| EngineError::new("PAYLOAD_INVALID", "The expected source text must be a string."))?;
        let replacement = payload.get("replacementText").and_then(Value::as_str)
            .ok_or_else(|| EngineError::new("PAYLOAD_INVALID", "The replacement text must be a string."))?;
        if expected.is_empty() || expected.len() > MAX_DOCUMENT_TEXT_BYTES || replacement.len() > MAX_DOCUMENT_TEXT_BYTES {
            return Err(EngineError::new("TEXT_CONTENT_TOO_LARGE", "The expected and replacement text must be bounded, and expected text cannot be empty."));
        }
        if !valid_edit_text(expected) || !valid_edit_text(replacement) {
            return Err(EngineError::new("TEXT_CONTENT_INVALID", "Text cannot contain object markers or unsupported control characters."));
        }
        let end = start.checked_add(expected.len())
            .ok_or_else(|| EngineError::new("TEXT_OFFSET_INVALID", "The text range is invalid."))?;

        let stored = self.documents.get_mut(document_id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))?;
        let props: CharProps = {
            let paragraph = stored.model.para(StoryRef::Body, &path)
                .ok_or_else(|| EngineError::new("PARAGRAPH_NOT_FOUND", "The requested paragraph path does not identify an editable paragraph."))?;
            if paragraph.text.get(start..end) != Some(expected) {
                return Err(EngineError::new("TEXT_EXPECTATION_MISMATCH", "The document text no longer matches the expected source range."));
            }
            if paragraph.objects_with_offsets().any(|(offset, _)| offset >= start && offset < end) {
                return Err(EngineError::new("TEXT_RANGE_UNSUPPORTED", "Text replacement cannot include inline objects."));
            }
            let run = paragraph.run_ranges().find(|(range, _)| range.start <= start && end <= range.end);
            let Some((_, run_props)) = run else {
                return Err(EngineError::new("TEXT_RANGE_UNSUPPORTED", "Text replacement must stay inside one existing formatted run."));
            };
            (*run_props).clone()
        };

        // Mutate a private clone first: an error never partially changes the live session model.
        let mut edited = stored.model.clone();
        let first = Pos::new(StoryRef::Body, path.clone(), start);
        let last = Pos::new(StoryRef::Body, path.clone(), end);
        edited.delete_range(&first, &last)
            .map_err(|_| EngineError::new("TEXT_EDIT_REJECTED", "The document engine rejected the selected text range."))?;
        if !replacement.is_empty() {
            edited.insert_text(&first, replacement, &props)
                .map_err(|_| EngineError::new("TEXT_EDIT_REJECTED", "The replacement text could not be inserted."))?;
        }

        stored.undo.push(stored.model.clone());
        if stored.undo.len() > MAX_HISTORY_STEPS {
            stored.undo.remove(0);
        }
        stored.redo.clear();
        stored.model = edited;
        stored.layout_cache.clear();
        Ok(json!({
            "changed": true,
            "paragraphPath": path.0,
            "startOffset": start,
            "endOffset": start + replacement.len(),
            "canUndo": true,
            "canRedo": false
        }))
    }

    fn undo_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let document_id = document_id(payload)?;
        let stored = self.documents.get_mut(document_id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))?;
        let changed = if let Some(previous) = stored.undo.pop() {
            stored.redo.push(stored.model.clone());
            stored.model = previous;
            stored.layout_cache.clear();
            true
        } else {
            false
        };
        Ok(json!({ "changed": changed, "canUndo": !stored.undo.is_empty(), "canRedo": !stored.redo.is_empty() }))
    }

    fn redo_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let document_id = document_id(payload)?;
        let stored = self.documents.get_mut(document_id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))?;
        let changed = if let Some(next) = stored.redo.pop() {
            stored.undo.push(stored.model.clone());
            stored.model = next;
            stored.layout_cache.clear();
            true
        } else {
            false
        };
        Ok(json!({ "changed": changed, "canUndo": !stored.undo.is_empty(), "canRedo": !stored.redo.is_empty() }))
    }

    fn close_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let id = document_id(payload)?;
        let removed = self.documents.remove(id).is_some();
        Ok(json!({ "closed": removed }))
    }

    fn ensure_document_capacity(&self) -> Result<(), EngineError> {
        if self.documents.len() >= MAX_OPEN_DOCUMENTS {
            return Err(EngineError::new("SESSION_DOCUMENT_LIMIT", "Close a preview document before opening another one in this engine session."));
        }
        Ok(())
    }

    fn snapshot_document(&self, payload: &Value) -> Result<Value, EngineError> {
        let stored = self.get_document(payload)?;
        let model = serde_json::to_value(&stored.model)
            .map_err(|_| EngineError::new("DOCUMENT_SNAPSHOT_FAILED", "The document model could not be serialised."))?;
        Ok(json!({
            "schemaVersion": 1,
            "title": stored.title,
            "model": model
        }))
    }

    fn layout_document(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let document_id = document_id(payload)?;
        let stored = self.documents.get_mut(document_id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))?;

        // Font discovery and text shaping are performed locally by the pinned Rust font engine.
        let _font_database = FontDb::global();
        let layout_result = layout(&stored.model, &mut stored.layout_cache, &LayoutOptions::default());
        let page_count = layout_result.pages.len();
        let pages: Vec<Value> = layout_result.pages.iter().take(MAX_LAYOUT_PAGE_SUMMARIES).map(|page| {
            json!({
                "number": page.number,
                "widthPoints": page.w,
                "heightPoints": page.h
            })
        }).collect();

        Ok(json!({
            "pageCount": page_count,
            "pages": pages,
            "pagesTruncated": page_count > MAX_LAYOUT_PAGE_SUMMARIES,
            "layoutMilliseconds": layout_result.ms,
            "textBoxes": layout_result.text_boxes
        }))
    }

    fn render_document_page(&mut self, payload: &Value) -> Result<Value, EngineError> {
        let document_id = document_id(payload)?;
        let page_index = payload.get("pageIndex").and_then(Value::as_u64).unwrap_or(0) as usize;
        let scale = payload.get("scale").and_then(Value::as_f64).unwrap_or(1.0) as f32;
        if !scale.is_finite() || !(0.25..=1.5).contains(&scale) {
            return Err(EngineError::new("RENDER_SCALE_INVALID", "The preview scale must be between 0.25 and 1.5."));
        }

        let stored = self.documents.get_mut(document_id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))?;
        let _font_database = FontDb::global();
        let layout_result = layout(&stored.model, &mut stored.layout_cache, &LayoutOptions::default());
        let page = layout_result.pages.get(page_index)
            .ok_or_else(|| EngineError::new("PAGE_NOT_FOUND", "The requested page does not exist."))?;

        let pixel_width = (page.w * scale).ceil().max(1.0) as u64;
        let pixel_height = (page.h * scale).ceil().max(1.0) as u64;
        if pixel_width.saturating_mul(pixel_height) > 1_500_000 {
            return Err(EngineError::new("RENDER_BUDGET_EXCEEDED", "The requested page preview exceeds the pixel budget."));
        }

        let rendered = render_page(&stored.model, page, scale, &RenderOptions::default());
        let png = rendered.to_png();
        if png.is_empty() {
            return Err(EngineError::new("RENDER_FAILED", "The page could not be rendered."));
        }
        if png.len() > MAX_RENDER_PNG_BYTES {
            return Err(EngineError::new("RENDER_TOO_LARGE", "The PNG preview exceeds the response budget."));
        }
        let data_base64 = base64::engine::general_purpose::STANDARD.encode(&png);
        Ok(json!({
            "mediaType": "image/png",
            "width": rendered.width,
            "height": rendered.height,
            "dataBase64": data_base64
        }))
    }

    fn insert_document(&mut self, title: String, model: Document) -> String {
        let document_id = format!("pages-doc-{:06}", self.next_document_id);
        self.next_document_id = self.next_document_id.saturating_add(1);
        self.documents.insert(document_id.clone(), StoredDocument {
            title,
            model,
            layout_cache: LayoutCache::new(),
            undo: Vec::new(),
            redo: Vec::new(),
        });
        document_id
    }

    fn get_document<'a>(&'a self, payload: &Value) -> Result<&'a StoredDocument, EngineError> {
        let id = document_id(payload)?;
        self.documents.get(id)
            .ok_or_else(|| EngineError::new("DOCUMENT_NOT_FOUND", "The requested document is not open in this adapter session."))
    }
}

impl Default for DocumentEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn valid_edit_text(value: &str) -> bool {
    !value.contains('\u{fffc}')
        && !value.chars().any(|character| character.is_control() && !matches!(character, '
' | '\r' | '\t'))
}

fn load_pages_html_image(source: &str) -> Option<Arc<Vec<u8>>> {
    let (header, encoded) = source.split_once(',')?;
    let header = header.to_ascii_lowercase();
    let mime = header.strip_prefix("data:")?.strip_suffix(";base64")?;
    if !matches!(mime, "image/png" | "image/jpeg" | "image/gif" | "image/webp")
        || encoded.is_empty()
        || encoded.len() > MAX_DOCUMENT_HTML_BYTES
    {
        return None;
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).ok()?;
    if bytes.is_empty() || bytes.len() > MAX_DOCUMENT_HTML_BYTES {
        return None;
    }
    Some(Arc::new(bytes))
}

fn validated_pages_section(value: Option<&Value>) -> Result<SectionProps, EngineError> {
    let settings = value.filter(|value| value.is_object())
        .ok_or_else(|| EngineError::new("PAGE_SETTINGS_INVALID", "Valid Pages page settings are required for HTML import."))?;
    let size = settings.get("size").and_then(Value::as_str)
        .ok_or_else(|| EngineError::new("PAGE_SETTINGS_INVALID", "The Pages paper size is invalid."))?;
    let orientation = settings.get("orientation").and_then(Value::as_str)
        .ok_or_else(|| EngineError::new("PAGE_SETTINGS_INVALID", "The Pages page orientation is invalid."))?;
    let margin = settings.get("margin").and_then(Value::as_str)
        .ok_or_else(|| EngineError::new("PAGE_SETTINGS_INVALID", "The Pages margin preset is invalid."))?;

    let (mut width, mut height) = match size {
        "A4" => (595.5, 842.25),
        "Letter" => (612.0, 792.0),
        "Legal" => (612.0, 1008.0),
        _ => return Err(EngineError::new("PAGE_SETTINGS_INVALID", "The Pages paper size is not supported.")),
    };
    let landscape = match orientation {
        "portrait" => false,
        "landscape" => true,
        _ => return Err(EngineError::new("PAGE_SETTINGS_INVALID", "The Pages page orientation is not supported.")),
    };
    let margin_points = match margin {
        "narrow" => 36.0,
        "normal" => 72.0,
        "moderate" => 54.0,
        "wide" => 108.0,
        _ => return Err(EngineError::new("PAGE_SETTINGS_INVALID", "The Pages margin preset is not supported.")),
    };
    if landscape {
        std::mem::swap(&mut width, &mut height);
    }
    let mut page = SectionProps::default();
    page.page_w = width;
    page.page_h = height;
    page.landscape = landscape;
    page.margin_top = margin_points;
    page.margin_bottom = margin_points;
    page.margin_left = margin_points;
    page.margin_right = margin_points;
    Ok(page)
}

fn validated_transfer_id(value: Option<&Value>) -> Result<&str, EngineError> {
    value.and_then(Value::as_str)
        .filter(|value| (16..=64).contains(&value.len())
            && value.bytes().all(|byte| byte.is_ascii_hexdigit() || byte == b'-'))
        .ok_or_else(|| EngineError::new("DOCX_IMPORT_ID_INVALID", "A valid retained DOCX transfer identifier is required."))
}

fn validated_sha256(value: Option<&Value>) -> Result<String, EngineError> {
    let digest = value.and_then(Value::as_str)
        .filter(|value| value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .ok_or_else(|| EngineError::new("DOCX_IMPORT_HASH_INVALID", "A 64-character SHA-256 digest is required."))?;
    Ok(digest.to_ascii_lowercase())
}

fn validated_title(value: Option<&Value>) -> Result<String, EngineError> {
    let title = match value {
        None => "Untitled document",
        Some(value) => value.as_str().ok_or_else(|| EngineError::new("PAYLOAD_INVALID", "The document title must be a string."))?,
    };
    let title = title.trim();
    if title.is_empty() || title.len() > 256 || title.chars().any(char::is_control) {
        return Err(EngineError::new("DOCUMENT_TITLE_INVALID", "The document title must contain 1 to 256 printable characters."));
    }
    Ok(title.to_owned())
}

fn document_id(payload: &Value) -> Result<&str, EngineError> {
    payload.get("documentId").and_then(Value::as_str)
        .filter(|value| value.len() <= 64 && value.starts_with("pages-doc-") && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-'))
        .ok_or_else(|| EngineError::new("DOCUMENT_ID_INVALID", "A valid Pages document identifier is required."))
}

fn valid_request_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value.as_bytes()[0].is_ascii_alphanumeric()
        && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b':' | b'-'))
}

fn failure_value(request_id: &str, code: &str, message: &str, retryable: bool) -> Value {
    json!({
        "protocolVersion": PROTOCOL_VERSION,
        "requestId": request_id,
        "ok": false,
        "error": {
            "code": code,
            "message": message,
            "retryable": retryable
        }
    })
}

fn failure_response(request_id: &str, code: &str, message: &str, retryable: bool) -> String {
    failure_value(request_id, code, message, retryable).to_string()
}
