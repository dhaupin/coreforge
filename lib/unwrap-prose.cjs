#!/usr/bin/env node
'use strict'

// Unwrap prose in markdown: join lines that belong to one paragraph or one
// list item into a single line. Never touches frontmatter (a `--- ... ---`
// block at the very top of the file), fenced code (``` blocks), INDENTED code
// (4+ leading spaces), table rows (| lines), headings, thematic breaks
// (--- / *** / ___), or blank-line boundaries. The point: the 72-column
// commit-time habit is dead - prose flows, and future agents must not re-wrap
// it.
//
// Frontmatter is only the block at line 1, and only when line 1 looks like a
// `key: value` pair. A bare `---` horizontal rule later in the file (labs/
// TASKS.md has one at line 7) must NOT be read as an opening fence, or the
// whole document after it stops unwrapping.
//
// Indented code is structural: a line indented 4+ spaces (and not a list
// marker, table row, or heading) is verbatim, so a Markdown example block
// (`    packs/public/... -> ...`) survives. Joining those collapsed two code
// lines onto one and corrupted the example.
//
// A thematic break (--- / *** / ___) flushes the buffer instead of joining
// into it. Without that, TASKS.md's pass separators and CHANGELOG's rules
// collapse into prose. Hardened from the prestruct / eyestruct@3adda1d
// originals, merged with the indented-code and HTML-block fixes below.
//
// Usage: node scripts/unwrap-prose.cjs <file.md> [file2.md ...]

const fs = require('fs')

