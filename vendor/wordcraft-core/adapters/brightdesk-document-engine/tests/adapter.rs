use base64::Engine as _;
use brightdesk_document_engine::DocumentEngine;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use wordcraft_fonts::FontDb;
use std::sync::Arc;
use wordcraft_doc::{Block, Document, Paragraph, Table};

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

const CUSTOM_XML_DATA: &str = "<?xml version=\"1.0\"?><c:customer xmlns:c=\"urn:original:customer\"><c:name>Atlas Studios</c:name><c:ref>CASE-17</c:ref></c:customer>";
const CUSTOM_XML_PROPS: &str = r#"<ds:datastoreItem xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml" ds:itemID="{22222222-2222-2222-2222-222222222222}"><ds:schemaRefs><ds:schemaRef ds:uri="urn:original:customer"/></ds:schemaRefs></ds:datastoreItem>"#;
const CUSTOM_XML_ITEM_RELS: &str = r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="properties" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>"#;

fn custom_xml_docx_fixture() -> Vec<u8> {
    let content_types = r#"<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>"#;
    let root_rels = r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="office" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>"#;
    let document = r#"<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Independent edit.</w:t></w:r></w:p><w:p><w:sdt><w:sdtPr><w:id w:val="42"/><w:dataBinding w:xpath="/c:customer/c:name" w:prefixMappings="xmlns:c='urn:original:customer'" w:storeItemID="{22222222-2222-2222-2222-222222222222}"/><w:text/></w:sdtPr><w:sdtContent><w:r><w:t>Atlas Studios</w:t></w:r></w:sdtContent></w:sdt></w:p></w:body></w:document>"#;
    let document_rels = r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="data" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/></Relationships>"#;

    let entries: [(&str, &[u8]); 7] = [
        ("[Content_Types].xml", content_types.as_bytes()),
        ("_rels/.rels", root_rels.as_bytes()),
        ("word/document.xml", document.as_bytes()),
        ("word/_rels/document.xml.rels", document_rels.as_bytes()),
        ("customXml/item1.xml", CUSTOM_XML_DATA.as_bytes()),
        ("customXml/itemProps1.xml", CUSTOM_XML_PROPS.as_bytes()),
        ("customXml/_rels/item1.xml.rels", CUSTOM_XML_ITEM_RELS.as_bytes())
    ];
    let mut archive = craft_zip::Writer::new();
    for (name, bytes) in entries {
        archive.add(name, bytes, craft_zip::Compression::Deflated).expect("DOCX fixture ZIP entry");
    }
    archive.finish().expect("DOCX fixture ZIP package")
}

fn engine() -> DocumentEngine {
    let _ = FontDb::init_test_fonts();
    DocumentEngine::new()
}

fn send(engine: &mut DocumentEngine, id: &str, operation: &str, payload: Value) -> Value {
    let line = json!({
        "protocolVersion": 1,
        "requestId": id,
        "operation": operation,
        "payload": payload
    }).to_string();
    serde_json::from_str(&engine.handle_line(line.as_bytes())).expect("adapter returns JSON")
}

fn result(value: &Value) -> &Value {
    assert_eq!(value["ok"], true, "adapter failed: {value}");
    &value["result"]
}

fn created_id(engine: &mut DocumentEngine) -> String {
    let response = send(engine, "create-1", "document.create", json!({
        "title": "Brightdesk test",
        "text": "A locally rendered page.\nA second paragraph."
    }));
    result(&response)["documentId"].as_str().expect("document id").to_owned()
}

#[test]
fn reports_only_the_brightdesk_owned_operations_that_the_adapter_implements() {
    let mut engine = engine();
    let response = send(&mut engine, "caps-1", "engine.capabilities", json!({}));
    let operations = result(&response)["operations"].as_array().expect("operation list");
    assert_eq!(operations, &vec![
        json!("engine.capabilities"),
        json!("document.create"),
        json!("document.open"),
        json!("document.snapshot"),
        json!("document.layout"),
        json!("document.render"),
        json!("document.replaceText"),
        json!("document.undo"),
        json!("document.redo"),
        json!("document.close"),
        json!("document.importDocx.start"),
        json!("document.importDocx.chunk"),
        json!("document.importDocx.finish"),
        json!("document.importDocx.cancel"),
        json!("document.importHtml"),
        json!("document.exportHtml"),
        json!("document.exportDocx"),
        json!("document.exportDocx.start"),
        json!("document.exportDocx.chunk"),
        json!("document.exportDocx.finish"),
        json!("document.exportDocx.cancel"),
    ]);
}

#[test]
fn creates_a_document_and_returns_a_stable_session_identifier() {
    let mut engine = engine();
    let response = send(&mut engine, "create-1", "document.create", json!({
        "title": "Report",
        "text": "First line\nSecond line"
    }));
    let value = result(&response);
    assert_eq!(value["title"], "Report");
    assert!(value["documentId"].as_str().is_some_and(|id| id.starts_with("pages-doc-")));
}

