'use strict'

// Every gate is proven by a test that RUNS it.
//
// A gate is only worth its file if it refuses, and a test that asserts the gate
// exists (or calls the library behind it) stays green while the gate stops
// refusing - contracts.test.cjs asserted `lib/gates/check-mount.cjs` existed and
// nothing ran it, and the version-census wrapper had no test at all. This is the
// census for that hole: a `lib/gates/check-*` file must be named in a test file
// that also spawns a process, which is how a gate's exit code gets asserted.
//
// An exception is declared HERE, with its reason, rather than by leaving the
// gate quietly uncovered - and an exception that has since grown a test fails,
// so the list cannot rot into a lie.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.join(__dirname, '..')
const GATES = path.join(REPO, 'lib', 'gates')
const SPAWNS = /(spawnSync|execFileSync|execSync|execFile)\(/

// Gate -> why no test runs it. Empty is the goal; every entry is a gate the
// battery would not notice losing.
const ALLOW = new Map([])

const gateFiles = fs
  .readdirSync(GATES)
  .filter((f) => /^check-.*\.(cjs|mjs)$/.test(f))
  .sort()

const tests = fs
  .readdirSync(path.join(REPO, 'tests'))
  .filter((f) => f.endsWith('.test.cjs') && f !== 'gate-reach.test.cjs')
  .map((f) => ({ file: f, body: fs.readFileSync(path.join(REPO, 'tests', f), 'utf8') }))

test('the census sees the gate family', () => {
  assert.ok(gateFiles.length > 30, `only ${gateFiles.length} gate(s) found - the walk broke`)
})

test('every gate is executed by a test that can assert its exit code', () => {
  const unreached = []
  const staleAllow = []
  for (const gate of gateFiles) {
    const reached = tests.some((t) => t.body.includes(gate) && SPAWNS.test(t.body))
    if (ALLOW.has(gate)) {
      if (reached) staleAllow.push(gate)
      continue
    }
    if (!reached) unreached.push(gate)
  }
  assert.deepEqual(unreached, [], `gate(s) with no test that spawns them:\n  ${unreached.join('\n  ')}`)
  assert.deepEqual(staleAllow, [], `gate(s) allowed but now tested - drop the ALLOW entry:\n  ${staleAllow.join('\n  ')}`)
})