function unwrap(textOrLines) {
  // A CRLF file stays CRLF. Splitting on '\n' left a \r on every line: the
  // joined paragraphs lost theirs and the blank lines kept theirs, so a Windows
  // checkout came back with mixed endings - and a `--check` on it then failed
  // forever, because the rewrite never converged.
  const eol = Array.isArray(textOrLines) ? '\n' : textOrLines.includes('\r\n') ? '\r\n' : '\n'
  const lines = Array.isArray(textOrLines) ? textOrLines : textOrLines.split(/\r?\n/)
  const out = []
  let fenced = false
  let inHtml = false

  const isCodeLines = (ln) => /^\s*```/.test(ln)
  const isTableRow = (ln) => /^\s*\|/.test(ln)
  const isHeading = (ln) => /^#{1,6} /.test(ln)
  const isBlank = (ln) => ln.trim() === ''
  // A thematic break (horizontal rule): ---, ***, ___ (3+, optional spaces).
  // Distinct from a frontmatter fence, which only opens/closes at file start.
  const isRule = (ln) => /^ {0,3}([-*_])( *\1){2,} *$/.test(ln)
  // Indented code: 4+ leading spaces that are not a nested list marker or a
  // table row. Structural (verbatim), so an example block is never joined.
  const isIndentedCode = (ln) => /^ {4,}\S/.test(ln) && !/^ {4,}([-*+] |\d+\. )/.test(ln) && !isTableRow(ln)
  // An HTML block starts at a line whose first non-space char is `<` and runs
  // to the next blank line (the Markdown rule). Verbatim, so a multi-line
  // `<div>`/`<p>` footer is never collapsed onto one line.
  const isHtmlStart = (ln) => /^\s*</.test(ln)

  // Frontmatter exists only when line 0 is a `---` fence, line 1 looks like a
  // `key: value` pair, and a closing `---` follows. A bare top-of-file rule is
  // not frontmatter.
  const hasFrontmatter =
    lines[0] !== undefined && lines[0].trim() === '---' &&
    /^[A-Za-z0-9_.-]+\s*:/.test(lines[1] || '')
  let fmClose = -1
  if (hasFrontmatter) {
    for (let j = 1; j < lines.length; j++) {
      if (lines[j].trim() === '---') { fmClose = j; break }
    }
  }

  let buf = null

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i]

    // Frontmatter block: emitted verbatim, never joined.
    if (fmClose >= 0 && i <= fmClose) {
      if (buf != null) { out.push(buf); buf = null }
      out.push(ln)
      continue
    }

    if (isCodeLines(ln)) {
      fenced = !fenced
      if (buf != null) { out.push(buf); buf = null }
      out.push(ln)
      continue
    }
    if (fenced) { out.push(ln); continue }

    // An HTML block runs verbatim to the next blank line (the Markdown rule).
    if (inHtml) {
      if (isBlank(ln)) {
        inHtml = false
        out.push(ln)
      } else {
        out.push(ln)
      }
      continue
    }

    if (isBlank(ln)) {
      if (buf != null) { out.push(buf); buf = null }
      out.push(ln)
      continue
    }

    // A list item may be indented (nested bullets); its marker, not its
    // column, is what makes it structural. A wrapped continuation line never
    // starts with a marker, so this keeps nested lists intact instead of
    // flattening them into the parent paragraph.
    const listStart = /^\s*([-*+] |\d+\. )/.test(ln)
    const quoteStart = /^>/.test(ln)
    const tableRow = isTableRow(ln)
    const heading = isHeading(ln)

    // HTML blocks only START at a block boundary (buf null): mid-paragraph a
    // `<em>` continuation belongs to the paragraph, not a new block.
    if (isHtmlStart(ln) && buf === null) {
      inHtml = true
      out.push(ln.replace(/\s+$/, ''))
      continue
    }

    if (tableRow || heading || isRule(ln)) {
      if (buf != null) { out.push(buf); buf = null }
      out.push(ln)
      continue
    }

    if (listStart) {
      if (buf != null) { out.push(buf); buf = null }
      buf = ln.replace(/\s+$/, '')
      continue
    }

    if (quoteStart) {
      if (buf != null) { out.push(buf); buf = null }
      buf = ln.replace(/\s+$/, '')
      continue
    }

    // Indented code only STARTS a block: at the head of a block (buf null) a
    // 4+ space line is verbatim. Mid-block it is a wrapped continuation of the
    // current paragraph or list item, so the join below still applies (a
    // nested bullet's wrapped second line is indented, not code).
    if (isIndentedCode(ln) && buf === null) {
      out.push(ln.replace(/\s+$/, ''))
      continue
    }

    // Continuation line: join into the current buffer.
    if (buf != null) {
      buf = buf.replace(/\s+$/, '') + ' ' + ln.trim()
    } else {
      buf = ln.replace(/\s+$/, '')
    }
  }
  if (buf != null) out.push(buf)
  // Collapse runs of >2 consecutive blank lines down to one.
  const collapsed = []
  let blanks = 0
  for (const ln of out) {
    if (ln.trim() === '') {
      blanks++
      if (blanks > 1) continue
    } else blanks = 0
    collapsed.push(ln)
  }
  return collapsed.join(eol)
}

const USAGE = 'usage: unwrap-prose [--check] <file.md> [file2.md ...]'

if (require.main === module) {
  const args = process.argv.slice(2)
  // `--` ends the flags: a caller forwards its own args after it, and a path can
  // start with a dash. Everything after it is a path, not a flag.
  const end = args.indexOf('--')
  const flags = end === -1 ? args : args.slice(0, end)
  const forwarded = end === -1 ? [] : args.slice(end + 1)
  const unknown = flags.filter((a) => a.startsWith('-') && a !== '--check' && a !== '--help')
  // A flag that is not a file is not a path: read as one it dies in readFileSync
  // with a raw ENOENT, which reads like a tool crash instead of a refusal.
  if (unknown.length) {
    console.error(`unwrap-prose: unknown flag ${unknown.join(', ')} - known: --check, --help`)
    process.exit(2)
  }
  if (flags.includes('--help')) { console.log(USAGE); process.exit(0) }
  const files = [...flags.filter((a) => !a.startsWith('-')), ...forwarded]
  // No paths is not a pass: it printed nothing and exited 0, so a caller that
  // globbed nothing believed the prose flowed.
  if (!files.length) {
    console.error('unwrap-prose: no files given - a run with no paths is not a pass')
    console.error(USAGE)
    process.exit(2)
  }
  const check = args.includes('--check')
  // A path that is not there is a named refusal, not a readFileSync stack.
  const missing = files.filter((f) => !fs.existsSync(f))
  if (missing.length) {
    for (const f of missing) console.error(`unwrap-prose: ${f}: no such file`)
    process.exit(2)
  }
  // A directory read as a file is an EISDIR stack that names fs, not the
  // argument the caller meant (`coreforge prose docs`). Name it.
  const dirs = files.filter((f) => fs.statSync(f).isDirectory())
  if (dirs.length) {
    for (const d of dirs) console.error(`unwrap-prose: ${d}: is a directory - pass the .md files (a glob like ${d.replace(/\/$/, '')}/*.md)`)
    process.exit(2)
  }
  const wouldFlow = []
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8')
    const unwrapped = unwrap(src)
    const before = src.split('\n').filter((l) => l.trim() !== '').length
    const after = unwrapped.split('\n').filter((l) => l.trim() !== '').length
    if (unwrapped === src) { if (!check) console.log(`${file}: ${before} non-blank lines, flowing`); continue }
    if (check) { wouldFlow.push(file); console.log(`${file}: ${before} non-blank -> ${after} (would flow)`) ; continue }
    fs.writeFileSync(file, unwrapped)
    console.log(`${file}: ${before} non-blank -> ${after} non-blank lines`)
  }
  if (check) {
    if (wouldFlow.length) {
      console.error(`unwrap-prose: ${wouldFlow.length} of ${files.length} file(s) carry hard-wrapped prose - run without --check to flow them`)
      process.exit(1)
    }
    console.log(`unwrap-prose: ${files.length} file(s) flow`)
  }
}

module.exports = { unwrap }
