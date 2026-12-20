'use strict'

// The docs style gate's pipe-table legs.
//
// Two rules, one defect each. The row check has been dead since it was written:
// its separator guard was `/^|[\s|:-]*$/`, whose empty alternative matches at
// position 0, so the guard was always true and no row was ever reported. And a
// table was only ever judged row by row, so a paragraph in the middle of one
// split it in two without a word - kramdown then promotes the next data row to
// the second table's header. Found on backstruct, where the flags table and the
// receipt-gate table both rendered with a data row as the header and the gate
// was green.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATE = path.join(__dirname, '..', 'lib', 'gates', 'check-docs-style.cjs')

function fixture(body) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-style-'))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', 'index.md'), `---\ntitle: t\n---\n\n# page\n\n${body}\n`)
  return root
}

function run(root) {
  const r = spawnSync('node', [GATE, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` }
}

test('a well-formed table passes, alignment row and all', () => {
  const root = fixture('| flag | verb |\n| :--- | ---: |\n| `--json` | all |\n| `--force` | `retire` |\n')
  const r = run(root)
  assert.equal(r.code, 0, r.out)
})

test('a pipe row that does not end in | is reported', () => {
  // The guard that was meant to exempt the separator row exempted everything.
  const root = fixture('| flag | verb\n| --- | --- |\n| `--json` | all |\n')
  const r = run(root)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /index\.md:7 pipe line does not end with \|/)
})

test('a paragraph in the middle of a table is reported as a missing header', () => {
  const root = fixture('| flag | verb |\n| --- | --- |\n| `--html` | `page` |\n\nEvery path resolves against --root.\n| `--state` | `drift` |\n| `--json` | all |\n')
  const r = run(root)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /index\.md:12 table has no header row \(a paragraph split it\?\)/)
})

test('one row on its own is not a table with a missing header', () => {
  const root = fixture('| a | b |\n\nprose\n\n| c | d |\n')
  assert.equal(run(root).code, 0, 'a lone row is the row check\'s business, not the block check\'s')
})