#[test]
fn snapshots_a_document_model_and_reopens_it_without_flattening_the_model() {
    let mut engine = engine();
    let original_id = created_id(&mut engine);
    let snapshot = send(&mut engine, "snapshot-1", "document.snapshot", json!({"documentId": original_id}));
    let snapshot = result(&snapshot);
    assert_eq!(snapshot["schemaVersion"], 1);
    assert!(snapshot["model"].is_object());
    assert!(snapshot["model"]["body"].is_array());

    let opened = send(&mut engine, "open-1", "document.open", json!({
        "title": snapshot["title"],
        "model": snapshot["model"]
    }));
    let reopened_id = result(&opened)["documentId"].as_str().expect("new document id");
    let reopened = send(&mut engine, "snapshot-2", "document.snapshot", json!({"documentId": reopened_id}));
    assert_eq!(result(&reopened)["model"], snapshot["model"]);
}

#[test]
fn lays_out_a_document_into_pages_using_the_bundled_font_database() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let response = send(&mut engine, "layout-1", "document.layout", json!({"documentId": id}));
    let layout = result(&response);
    assert_eq!(layout["pageCount"].as_u64(), Some(1));
    assert!(layout["pages"][0]["widthPoints"].as_f64().is_some_and(|value| value > 0.0));
    assert!(layout["pages"][0]["heightPoints"].as_f64().is_some_and(|value| value > 0.0));
}

#[test]
fn renders_a_page_to_a_bounded_png_preview() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let response = send(&mut engine, "render-1", "document.render", json!({
        "documentId": id,
        "pageIndex": 0,
        "scale": 0.5
    }));
    let rendered = result(&response);
    assert_eq!(rendered["mediaType"], "image/png");
    let encoded = rendered["dataBase64"].as_str().expect("PNG data");
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).expect("valid base64");
    assert!(bytes.starts_with(&[137, 80, 78, 71, 13, 10, 26, 10]));
    assert!(bytes.len() <= 700 * 1024);
}

#[test]
fn rejects_unknown_operations_invalid_document_models_and_missing_document_ids() {
    let mut engine = engine();
    let unknown = send(&mut engine, "bad-op", "document.delete", json!({}));
    assert_eq!(unknown["ok"], false);
    assert_eq!(unknown["error"]["code"], "OPERATION_NOT_SUPPORTED");

    let invalid = send(&mut engine, "bad-model", "document.open", json!({"model": {"schemaVersion": 99}}));
    assert_eq!(invalid["ok"], false);
    assert_eq!(invalid["error"]["code"], "DOCUMENT_MODEL_INVALID");

    let missing = send(&mut engine, "missing-doc", "document.snapshot", json!({"documentId": "pages-doc-999999"}));
    assert_eq!(missing["ok"], false);
    assert_eq!(missing["error"]["code"], "DOCUMENT_NOT_FOUND");
}

#[test]
fn rejects_oversized_lines_and_malformed_envelopes_without_panicking() {
    let mut engine = engine();
    let oversized = vec![b'x'; 1024 * 1024 + 1];
    let response: Value = serde_json::from_str(&engine.handle_line(&oversized)).expect("bounded error response");
    assert_eq!(response["ok"], false);
    assert_eq!(response["error"]["code"], "REQUEST_TOO_LARGE");

    let malformed: Value = serde_json::from_str(&engine.handle_line(b"{not-json")).expect("parse error response");
    assert_eq!(malformed["ok"], false);
    assert_eq!(malformed["error"]["code"], "REQUEST_INVALID");
}

fn open_document_model(engine: &mut DocumentEngine, model: Document) -> String {
    let response = send(engine, "open-run-doc", "document.open", json!({
        "title": "Formatted fixture",
        "model": serde_json::to_value(model).expect("model serializes")
    }));
    result(&response)["documentId"].as_str().expect("opened document identifier").to_owned()
}

fn snapshot_model(engine: &mut DocumentEngine, id: &str, request_id: &str) -> Document {
    let response = send(engine, request_id, "document.snapshot", json!({"documentId": id}));
    serde_json::from_value(result(&response)["model"].clone()).expect("structured model deserializes")
}

#[test]
fn replaces_text_inside_one_existing_run_and_preserves_that_runs_character_formatting() {
    let mut engine = engine();
    let mut model = Document::from_text("Hello world");
    if let Block::Para(paragraph) = Arc::make_mut(&mut model.body[0]) {
        paragraph.format(6, 11, &|properties| properties.bold = Some(true)).expect("format source run");
    } else {
        panic!("fixture must start with a paragraph");
    }
    let id = open_document_model(&mut engine, model);

    let edited = send(&mut engine, "replace-1", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 6,
        "expectedText": "world",
        "replacementText": "Brightdesk"
    }));
    assert_eq!(result(&edited)["changed"], true);
    assert_eq!(result(&edited)["endOffset"], 16);

    let saved = snapshot_model(&mut engine, &id, "replace-snapshot");
    let paragraph = saved.body[0].as_para().expect("body paragraph");
    assert_eq!(paragraph.text, "Hello Brightdesk");
    assert_eq!(paragraph.props_of_char(6).bold, Some(true));
}

#[test]
fn replaces_multibyte_text_using_utf8_byte_offsets() {
    let mut engine = engine();
    let id = open_document_model(&mut engine, Document::from_text("A café"));
    let edited = send(&mut engine, "unicode-edit", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 2,
        "expectedText": "café",
        "replacementText": "🙂"
    }));
    assert_eq!(result(&edited)["changed"], true);
    let model = snapshot_model(&mut engine, &id, "unicode-snapshot");
    assert_eq!(model.body[0].as_para().expect("paragraph").text, "A 🙂");
}

