use std::io::{self, BufRead, Write};

use brightdesk_document_engine::DocumentEngine;

const MAX_LINE_BYTES: usize = 1024 * 1024;

fn read_bounded_line<R: BufRead>(reader: &mut R) -> io::Result<Option<Vec<u8>>> {
    let mut line = Vec::with_capacity(4096);
    let mut oversized = false;
    loop {
        let available = reader.fill_buf()?;
        if available.is_empty() {
            if line.is_empty() && !oversized {
                return Ok(None);
            }
            return Ok(Some(if oversized { vec![0; MAX_LINE_BYTES + 1] } else { line }));
        }
        let newline = available.iter().position(|byte| *byte == b'\n');
        let take = newline.map_or(available.len(), |index| index + 1);
        if !oversized && line.len().saturating_add(take) <= MAX_LINE_BYTES {
            line.extend_from_slice(&available[..take]);
        } else {
            oversized = true;
        }
        reader.consume(take);
        if newline.is_some() {
            return Ok(Some(if oversized { vec![0; MAX_LINE_BYTES + 1] } else { line }));
        }
    }
}

fn main() -> io::Result<()> {
    let stdin = io::stdin();
    let mut input = stdin.lock();
    let mut stdout = io::BufWriter::new(io::stdout().lock());
    let mut engine = DocumentEngine::new();

    while let Some(line) = read_bounded_line(&mut input)? {
        let response = engine.handle_line(&line);
        writeln!(stdout, "{response}")?;
        stdout.flush()?;
    }
    Ok(())
}
