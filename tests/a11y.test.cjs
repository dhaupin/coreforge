'use strict'

// tests/a11y.test.cjs - R7's gate, both ways. Each leg is checked by removing
// it from a copy of the real surfaces.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-a11y.cjs')
const CSS = readFileSync(join(ROOT, 'web', 'src', 'styles.css'), 'utf8')
const LAYOUT = readFileSync(join(ROOT, 'web', 'src', 'AppLayout.jsx'), 'utf8')

function run({ css = CSS, layout = LAYOUT } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-a11y-'))
  mkdirSync(join(root, 'web', 'src'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'styles.css'), css)
  writeFileSync(join(root, 'web', 'src', 'AppLayout.jsx'), layout)
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes', () => {
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /A11Y: PASS/)
})

test('a layout with no skip link fails by name', () => {
  const res = run({ layout: LAYOUT.replace(/<a className="skip-link"[^>]*>[^<]*<\/a>\n\s*/, '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /AppLayout\.jsx: no skip link/)
})

test('a skip link that does not target #main fails by name', () => {
  const res = run({ layout: LAYOUT.replace('href="#main"', 'href="#content"') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /does not target #main/)
})

test('a stylesheet with no reduced-motion guard fails by name', () => {
  const res = run({ css: CSS.replace(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\n\}/, '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /no prefers-reduced-motion guard/)
})

test('a reduced-motion guard that resets only one of the two fails by name', () => {
  const res = run({ css: CSS.replace('transition-duration: .01ms !important;', '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /resets both animation-duration and transition-duration/)
})

test('a stylesheet with no .sr-only fails by name', () => {
  const res = run({ css: CSS.replace(/\.sr-only\s*\{[\s\S]*?\n\}/, '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /no \.sr-only utility/)
})
