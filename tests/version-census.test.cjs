'use strict'

// tests/version-census.test.cjs - the census is only useful if it refuses.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const census = require('../lib/version-census.cjs')

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-census-'))
  for (const [name, body] of Object.entries(files)) writeFileSync(join(root, name), body)
  return root
}
const py = (v) => `[project]\nname = "demo"\nversion = "${v}"\n`
const cargo = (v) => `[package]\nname = "demo"\nversion = "${v}"\n`
const pkg = (v) => JSON.stringify({ name: 'demo', version: v })

test('three manifests that agree pass', () => {
  const root = tree({ 'package.json': pkg('1.8.0'), 'pyproject.toml': py('1.8.0'), 'Cargo.toml': cargo('1.8.0') })
  try {
    assert.deepEqual(census.problems(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a disagreeing manifest fails by name', () => {
  const root = tree({ 'package.json': pkg('1.8.0'), 'pyproject.toml': py('1.8.1') })
  try {
    const problems = census.problems(root)
    assert.equal(problems.length, 1)
    assert.match(problems[0], /package\.json 1\.8\.0 != pyproject\.toml 1\.8\.1/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('an expected version the tree does not state fails by name', () => {
  const root = tree({ 'package.json': pkg('1.8.0') })
  try {
    const problems = census.problems(root, '1.9.0')
    assert.match(problems[0], /expected 1\.9\.0, found package\.json 1\.8\.0/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a workspace-inherited version is refused, not guessed', () => {
  const root = tree({ 'Cargo.toml': '[package]\nname = "demo"\nversion = { workspace = true }\n' })
  try {
    const problems = census.problems(root)
    assert.match(problems[0], /inherits the workspace/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the live tree passes its own census', () => {
  assert.deepEqual(census.problems(join(__dirname, '..')), [])
})
