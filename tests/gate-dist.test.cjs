'use strict'

// tests/gate-dist.test.cjs - an audit that graded nothing must not say PASS.
//
// `check-head` and `check-shipped` both resolve a dist directory and skip when
// it is absent, because before a build there is legitimately nothing to grade.
// But `--dist` is how a tree whose output an external generator owns names its
// directory, and a typo'd path used to read as a clean SKIP (exit 0) - the
// audit reported nothing about the tree and CI stayed green. An explicit path
// is a claim, so it fails when the directory is not there; the derived default
// still skips.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO = resolve(dirname(__filename), '..')
const GATES = {
  HEAD: join(REPO, 'lib', 'gates', 'check-head.cjs'),
  SHIPPED: join(REPO, 'lib', 'gates', 'check-shipped.cjs'),
}

const run = (gate, args) => {
  const r = spawnSync(process.execPath, [gate, ...args], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

const tree = () => {
  const root = mkdtempSync(join(tmpdir(), 'cf-dist-'))
  mkdirSync(join(root, 'web'), { recursive: true })
  return root
}

for (const [tag, gate] of Object.entries(GATES)) {
  test(`${tag}: an explicit --dist that does not exist fails, and names the path`, () => {
    const root = tree()
    try {
      const missing = join(root, 'not-built')
      const { code, out } = run(gate, ['--root', root, '--dist', 'not-built'])
      assert.equal(code, 1, out)
      assert.match(out, /FAIL/)
      assert.ok(out.includes(missing), `the message must name the absolute path, got: ${out}`)
      assert.match(out, /does not exist/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test(`${tag}: the derived default still skips before a build`, () => {
    const root = tree()
    try {
      const { code, out } = run(gate, ['--root', root])
      assert.equal(code, 0, out)
      assert.match(out, /SKIP/)
      // and the skip names a path the reader can use - never a ../../ escape
      assert.doesNotMatch(out, /\.\.\//)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test(`${tag}: an existing but empty dist fails instead of passing`, () => {
    const root = tree()
    try {
      mkdirSync(join(root, 'web', 'dist'), { recursive: true })
      writeFileSync(join(root, 'web', 'dist', 'keep.txt'), 'x')
      const { code, out } = run(gate, ['--root', root])
      assert.equal(code, 1, out)
      assert.match(out, /FAIL/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
}

test('a malformed flag refuses instead of auditing the default tree', () => {
  for (const [tag, gate] of Object.entries(GATES)) {
    // a flag with no value used to fall back to the gate's own tree
    const bare = run(gate, ['--root'])
    assert.equal(bare.code, 2, `${tag}: ${bare.out}`)
    assert.match(bare.out, /--root needs a value/)
    // a value that is really the next flag used to resolve to a dir named "--dist"
    const stolen = run(gate, ['--root', '--dist'])
    assert.equal(stolen.code, 2, `${tag}: ${stolen.out}`)
    assert.match(stolen.out, /--root needs a value/)
    // a typo used to be ignored, so the default tree was audited in silence
    const typo = run(gate, ['--root', '.', '--distt', 'x'])
    assert.equal(typo.code, 2, `${tag}: ${typo.out}`)
    assert.match(typo.out, /unknown flag\(s\): --distt/)
  }
})
