'use strict'

// tests/static-output.test.cjs - the audit gates read any output dir.
//
// A site whose tree an external generator owns (Python, Rust, a committed
// static build) has no web/dist. `--dist` points the two output-only gates at
// the dir that actually ships; the default must stay web/dist so the shell's
// own build is unchanged.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const HEAD = join(ROOT, 'lib', 'gates', 'check-head.cjs')
const SHIPPED = join(ROOT, 'lib', 'gates', 'check-shipped.cjs')

const PAGE = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<title>generated</title>
<script type="application/ld+json">{"@type":"WebSite"}</script>
</head>
<body><a class="skip-link" href="#main">Skip</a><main id="main"><h1>hi</h1></main></body></html>
`

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-static-'))
  mkdirSync(join(root, 'web'), { recursive: true })
  writeFileSync(join(root, 'web', 'index.html'), PAGE)
  return root
}

const run = (gate, args) => spawnSync(process.execPath, [gate, ...args], { encoding: 'utf8' })

test('--dist reads a generator-owned output dir (web, not web/dist)', () => {
  const root = fixture()
  const res = run(HEAD, ['--root', root, '--dist', 'web'])
  rmSync(root, { recursive: true, force: true })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /HEAD: PASS \(1 baked page/)
})

test('the default stays web/dist, and the skip names the dir it looked for', () => {
  const root = fixture()
  const res = run(HEAD, ['--root', root])
  rmSync(root, { recursive: true, force: true })
  assert.equal(res.status, 0)
  assert.match(res.stdout, /HEAD: SKIP \(no web\/dist/)
})

test('--dist takes an absolute path', () => {
  const root = fixture()
  const res = run(HEAD, ['--root', root, '--dist', join(root, 'web')])
  rmSync(root, { recursive: true, force: true })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /HEAD: PASS \(1 baked page/)
})

test('check-shipped hands the foreign dir to poststruct instead of skipping', () => {
  const root = fixture()
  const res = run(SHIPPED, ['--root', root, '--dist', 'web'])
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.doesNotMatch(out, /SHIPPED: SKIP/)
  assert.match(out, /SHIPPED: (PASS|FAIL)/)
  assert.match(out, /index\.html/)
})