#[test]
fn undo_and_redo_restore_the_complete_structured_document_model() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let edited = send(&mut engine, "history-edit", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 0,
        "expectedText": "A locally",
        "replacementText": "A Brightdesk"
    }));
    assert_eq!(result(&edited)["canUndo"], true);
    assert_eq!(result(&edited)["canRedo"], false);
    assert_eq!(snapshot_model(&mut engine, &id, "history-edited").body[0].as_para().expect("paragraph").text,
        "A Brightdesk rendered page.");

    let undone = send(&mut engine, "history-undo", "document.undo", json!({"documentId": id}));
    assert_eq!(result(&undone)["changed"], true);
    assert_eq!(result(&undone)["canUndo"], false);
    assert_eq!(result(&undone)["canRedo"], true);
    assert_eq!(snapshot_model(&mut engine, &id, "history-undone").body[0].as_para().expect("paragraph").text,
        "A locally rendered page.");

    let redone = send(&mut engine, "history-redo", "document.redo", json!({"documentId": id}));
    assert_eq!(result(&redone)["changed"], true);
    assert_eq!(snapshot_model(&mut engine, &id, "history-redone").body[0].as_para().expect("paragraph").text,
        "A Brightdesk rendered page.");
}

#[test]
fn rejects_stale_text_ranges_and_replacements_that_cross_formatted_run_boundaries() {
    let mut engine = engine();
    let mut model = Document::from_text("Hello world");
    if let Block::Para(paragraph) = Arc::make_mut(&mut model.body[0]) {
        paragraph.format(0, 5, &|properties| properties.bold = Some(true)).expect("format first run");
    }
    let id = open_document_model(&mut engine, model);

    let stale = send(&mut engine, "stale-range", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 6,
        "expectedText": "earth",
        "replacementText": "Brightdesk"
    }));
    assert_eq!(stale["ok"], false);
    assert_eq!(stale["error"]["code"], "TEXT_EXPECTATION_MISMATCH");

    let across_runs = send(&mut engine, "cross-run", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 3,
        "expectedText": "lo world",
        "replacementText": "Brightdesk"
    }));
    assert_eq!(across_runs["ok"], false);
    assert_eq!(across_runs["error"]["code"], "TEXT_RANGE_UNSUPPORTED");

    let unchanged = snapshot_model(&mut engine, &id, "range-still-unchanged");
    assert_eq!(unchanged.body[0].as_para().expect("paragraph").text, "Hello world");
    let no_undo = send(&mut engine, "empty-undo", "document.undo", json!({"documentId": id}));
    assert_eq!(result(&no_undo)["changed"], false);
}


#[test]
fn closing_a_temporary_document_releases_its_session_slot_and_invalidates_its_id() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let closed = send(&mut engine, "close-1", "document.close", json!({"documentId": id}));
    assert_eq!(result(&closed)["closed"], true);

    let closed_again = send(&mut engine, "close-2", "document.close", json!({"documentId": id}));
    assert_eq!(result(&closed_again)["closed"], false);

    let snapshot = send(&mut engine, "after-close", "document.snapshot", json!({"documentId": id}));
    assert_eq!(snapshot["ok"], false);
    assert_eq!(snapshot["error"]["code"], "DOCUMENT_NOT_FOUND");
}

#[test]
fn engine_caps_open_session_documents_and_releases_capacity_on_close() {
    let mut engine = engine();
    let mut ids = Vec::new();
    for index in 0..4 {
        let response = send(&mut engine, &format!("capacity-{index}"), "document.create", json!({
            "title": format!("Preview {index}"),
            "text": "Temporary page preview"
        }));
        ids.push(result(&response)["documentId"].as_str().expect("document id").to_owned());
    }

    let limited = send(&mut engine, "capacity-over", "document.create", json!({"title": "One more"}));
    assert_eq!(limited["ok"], false);
    assert_eq!(limited["error"]["code"], "SESSION_DOCUMENT_LIMIT");

    let release = send(&mut engine, "capacity-close", "document.close", json!({"documentId": ids[0]}));
    assert_eq!(result(&release)["closed"], true);
    let reopened = send(&mut engine, "capacity-reuse", "document.create", json!({"title": "Replacement preview"}));
    assert_eq!(result(&reopened)["title"], "Replacement preview");
}


#[test]
fn native_engine_registers_brightdesk_font_families_for_offline_layout() {
    let _engine = engine();
    let fonts = FontDb::global();
    for family in [
        "Archivo",
        "Geist Mono",
        "Roboto",
        "Open Sans",
        "IBM Plex Sans",
        "Playfair Display",
        "Carter One",
    ] {
        assert!(fonts.is_loaded(family), "Brightdesk bundled font family {family:?} was not registered");
    }
}

