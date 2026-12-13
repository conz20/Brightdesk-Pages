pub struct DocumentEngine;

impl DocumentEngine {
    pub fn new() -> Self {
        Self
    }

    pub fn handle_line(&mut self, _line: &[u8]) -> String {
        "{}".to_owned()
    }
}

impl Default for DocumentEngine {
    fn default() -> Self {
        Self::new()
    }
}
