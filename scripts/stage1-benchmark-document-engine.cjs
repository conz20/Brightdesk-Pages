'use strict';

const { DocumentEngineProcess, resolveDocumentEnginePath } = require('../src/document-engine-process');
const { performance } = require('node:perf_hooks');
const os = require('node:os');

const TRIALS = 5;
const PAGE_SETTINGS = { size: 'A4', orientation: 'portrait', margin: 'normal' };

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function syntheticHtml() {
  const paragraphs = [];
  for (let index = 0; index < 2_200; index++) {
    paragraphs.push(
      '<h2>Section ' + String(index + 1).padStart(4, '0') + '</h2>' +
      '<p>Brightdesk Pages Stage 1 local rendering baseline. Paragraph ' + index +
      ' contains representative office-document text, punctuation, numbers 1234567890, ' +
      'and repeated content for pagination and preview generation.</p>'
    );
  }
  return '<!doctype html><html><body><h1>Large Pages baseline</h1>' +
    paragraphs.join('') + '</body></html>';
}

async function runTrial(engine, html, trial) {
  const importStart = performance.now();
  const imported = await engine.request('document.importHtml', {
    title: 'Brightdesk Pages Stage 1 baseline ' + trial,
    html,
    pageSettings: PAGE_SETTINGS
  });
  const importMs = performance.now() - importStart;
  if (!imported || typeof imported.documentId !== 'string') {
    throw new Error('Pages document-engine import did not return a document ID.');
  }

  try {
    const layoutStart = performance.now();
    const layout = await engine.request('document.layout', { documentId: imported.documentId });
    const layoutMs = performance.now() - layoutStart;
    if (!layout || typeof layout !== 'object') throw new Error('Pages document-engine layout returned no result.');

    const renderStart = performance.now();
    const rendered = await engine.request('document.render', {
      documentId: imported.documentId,
      pageIndex: 0,
      scale: 1
    });
    const renderMs = performance.now() - renderStart;
    if (!rendered || typeof rendered !== 'object') throw new Error('Pages document-engine render returned no result.');

    return {
      importMs: Number(importMs.toFixed(3)),
      layoutMs: Number(layoutMs.toFixed(3)),
      renderMs: Number(renderMs.toFixed(3)),
      pageCount: Number.isSafeInteger(layout.pageCount) ? layout.pageCount :
        (Array.isArray(layout.pages) ? layout.pages.length : null),
      renderResultBytes: Buffer.byteLength(JSON.stringify(rendered), 'utf8')
    };
  } finally {
    await engine.request('document.close', { documentId: imported.documentId }).catch(() => {});
  }
}

async function main() {
  const html = syntheticHtml();
  const inputBytes = Buffer.byteLength(html, 'utf8');
  if (inputBytes > 700 * 1024) throw new Error('The synthetic Pages document exceeds the existing 700 KiB import limit.');

  const executablePath = resolveDocumentEnginePath({
    isPackaged: false,
    projectRoot: process.cwd(),
    platform: process.platform,
    arch: process.arch
  });
  const engine = new DocumentEngineProcess({ executablePath, timeoutMs: 120_000 });
  const start = performance.now();

  try {
    const capabilities = await engine.start();
    const startupMs = Number((performance.now() - start).toFixed(3));
    if (!capabilities.operations.includes('document.importHtml') ||
        !capabilities.operations.includes('document.layout') ||
        !capabilities.operations.includes('document.render')) {
      throw new Error('The Pages document-engine build does not expose the measured operations.');
    }

    await runTrial(engine, html, 0); // Warm-up; not included in the reported trials.
    const results = [];
    for (let trial = 1; trial <= TRIALS; trial++) results.push(await runTrial(engine, html, trial));

    process.stdout.write(JSON.stringify({
      benchmark: 'Brightdesk Pages native document-engine HTML import, layout and first-page render',
      platform: process.platform,
      architecture: process.arch,
      runner: os.release(),
      paragraphs: 2_200,
      inputBytes,
      startupMs,
      trials: results,
      medianMs: {
        import: median(results.map(item => item.importMs)),
        layout: median(results.map(item => item.layoutMs)),
        render: median(results.map(item => item.renderMs))
      },
      note: 'This records the current opt-in native helper path. It does not claim parity with or replace the normal Pages editor path.'
    }, null, 2) + '\n');
  } finally {
    engine.close();
  }
}

main().catch(error => {
  process.stderr.write('Pages Stage 1 benchmark failed: ' + error.message + '\n');
  process.exitCode = 1;
});