#[test]
fn imports_a_retained_docx_package_through_ordered_chunks_and_preserves_its_document_model() {
    let mut engine = engine();
    let original = Document::from_text("Imported through the WordCraft DOCX reader.");
    let package = wordcraft_docx::write(&original).expect("DOCX fixture serializes");
    let sha256 = sha256_hex(&package);
    let transfer_id = "12345678-1234-1234-1234-123456789abc";

    let started = send(&mut engine, "docx-start", "document.importDocx.start", json!({
        "transferId": transfer_id,
        "title": "Retained source",
        "totalBytes": package.len(),
        "sha256": sha256
    }));
    assert_eq!(result(&started)["accepted"], true);

    for (index, chunk) in package.chunks(48 * 1024).enumerate() {
        let appended = send(&mut engine, &format!("docx-chunk-{index}"), "document.importDocx.chunk", json!({
            "transferId": transfer_id,
            "index": index,
            "dataBase64": base64::engine::general_purpose::STANDARD.encode(chunk)
        }));
        assert_eq!(result(&appended)["accepted"], true);
    }

    let finished = send(&mut engine, "docx-finish", "document.importDocx.finish", json!({
        "transferId": transfer_id,
        "sha256": sha256
    }));
    let document_id = result(&finished)["documentId"].as_str().expect("imported document id");
    assert_eq!(result(&finished)["importedFrom"], "docx");

    let snapshot = send(&mut engine, "docx-snapshot", "document.snapshot", json!({"documentId": document_id}));
    let imported: Document = serde_json::from_value(result(&snapshot)["model"].clone()).expect("imported WordCraft model");
    assert_eq!(imported.body[0].as_para().expect("first paragraph").text, "Imported through the WordCraft DOCX reader.");
}


#[test]
fn retained_docx_import_rejects_out_of_order_chunks_and_preserves_the_active_transfer() {
    let mut engine = engine();
    let transfer_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    let first_bytes = b"first chunk";
    let sha256 = sha256_hex(b"first chunksecond chunk");

    let started = send(&mut engine, "order-start", "document.importDocx.start", json!({
        "transferId": transfer_id,
        "title": "Ordered source",
        "totalBytes": b"first chunksecond chunk".len(),
        "sha256": sha256
    }));
    assert_eq!(result(&started)["accepted"], true);

    let out_of_order = send(&mut engine, "order-bad", "document.importDocx.chunk", json!({
        "transferId": transfer_id,
        "index": 1,
        "dataBase64": base64::engine::general_purpose::STANDARD.encode(first_bytes)
    }));
    assert_eq!(out_of_order["ok"], false);
    assert_eq!(out_of_order["error"]["code"], "DOCX_IMPORT_CHUNK_ORDER");

    let cancelled = send(&mut engine, "order-cancel", "document.importDocx.cancel", json!({
        "transferId": transfer_id
    }));
    assert_eq!(result(&cancelled)["cancelled"], true);
}


#[test]
fn imports_brightdesk_pages_html_into_formatted_wordcraft_paragraphs_and_tables() {
    let mut engine = engine();
    let html = r#"
      <html><head><title>Quarterly report</title></head><body>
        <h1>Quarterly report</h1>
        <p>A <strong>bold</strong> value and <em>italic</em> text.</p>
        <table><tr><th>Product</th><th>Sales</th></tr><tr><td>Pages</td><td>42</td></tr></table>
      </body></html>
    "#;
    let response = send(&mut engine, "html-import-1", "document.importHtml", json!({
        "title": "Quarterly report",
        "html": html,
        "pageSettings": { "size": "A4", "orientation": "landscape", "margin": "narrow" }
    }));
    assert_eq!(result(&response)["importedFrom"], "html");
    let id = result(&response)["documentId"].as_str().expect("imported document id").to_owned();
    let snapshot = send(&mut engine, "html-snapshot-1", "document.snapshot", json!({"documentId": id}));
    let model: Document = serde_json::from_value(result(&snapshot)["model"].clone()).expect("HTML became a WordCraft document");

    let paragraphs: Vec<_> = model.body.iter().filter_map(|block| block.as_para()).collect();
    assert!(paragraphs.iter().any(|paragraph| paragraph.text == "Quarterly report"));
    let formatted = paragraphs.iter().find(|paragraph| paragraph.text.contains("bold")).expect("formatted paragraph");
    assert!(formatted.runs.iter().any(|run| run.props.bold == Some(true)), "bold HTML must remain a formatted WordCraft run");
    assert!(formatted.runs.iter().any(|run| run.props.italic == Some(true)), "italic HTML must remain a formatted WordCraft run");
    assert!(model.last_section.landscape);
    assert!(model.last_section.page_w > model.last_section.page_h);
    assert_eq!(model.last_section.margin_left, 36.0);
    assert_eq!(model.last_section.margin_right, 36.0);

    let table = model.body.iter().find_map(|block| block.as_table()).expect("HTML table becomes a native WordCraft table");
    assert_eq!(table.rows.len(), 2);
    let first_cell = table.rows[1].cells[0].blocks.iter().find_map(|block| block.as_para()).expect("table cell paragraph");
    assert_eq!(first_cell.text, "Pages");
}

