'use strict'

// tests/overlays.test.cjs - R4's gate, both ways: each contract is checked by
// removing it from the real primitive, and the inline-`<style>` hygiene leg
// is checked with a component that really carries one.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-overlays.cjs')
const REAL = readFileSync(join(ROOT, 'web', 'src', 'components', 'Overlay.jsx'), 'utf8')

function run({ overlay = REAL, extra = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-overlays-'))
  mkdirSync(join(root, 'web', 'src', 'components'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'components', 'Overlay.jsx'), overlay)
  if (extra) writeFileSync(join(root, 'web', 'src', 'components', 'Extra.jsx'), extra)
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes', () => {
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /OVERLAYS: PASS/)
})

test('a dialog that does not declare itself modal fails by name', () => {
  const res = run({ overlay: REAL.replaceAll('aria-modal="true"', '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Dialog a dialog needs aria-modal="true"/)
})

test('a dialog that does not return focus fails by name', () => {
  const res = run({ overlay: REAL.replace(/returnTo/g, 'saved') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Dialog a dialog must return focus/)
})

test('a toast with no announcement fails by name', () => {
  const res = run({ overlay: REAL.replaceAll('role="status" aria-live="polite"', '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Toast must announce/)
})

test('a popover with no focus return fails by name', () => {
  const res = run({ overlay: REAL.replaceAll('toggle.current?.focus()', '') })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Popover a popover must return focus/)
})

test('a component shipping an inline <style> block fails by name', () => {
  const res = run({ extra: 'export default function X() { return <div><style>{`.x{color:red}`}</style></div> }\n' })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Extra\.jsx:1: ships a <style> block/)
})
