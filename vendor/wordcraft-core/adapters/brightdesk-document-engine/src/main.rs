use std::io::{self, BufRead, Write};

use brightdesk_document_engine::DocumentEngine;

fn main() -> io::Result<()> {
    let stdin = io::stdin();
    let mut stdout = io::BufWriter::new(io::stdout().lock());
    let mut engine = DocumentEngine::new();
    for line in stdin.lock().lines() {
        let line = line?;
        let response = engine.handle_line(line.as_bytes());
        writeln!(stdout, "{response}")?;
        stdout.flush()?;
    }
    Ok(())
}
