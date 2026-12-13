use base64::Engine as _;
use brightdesk_document_engine::DocumentEngine;
use serde_json::{Value, json};
use wordcraft_fonts::FontDb;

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

    let missing = send(&mut engine, "missing-doc", "document.snapshot", json!({"documentId": "no-such-document"}));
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
