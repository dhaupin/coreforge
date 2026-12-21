'use strict'

// A table is a table only if it has a header row.
//
// The bug (coreforge#363): check-docs-style checked row SHAPE - a line starting
// with | must end with | - and nothing else, so a paragraph dropped into the
// middle of a table passed every gate. kramdown ends the table at the paragraph
// and starts a second one at the next | line, with the first data row as that
// table's header. backstruct shipped two of these (docs/cli.md, docs/gates.md)
// while the gate was green on both files.
//
// These fixtures prove the rule bites AND that it does not fire on the shapes
// that are not tables: a fenced table (literal data) and a lone | line.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-docs-style.cjs')

function run(root) {
  try {
    const out = execFileSync('node', [GATE, '--root', root], { encoding: 'utf8' })
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

function tree(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-table-'))
  fs.writeFileSync(path.join(dir, 'site.config.js'), 'export default { name: "x" }\n')
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true })
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'docs', name), body)
  return dir
}

const SPLIT = [
  '# Flags',
  '',
  '| flag | verb | what it changes |',
  '| --- | --- | --- |',
  '| `--html <file>` | `page` | also write the HTML surface |',
  '| `--md <file>` | `page` | also write the docs page |',
  '',
  'Every path a flag names resolves against `--root`.',
  '| `--state <doc>` | `drift` | the document to compare against the tree |',
  '| `--max-behind <n>` | `drift` | how far behind HEAD a stone may sit |',
  '',
].join('\n')

test('a paragraph inside a table is refused at the row that became a header', () => {
  const dir = tree({ 'cli.md': SPLIT })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /cli\.md:10 table has no header row \(a paragraph split it\?\)/, r.out)
    assert.match(r.out, /DOCS STYLE: FAIL \(1 issue\)/, r.out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a contiguous table, and a table in a fence, both pass', () => {
  const ok = [
    '# Flags',
    '',
    '| flag | verb | what it changes |',
    '| --- | --- | --- |',
    '| `--html <file>` | `page` | also write the HTML surface |',
    '| `--md <file>` | `page` | also write the docs page |',
    '',
    'A fenced example is literal data, not a table:',
    '',
    '```markdown',
    '| a | b |',
    '| c | d |',
    '```',
    '',
    // A lone `|` line used to sit here as "not a table either". It was never
    // judged at all: the row rule's separator guard had an empty alternative
    // that matched every line, so the rule could not fire. It fires now, and a
    // prose line starting with a pipe is exactly the broken-table residue the
    // rule names - so the shape is refused, in its own leg below.
  ].join('\n')
  const dir = tree({ 'ok.md': ok })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /DOCS STYLE: PASS/, r.out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a two-row block without a separator is refused (a table with no header)', () => {
  const noSep = ['# Flags', '', '| `--state <doc>` | `drift` | the document to compare |', '| `--max-behind <n>` | `drift` | how far behind |', ''].join('\n')
  const dir = tree({ 'gates.md': noSep })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /gates\.md:4 table has no header row/, r.out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// The row rule was dead for as long as it existed: its separator guard read
// `/^|[\s|:-]*$/`, whose empty first alternative matches at position 0 of
// every string, so `!test(line)` was always false and no row was ever
// reported. Escaped (`/^\|[\s|:-]*$/`), it does what its comment says.
test('a pipe row that does not end in a pipe is refused', () => {
  const dir = tree({ 'flags.md': ['# Flags', '', '| flag | verb', '| --- | --- |', '| `--html` | `page`', ''].join('\n') })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /flags\.md:5 pipe line does not end with \| \(broken table\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a separator row is not mistaken for a broken row', () => {
  const dir = tree({ 'ok.md': ['# Flags', '', '| flag | verb |', '| --- | :--- |', '| `--html` | `page` |', ''].join('\n') })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