#[test]
fn exports_a_native_wordcraft_document_back_to_bounded_pages_html() {
    let mut engine = engine();
    let html = r#"<h1>Quarterly report</h1><p>A <strong>bold</strong> value and <em>italic</em> text.</p><table><tr><td>Pages</td><td>42</td></tr></table>"#;
    let imported = send(&mut engine, "roundtrip-import", "document.importHtml", json!({
        "title": "Quarterly report",
        "html": html,
        "pageSettings": { "size": "A4", "orientation": "portrait", "margin": "normal" }
    }));
    let id = result(&imported)["documentId"].as_str().expect("imported document id").to_owned();

    let exported = send(&mut engine, "roundtrip-export", "document.exportHtml", json!({
        "documentId": id
    }));
    let exported = result(&exported);
    assert_eq!(exported["mediaType"], "text/html");
    let exported_html = exported["html"].as_str().expect("exported HTML");
    assert!(exported_html.len() <= 700 * 1024);
    assert!(exported_html.contains("Quarterly report"));
    assert!(exported_html.contains("bold"));
    assert!(exported_html.contains("Pages"));
    assert!(exported_html.to_ascii_lowercase().contains("<table"));

    let reopened = send(&mut engine, "roundtrip-reimport", "document.importHtml", json!({
        "title": "Round-trip report",
        "html": exported_html,
        "pageSettings": { "size": "A4", "orientation": "portrait", "margin": "normal" }
    }));
    let reopened_id = result(&reopened)["documentId"].as_str().expect("round-trip document id");
    let snapshot = send(&mut engine, "roundtrip-snapshot", "document.snapshot", json!({
        "documentId": reopened_id
    }));
    let model: Document = serde_json::from_value(result(&snapshot)["model"].clone())
        .expect("round-trip document model");
    assert!(model.body.iter().any(|block| block.as_para().is_some_and(|p| p.text == "Quarterly report")));
    assert!(model.body.iter().find_map(|block| block.as_table()).is_some());
}

#[test]
fn rejects_oversized_pages_html_before_importing_a_document() {
    let mut engine = engine();
    let html = format!("<p>{}</p>", "x".repeat(700 * 1024));
    let response = send(&mut engine, "html-too-large", "document.importHtml", json!({
        "title": "Oversized",
        "html": html
    }));
    assert_eq!(response["ok"], false);
    assert_eq!(response["error"]["code"], "DOCUMENT_HTML_TOO_LARGE");
}


#[test]
fn imports_embedded_raster_data_images_without_fetching_external_resources() {
    let mut engine = engine();
    let html = r#"<p>Logo: <img alt="Brightdesk mark" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/mioAAAAASUVORK5CYII="></p><p><img alt="Remote image" src="https://example.invalid/image.png"></p>"#;
    let response = send(&mut engine, "html-image-import", "document.importHtml", json!({
        "title": "Embedded image",
        "html": html,
        "pageSettings": { "size": "A4", "orientation": "portrait", "margin": "normal" }
    }));
    let id = result(&response)["documentId"].as_str().expect("imported HTML document id").to_owned();
    let snapshot = send(&mut engine, "html-image-snapshot", "document.snapshot", json!({"documentId": id}));
    let model: Document = serde_json::from_value(result(&snapshot)["model"].clone()).expect("WordCraft HTML document");
    assert_eq!(model.media.len(), 1, "only the embedded raster data URI may be loaded");
}


#[test]
fn replaces_nested_table_cell_text_by_document_path_without_flattening_the_table() {
    let mut engine = engine();
    let mut model = Document::from_text("Opening paragraph");
    let mut nested = Table::new(1, 1, 180.0);
    let mut nested_paragraph = Paragraph::with_text("nested cell text", Default::default());
    nested_paragraph.format(7, 16, &|properties| properties.bold = Some(true))
        .expect("format nested cell source run");
    nested.rows[0].cells[0].blocks[0] = Arc::new(Block::Para(nested_paragraph));
    let mut outer = Table::new(1, 1, 360.0);
    outer.rows[0].cells[0].blocks[0] = Arc::new(Block::Table(nested));
    model.body.push(Arc::new(Block::Table(outer)));
    let id = open_document_model(&mut engine, model);

    let edited = send(&mut engine, "nested-cell-edit", "document.replaceText", json!({
        "documentId": id,
        "paragraphPath": [1, 0, 0, 0, 0, 0, 0],
        "startOffset": 7,
        "expectedText": "cell text",
        "replacementText": "Brightdesk cell"
    }));
    assert_eq!(result(&edited)["changed"], true);

    let saved = snapshot_model(&mut engine, &id, "nested-cell-snapshot");
    let outer = saved.body[1].as_table().expect("outer table remains a table");
    let nested = outer.rows[0].cells[0].blocks[0].as_table().expect("nested table remains a table");
    let paragraph = nested.rows[0].cells[0].blocks[0].as_para().expect("nested cell paragraph remains a paragraph");
    assert_eq!(paragraph.text, "nested Brightdesk cell");
    assert_eq!(paragraph.props_of_char(7).bold, Some(true), "nested cell run formatting is preserved");
}

