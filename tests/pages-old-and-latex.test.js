'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { readOldWord } = require('../src/old-word-file.js');
const latex = require('../src/pages-latex.js');

const words = html =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('an old Word file opens with its headings, looks, lists, table, link and picture', () => {
  const { html, warnings } = readOldWord(fs.readFileSync(path.join(__dirname, 'fixtures', 'old-word.doc')));
  assert.match(html, /<h1>Old letter<\/h1>/);
  assert.match(html, /<strong>.*?thick.*?<\/strong>/);
  assert.match(html, /<em>.*?leaning.*?<\/em>/);
  assert.match(html, /<u>.*?lined.*?<\/u>/);
  assert.match(html, /text-align: center/);
  assert.match(html, /<ul><li>.*Apples.*<ul><li>.*Green.*<\/li><\/ul><\/li><li>.*Pears.*<\/li><\/ul>/s);
  assert.match(html, /<ol><li>.*First/s);
  assert.equal((html.match(/<tr>/g) || []).length, 2);
  assert.equal((html.match(/<td/g) || []).length, 6);
  assert.match(html, /<a href="https:\/\/example\.com\/">/);
  assert.match(html, /<img class="pages-picture" src="data:image\/png;base64,/);
  assert.match(words(html), /Grüße — Ελλάδα/);
  assert.match(warnings[0], /old Word file/);
});

test('files that are not old Word documents are refused in plain words', () => {
  assert.throws(() => readOldWord(Buffer.from('hello')), /not a valid old Office file/);
  const damaged = Buffer.from(fs.readFileSync(path.join(__dirname, 'fixtures', 'old-word.doc')));
  const at = damaged.indexOf(Buffer.from([0xec, 0xa5]));
  assert.equal(at % 512, 0);
  damaged.writeUInt16LE(damaged.readUInt16LE(at + 10) | 0x0100, at + 10);
  assert.throws(() => readOldWord(damaged), /password/);
});

test('LaTeX equations become ours, and ours become LaTeX', () => {
  const same = [
    ['\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', /^\(-b pm sqrt\(b\^\(2\) - 4ac\) \)\/\(2a\)$/],
    ['\\sum_{i=1}^{n} x_i', /^sum _\(i=1\) \^\(n\) x_\(i\)$/],
    ['\\sqrt[3]{x} \\leq \\alpha', /^root\(3, x\) ≤ alpha$/]
  ];
  for (const [tex, wanted] of same) assert.match(latex.mathFromLatex(tex), wanted);
  assert.equal(latex.mathToLatex('x = (-b ± sqrt(b^2 - 4ac))/(2a)'), 'x=\\frac{-b\\pm \\sqrt{b^{2}-4ac}}{2a}');
  assert.equal(latex.mathToLatex('sum_(i=1)^n x_i'), '\\sum_{i=1}^{n} x_{i}');
  assert.throws(() => latex.mathFromLatex('\\nosuchthing{x}'), /nosuchthing/);
  // There and back again gives the same equation.
  for (const own of ['lim_(x -> 0) sin(x)/x = 1', 'root(3, x) + α^2', 'int_0^1 f(x) dx']) {
    const once = latex.mathToLatex(own);
    assert.equal(latex.mathToLatex(latex.mathFromLatex(once)), once);
  }
});

test('a LaTeX file becomes a page', () => {
  const { html, equations, title, warnings } = latex.fromLatex(
    String.raw`\documentclass{article}
\usepackage{amsmath} % a remark
\title{My \emph{paper}}
\author{Ann \& Bo}
\newcommand{\us}{Brightdesk}
\begin{document}
\maketitle
\section{Start here}
Hello \textbf{bold \textit{both}} --- ''quoted'' 50\% of caf\'e by \us.\footnote{A note}

Second $a^2$ line \\ broken.
\begin{itemize}
\item One
\item Two
  \begin{enumerate}
  \item Deep
  \end{enumerate}
\end{itemize}
\begin{table}
\begin{tabular}{|l|r|}
\hline
A & B \\ \hline
\multicolumn{2}{c}{Wide} \\
1 & 2
\end{tabular}
\caption{Numbers}
\end{table}
\[ \frac{1}{2} \]
\begin{verbatim}
x < y  \textbf{no}
\end{verbatim}
\unknown{kept words} <script>alert(1)</script>
\end{document} ignored`.replace("''quoted", '``quoted')
  );
  assert.equal(title, 'My paper');
  assert.match(html, /^<p class="pages-doc-title">My <em>paper<\/em><\/p><p class="pages-doc-subtitle">Ann &amp; Bo<\/p><h1>Start here<\/h1>/);
  assert.match(html, /<strong>bold <em>both<\/em><\/strong> — “quoted” 50% of café by Brightdesk\.<sup class="pages-footnote" data-note="A note">1<\/sup>/);
  assert.match(html, /<ul><li>One<\/li><li>Two<ol><li>Deep<\/li><\/ol><\/li><\/ul>/);
  assert.match(html, /<tr><td>A<\/td><td>B<\/td><\/tr><tr><td colspan="2">Wide<\/td><\/tr><tr><td>1<\/td><td>2<\/td><\/tr>/);
  assert.match(html, /<p class="pages-doc-caption">Numbers<\/p>/);
  assert.match(html, /x\u00a0&lt;\u00a0y\u00a0\u00a0\\textbf\{no\}/);
  assert.match(html, /kept words &lt;script&gt;/);
  assert.equal(html.includes('ignored'), false);
  assert.equal(html.includes('remark'), false);
  assert.deepEqual(equations, ['a^(2)', '(1)/(2)']);
  assert.match(warnings[0], /some commands/);
});

test('a page becomes a LaTeX file', () => {
  const p = (text, more = {}) => ({ type: 'p', runs: [{ text }], ...more });
  const tex = latex.toLatex(
    [
      { type: 'h1', runs: [{ text: 'A & B' }] },
      {
        type: 'p',
        runs: [{ text: 'Half ' }, { text: '50% ', bold: true }, { text: 'done', link: 'https://example.com/a_b' }, { footnote: 'Note #1' }]
      },
      p('one', { list: 'bullets', level: 0 }),
      p('deep', { list: 'numbers', level: 1 }),
      p('two', { list: 'bullets', level: 0 }),
      {
        type: 'table',
        rows: [
          [[p('x')], []],
          [[p('1')], [p('2')]]
        ],
        spans: [
          [{ across: 2 }, null],
          [{}, {}]
        ]
      },
      { type: 'p', runs: [{ picture: { alt: 'Equation', equation: 'a/b' } }] }
    ],
    { title: 'T_1', page: { size: 'Letter' } }
  );
  assert.match(tex, /\\documentclass\[11pt,letterpaper\]\{article\}/);
  assert.match(tex, /\\section\{A \\& B\}/);
  assert.match(tex, /Half \\textbf\{50\\%\} \\href\{https:\/\/example\.com\/a_b\}\{done\}\\footnote\{Note \\#1\}/);
  assert.match(tex, /\\begin\{itemize\}\n {2}\\item one\n {2}\\begin\{enumerate\}\n {4}\\item deep\n {2}\\end\{enumerate\}\n {2}\\item two\n\\end\{itemize\}/);
  assert.match(tex, /\\multicolumn\{2\}\{\|l\|\}\{x\} \\\\ \\hline\n1 & 2 \\\\/);
  assert.match(tex, /\\\[\\frac\{a\}\{b\}\\\]/);
  const back = latex.fromLatex(tex);
  assert.match(back.html, /<h1>A &amp; B<\/h1>/);
  assert.deepEqual(back.equations, ['(a)/(b)']);
});
