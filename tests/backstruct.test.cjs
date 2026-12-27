'use strict'

// backstruct holds the legacy inventory: every entry must carry a death date, a
// code location that still makes its claim, and a runnable proof. The registry
// is a claim the tree has to keep making, so it rides the battery - a stale
// annotation is a red test rather than a paragraph nobody re-reads.
//
// The tool is vendored (bin/backstruct.mjs, verbatim from dhaupin/backstruct) so
// the battery never needs the network to know what this tree still carries.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const BIN = resolve(ROOT, 'bin/backstruct.mjs')

const run = (args, cwd = ROOT) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8' })

test('back.json: every carried legacy still has its annotation and its proof', () => {
  const r = run(['check'])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /backstruct check: PASS/)
})

test('backstruct refuses an annotation the registry does not declare', () => {
  // The gate has to be able to fail, or the PASS above is a slogan. One entry-
  // free registry and one annotated file is the smallest tree that proves it.
  const dir = mkdtempSync(join(tmpdir(), 'backstruct-'))
  try {
    writeFileSync(join(dir, 'back.json'), JSON.stringify({
      spec: 1, project: 'probe', untilScheme: 'semver',
      scan: [{ glob: '*.mjs', comment: '//' }], entries: [],
    }))
    writeFileSync(join(dir, 'a.mjs'), '// BACKSTRUCT: ghost - a claim with no entry\nexport default 1\n')
    const r = run(['check', '--root', dir])
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /a\.mjs:1: BACKSTRUCT: ghost has no entry/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the vendored grammar carries a rule for every kind the ledger declares', () => {
  // A copy of a grammar goes stale in one direction: it keeps passing. The copy
  // this repo carried was 1.0.0 - seven gates, no `key` migration rule - so this
  // tree's own registry passed a check that could not see two of its entries, and
  // `npm run back` printed PASS over them. The kinds the ledger names are the
  // kinds the copy has to be able to refuse; a kind the map below does not know
  // is the same defect one level up.
  const src = readFileSync(BIN, 'utf8')
  const kinds = [...new Set(JSON.parse(readFileSync(join(ROOT, 'back.json'), 'utf8')).entries.map((e) => e.kind))]
  const rule = {
    surface: 'no deprecatedIn',
    key: 'no migration',
    data: 'no from/to',
    shim: 'shim with no code',
    rename: 'rename with no replace',
    alias: 'alias with no resolves',
    artifact: 'carries no replace',
  }
  for (const kind of kinds) {
    assert.ok(rule[kind], `back.json carries kind ${kind}, which this test cannot judge - teach it the rule`)
    assert.match(src, new RegExp(rule[kind]), `the vendored backstruct has no rule for a \`${kind}\` record (looked for "${rule[kind]}") - re-vendor bin/backstruct.mjs from dhaupin/backstruct`)
  }
})