#[test]
fn rejects_malformed_paragraph_paths_without_changing_the_document() {
    let mut engine = engine();
    let id = open_document_model(&mut engine, Document::from_text("Unchanged"));
    let rejected = send(&mut engine, "bad-paragraph-path", "document.replaceText", json!({
        "documentId": id,
        "paragraphPath": [0, 0],
        "startOffset": 0,
        "expectedText": "Unchanged",
        "replacementText": "Changed"
    }));
    assert_eq!(rejected["ok"], false);
    assert_eq!(rejected["error"]["code"], "PARAGRAPH_PATH_INVALID");
    assert_eq!(snapshot_model(&mut engine, &id, "bad-path-snapshot").body[0].as_para().expect("paragraph").text, "Unchanged");
}


#[test]
fn exports_the_current_wordcraft_document_as_bounded_docx_for_microsoft_word() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let edited = send(&mut engine, "docx-export-edit", "document.replaceText", json!({
        "documentId": id,
        "paragraphIndex": 0,
        "startOffset": 2,
        "expectedText": "locally",
        "replacementText": "Brightdesk"
    }));
    assert_eq!(result(&edited)["changed"], true);

    let exported = send(&mut engine, "docx-export", "document.exportDocx", json!({
        "documentId": id
    }));
    let value = result(&exported);
    assert_eq!(value["mediaType"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    let encoded = value["dataBase64"].as_str().expect("DOCX package data");
    let bytes = base64::engine::general_purpose::STANDARD.decode(encoded).expect("valid DOCX base64");
    assert!(bytes.starts_with(b"PK"));
    assert!(bytes.len() <= 50 * 1024 * 1024);

    let reopened = wordcraft_docx::read(&bytes).expect("Microsoft Word-compatible DOCX reopens");
    assert_eq!(reopened.body[0].as_para().expect("exported paragraph").text, "A Brightdesk rendered page.");
}

#[test]
fn exports_wordcraft_documents_as_integrity_checked_ordered_docx_chunks() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let transfer_id = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
    let started = send(&mut engine, "docx-chunk-start", "document.exportDocx.start", json!({
        "documentId": id,
        "transferId": transfer_id
    }));
    let metadata = result(&started);
    assert_eq!(metadata["accepted"], true);
    let total_bytes = metadata["totalBytes"].as_u64().expect("DOCX byte count") as usize;
    let chunk_count = metadata["chunkCount"].as_u64().expect("DOCX chunk count") as usize;
    let sha256 = metadata["sha256"].as_str().expect("DOCX integrity digest").to_owned();
    assert!(total_bytes > 0);
    assert!(total_bytes <= 50 * 1024 * 1024);
    assert!(chunk_count > 0);

    let mut bytes = Vec::with_capacity(total_bytes);
    for index in 0..chunk_count {
        let chunk = send(&mut engine, &format!("docx-chunk-{index}"), "document.exportDocx.chunk", json!({
            "transferId": transfer_id,
            "index": index
        }));
        let value = result(&chunk);
        assert_eq!(value["index"], index);
        let encoded = value["dataBase64"].as_str().expect("DOCX chunk base64");
        bytes.extend_from_slice(&base64::engine::general_purpose::STANDARD.decode(encoded).expect("valid chunk base64"));
    }
    assert_eq!(bytes.len(), total_bytes);
    assert_eq!(sha256_hex(&bytes), sha256);

    let finished = send(&mut engine, "docx-chunk-finish", "document.exportDocx.finish", json!({
        "transferId": transfer_id,
        "sha256": sha256
    }));
    assert_eq!(result(&finished)["completed"], true);
    let reopened = wordcraft_docx::read(&bytes).expect("chunked DOCX package reopens");
    assert_eq!(reopened.body[0].as_para().expect("exported paragraph").text, "A locally rendered page.");
}

