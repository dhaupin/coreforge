'use strict'

// tests/feedback.test.cjs - R3's gate, both ways: a silent primitive fails, a
// hand-rolled spinner fails, and the live tree passes.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-feedback.cjs')

const SILENT = `export function Spinner() { return <span className="spinner" /> }\n`
const LOUD = `export function Spinner({ label = 'Loading' }) { return <span className="spinner" role="status" aria-label={label} /> }\n`

function run({ feedback = LOUD, page = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-feedback-'))
  mkdirSync(join(root, 'web', 'src', 'components'), { recursive: true })
  mkdirSync(join(root, 'web', 'src', 'pages'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'components', 'Feedback.jsx'), feedback)
  if (page) writeFileSync(join(root, 'web', 'src', 'pages', 'Page.jsx'), page)
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes', () => {
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /FEEDBACK: PASS/)
})

test('a primitive that renders silently fails by name', () => {
  const res = run({ feedback: SILENT })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Spinner renders with no announcement/)
})

test('a page hand-rolling a spinner fails by name', () => {
  const res = run({ page: 'export default function P() { return <span className="spinner" /> }\n' })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Page\.jsx:1: hand-rolled feedback class - import the primitive/)
})

test('a page that imports the registry passes', () => {
  const res = run({
    page: "import { Spinner } from '../components/Feedback.jsx'\nexport default function P() { return <Spinner label=\"Loading\" /> }\n",
  })
  assert.equal(res.status, 0, res.stderr)
})
