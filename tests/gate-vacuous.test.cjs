'use strict'

// tests/gate-vacuous.test.cjs - a gate that read nothing must not say PASS.
//
// Three gates can legitimately find no input in a tree (an output-only tree has
// no prose, no tests, no prestruct dependency). They printed `PASS (0 ...)`,
// which is indistinguishable from a clean tree in a CI log - and a moved path
// produces exactly the same line. Zero input is a SKIP that names what it
// looked for.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO = resolve(dirname(__filename), '..')
const GATES = [
  ['LANGUAGE GATE', join(REPO, 'lib', 'gates', 'check-language.cjs')],
  ['TEST REACH', join(REPO, 'lib', 'gates', 'check-test-reach.cjs')],
  ['PRESTRUCT PINS', join(REPO, 'lib', 'check-prestruct-pins.cjs')],
]

test('an empty tree skips these gates with a reason instead of passing them', () => {
  const root = mkdtempSync(join(tmpdir(), 'cf-vacuous-'))
  try {
    for (const [tag, gate] of GATES) {
      const r = spawnSync(process.execPath, [gate, '--root', root], { encoding: 'utf8' })
      const out = `${r.stdout}${r.stderr}`
      assert.equal(r.status, 0, `${tag}: ${out}`)
      assert.match(out, new RegExp(`^${tag}: SKIP`, 'm'), `${tag} must SKIP on zero input, got: ${out}`)
      assert.doesNotMatch(out, new RegExp(`^${tag}: PASS`, 'm'), `${tag} must not PASS on zero input: ${out}`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the dogfood tree still passes them with real input', () => {
  for (const [tag, gate] of GATES) {
    const r = spawnSync(process.execPath, [gate], { encoding: 'utf8', cwd: REPO })
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, `${tag}: ${out}`)
    assert.match(out, new RegExp(`^${tag}: PASS`, 'm'), `${tag} must PASS on the dogfood: ${out}`)
  }
})