#[test]
fn docx_wordcraft_docx_round_trip_preserves_supported_formatting_and_tables() {
    let mut engine = engine();
    let html = r#"
      <h1>Round-trip heading</h1>
      <p>A <strong>bold</strong> value and <em>italic</em> text.</p>
      <table><tr><td>Pages</td><td>WordCraft</td></tr></table>
    "#;
    let pages_import = send(&mut engine, "three-way-html-import", "document.importHtml", json!({
        "title": "Three-way DOCX round trip",
        "html": html,
        "pageSettings": { "size": "A4", "orientation": "portrait", "margin": "normal" }
    }));
    let pages_document_id = result(&pages_import)["documentId"].as_str().expect("Pages document id").to_owned();
    let pages_snapshot = send(&mut engine, "three-way-pages-snapshot", "document.snapshot", json!({
        "documentId": pages_document_id
    }));
    let pages_model: Document = serde_json::from_value(result(&pages_snapshot)["model"].clone())
        .expect("Pages content becomes a structured WordCraft document");

    // Create a valid local DOCX handoff, then reopen it through the same path used for a Word file.
    let original_docx = wordcraft_docx::write(&pages_model).expect("Word-compatible source DOCX");
    let source_sha256 = sha256_hex(&original_docx);
    let import_transfer_id = "dddddddd-dddd-dddd-dddd-dddddddddddd";
    let import_started = send(&mut engine, "three-way-import-start", "document.importDocx.start", json!({
        "transferId": import_transfer_id,
        "title": "Three-way DOCX round trip",
        "totalBytes": original_docx.len(),
        "sha256": source_sha256
    }));
    assert_eq!(result(&import_started)["accepted"], true);
    for (index, chunk) in original_docx.chunks(48 * 1024).enumerate() {
        let received = send(&mut engine, &format!("three-way-import-chunk-{index}"), "document.importDocx.chunk", json!({
            "transferId": import_transfer_id,
            "index": index,
            "dataBase64": base64::engine::general_purpose::STANDARD.encode(chunk)
        }));
        assert_eq!(result(&received)["accepted"], true);
    }
    let imported = send(&mut engine, "three-way-import-finish", "document.importDocx.finish", json!({
        "transferId": import_transfer_id,
        "sha256": source_sha256
    }));
    let wordcraft_document_id = result(&imported)["documentId"].as_str().expect("WordCraft imported document id").to_owned();

    // Edit one formatted run in WordCraft; the replacement must keep the run's bold property.
    let edited = send(&mut engine, "three-way-wordcraft-edit", "document.replaceText", json!({
        "documentId": wordcraft_document_id,
        "paragraphIndex": 1,
        "startOffset": 2,
        "expectedText": "bold",
        "replacementText": "stronger"
    }));
    assert_eq!(result(&edited)["changed"], true);

    // Export through the production chunk interface used by Pages' trusted main process.
    let export_transfer_id = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
    let export_started = send(&mut engine, "three-way-export-start", "document.exportDocx.start", json!({
        "documentId": wordcraft_document_id,
        "transferId": export_transfer_id
    }));
    let metadata = result(&export_started);
    assert_eq!(metadata["accepted"], true);
    let total_bytes = metadata["totalBytes"].as_u64().expect("DOCX size") as usize;
    let chunk_count = metadata["chunkCount"].as_u64().expect("DOCX chunk count") as usize;
    let export_sha256 = metadata["sha256"].as_str().expect("DOCX checksum").to_owned();
    let mut exported_bytes = Vec::with_capacity(total_bytes);
    for index in 0..chunk_count {
        let chunk = send(&mut engine, &format!("three-way-export-chunk-{index}"), "document.exportDocx.chunk", json!({
            "transferId": export_transfer_id,
            "index": index
        }));
        let value = result(&chunk);
        assert_eq!(value["index"], index);
        let encoded = value["dataBase64"].as_str().expect("exported DOCX chunk");
        exported_bytes.extend_from_slice(&base64::engine::general_purpose::STANDARD.decode(encoded).expect("valid base64"));
    }
    assert_eq!(exported_bytes.len(), total_bytes);
    assert_eq!(sha256_hex(&exported_bytes), export_sha256);
    let export_finished = send(&mut engine, "three-way-export-finish", "document.exportDocx.finish", json!({
        "transferId": export_transfer_id,
        "sha256": export_sha256
    }));
    assert_eq!(result(&export_finished)["completed"], true);

    // Reopen the exported DOCX with the WordCraft DOCX reader; verify supported content survived.
    let reopened = wordcraft_docx::read(&exported_bytes).expect("exported Word document reopens");
    let paragraphs: Vec<_> = reopened.body.iter().filter_map(|block| block.as_para()).collect();
    assert!(paragraphs.iter().any(|paragraph| paragraph.text == "Round-trip heading"));
    let formatted = paragraphs.iter().find(|paragraph| paragraph.text == "A stronger value and italic text.")
        .expect("edited paragraph survives the DOCX round trip");
    assert!(formatted.text.contains("stronger"), "the edited text must survive the DOCX round trip");
    assert!(formatted.run_ranges().any(|(range, props)| {
        formatted.text.get(range).is_some_and(|text| text == "stronger") && props.bold == Some(true)
    }), "the edited WordCraft run must retain bold formatting");
    assert!(formatted.run_ranges().any(|(range, props)| {
        formatted.text.get(range).is_some_and(|text| text == "italic") && props.italic == Some(true)
    }), "the adjacent italic run must retain italic formatting");
    let table = reopened.body.iter().find_map(|block| block.as_table()).expect("table survives the DOCX round trip");
    let first_cell = table.rows[0].cells[0].blocks.iter().find_map(|block| block.as_para()).expect("first table cell");
    let second_cell = table.rows[0].cells[1].blocks.iter().find_map(|block| block.as_para()).expect("second table cell");
    assert_eq!(first_cell.text, "Pages");
    assert_eq!(second_cell.text, "WordCraft");
}



