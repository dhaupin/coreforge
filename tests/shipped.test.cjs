'use strict'

// tests/shipped.test.cjs - check-shipped, both ways, against the real tool.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-shipped.cjs')

function fixture(dist) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
  if (dist) {
    mkdirSync(join(root, 'web', 'dist'), { recursive: true })
    for (const [name, html] of Object.entries(dist)) writeFileSync(join(root, 'web', 'dist', name), html)
  }
  return root
}

function run(root) {
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes once it has been built', (t) => {
  if (!existsSync(join(ROOT, 'web', 'dist', 'index.html'))) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /SHIPPED: PASS/)
})

test('a page with no head fails by the tool it names', () => {
  const res = run(fixture({ 'index.html': '<!doctype html><html><head></head><body><p>bare</p></body></html>' }))
  assert.equal(res.status, 1)
  assert.match(res.stdout, /FAIL index\.html: missing <title>/)
  assert.match(res.stderr, /SHIPPED: FAIL \(poststruct refused the baked tree\)/)
})

test('a tree with no build skips instead of failing', () => {
  const res = run(fixture(null))
  assert.equal(res.status, 0)
  assert.match(res.stdout, /SHIPPED: SKIP \(no web\/dist/)
})