#[test]
fn retained_custom_xml_data_store_survives_pages_import_snapshot_and_word_docx_export() {
    let mut engine = engine();
    let package = custom_xml_docx_fixture();
    let import_sha256 = sha256_hex(&package);
    let import_transfer_id = "f1111111-1111-1111-1111-111111111111";

    let started = send(&mut engine, "custom-xml-import-start", "document.importDocx.start", json!({
        "transferId": import_transfer_id,
        "title": "Microsoft Word custom XML fixture",
        "totalBytes": package.len(),
        "sha256": import_sha256
    }));
    assert_eq!(result(&started)["accepted"], true);
    for (index, chunk) in package.chunks(48 * 1024).enumerate() {
        let accepted = send(&mut engine, &format!("custom-xml-import-{index}"), "document.importDocx.chunk", json!({
            "transferId": import_transfer_id,
            "index": index,
            "dataBase64": base64::engine::general_purpose::STANDARD.encode(chunk)
        }));
        assert_eq!(result(&accepted)["accepted"], true);
    }
    let imported = send(&mut engine, "custom-xml-import-finish", "document.importDocx.finish", json!({
        "transferId": import_transfer_id,
        "sha256": import_sha256
    }));
    let imported_id = result(&imported)["documentId"].as_str().expect("imported Word document id");

    // Pages serializes the structured model into its local document/cache boundary.
    let snapshot = send(&mut engine, "custom-xml-snapshot", "document.snapshot", json!({
        "documentId": imported_id
    }));
    let model: Document = serde_json::from_value(result(&snapshot)["model"].clone())
        .expect("Word model survives the Pages snapshot boundary");
    assert_eq!(
        model.passthrough.get("customXml/item1.xml").map(|bytes| bytes.as_slice()),
        Some(CUSTOM_XML_DATA.as_bytes()),
        "the custom XML data store must remain opaque and byte-exact"
    );
    assert_eq!(
        model.passthrough.get("customXml/itemProps1.xml").map(|bytes| bytes.as_slice()),
        Some(CUSTOM_XML_PROPS.as_bytes()),
        "the custom XML item properties must remain opaque and byte-exact"
    );

    // Reopen the snapshot as a separate WordCraft session, matching Pages' stored-model path.
    let reopened_id = open_document_model(&mut engine, model);
    let export_transfer_id = "f2222222-2222-2222-2222-222222222222";
    let export_started = send(&mut engine, "custom-xml-export-start", "document.exportDocx.start", json!({
        "documentId": reopened_id,
        "transferId": export_transfer_id
    }));
    let metadata = result(&export_started);
    assert_eq!(metadata["accepted"], true);
    let total_bytes = metadata["totalBytes"].as_u64().expect("exported DOCX byte count") as usize;
    let chunk_count = metadata["chunkCount"].as_u64().expect("exported DOCX chunk count") as usize;
    let export_sha256 = metadata["sha256"].as_str().expect("exported DOCX SHA-256").to_owned();
    let mut exported = Vec::with_capacity(total_bytes);
    for index in 0..chunk_count {
        let chunk = send(&mut engine, &format!("custom-xml-export-{index}"), "document.exportDocx.chunk", json!({
            "transferId": export_transfer_id,
            "index": index
        }));
        let value = result(&chunk);
        assert_eq!(value["index"], index);
        exported.extend_from_slice(
            &base64::engine::general_purpose::STANDARD
                .decode(value["dataBase64"].as_str().expect("DOCX chunk"))
                .expect("valid DOCX chunk")
        );
    }
    assert_eq!(exported.len(), total_bytes);
    assert_eq!(sha256_hex(&exported), export_sha256);
    let finished = send(&mut engine, "custom-xml-export-finish", "document.exportDocx.finish", json!({
        "transferId": export_transfer_id,
        "sha256": export_sha256
    }));
    assert_eq!(result(&finished)["completed"], true);

    // Reopen the exported package and confirm the original custom data is still there.
    let final_model = wordcraft_docx::read(&exported).expect("exported DOCX reopens");
    assert_eq!(
        final_model.passthrough.get("customXml/item1.xml").map(|bytes| bytes.as_slice()),
        Some(CUSTOM_XML_DATA.as_bytes())
    );
    assert_eq!(
        final_model.passthrough.get("customXml/itemProps1.xml").map(|bytes| bytes.as_slice()),
        Some(CUSTOM_XML_PROPS.as_bytes())
    );
    let mut archive = craft_zip::Archive::open(
        &exported,
        craft_zip::Limits { max_entries: 10_000, max_total_bytes: 64 << 20 }
    ).expect("exported DOCX ZIP opens");
    let relationship_bytes = archive
        .read("customXml/_rels/item1.xml.rels", 16 << 20)
        .expect("custom XML relationship file is readable")
        .expect("custom XML relationship file is present");
    let relationship_xml = String::from_utf8(relationship_bytes)
        .expect("custom XML relationship file is UTF-8");
    assert!(relationship_xml.contains("customXmlProps"), "the exported custom XML relationship type is retained");
    assert!(relationship_xml.contains("itemProps1.xml"), "the exported relationship still targets the item properties part");

}

#[test]
fn rejects_out_of_order_docx_export_chunks_and_allows_cancelled_transfer_cleanup() {
    let mut engine = engine();
    let id = created_id(&mut engine);
    let transfer_id = "cccccccc-cccc-cccc-cccc-cccccccccccc";
    let started = send(&mut engine, "docx-order-start", "document.exportDocx.start", json!({
        "documentId": id,
        "transferId": transfer_id
    }));
    assert_eq!(result(&started)["accepted"], true);

    let out_of_order = send(&mut engine, "docx-order-bad", "document.exportDocx.chunk", json!({
        "transferId": transfer_id,
        "index": 1
    }));
    assert_eq!(out_of_order["ok"], false);
    assert_eq!(out_of_order["error"]["code"], "DOCX_EXPORT_CHUNK_ORDER");

    let cancelled = send(&mut engine, "docx-order-cancel", "document.exportDocx.cancel", json!({
        "transferId": transfer_id
    }));
    assert_eq!(result(&cancelled)["cancelled"], true);
}
