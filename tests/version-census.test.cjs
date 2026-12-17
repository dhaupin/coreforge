'use strict'

// tests/version-census.test.cjs - the census is only useful if it refuses.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { dirname } = require('node:path')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const census = require('../lib/version-census.cjs')

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-census-'))
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), body)
  }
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

test('a workspace root states the version its members inherit', () => {
  const root = tree({
    'package.json': pkg('1.0.0'),
    'Cargo.toml': '[workspace]\nmembers = ["crates/a"]\n\n[workspace.package]\nversion = "1.0.0"\n',
    'crates/a/Cargo.toml': '[package]\nname = "a"\nversion.workspace = true\n',
  })
  try {
    assert.deepEqual(census.problems(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a second distribution is censused, not skipped', () => {
  // A native wheel beside the npm package is a separate PyPI project with its
  // own pyproject; reading only the root manifest let it drift silently.
  const root = tree({
    'package.json': pkg('1.0.0'),
    'pyproject.toml': py('1.0.0'),
    'crates/a/pyproject.toml': '[project]\nname = "demo-native"\nversion = "0.9.0"\n',
  })
  try {
    const problems = census.problems(root)
    assert.equal(problems.length, 1)
    assert.match(problems[0], /crates\/a\/pyproject\.toml 0\.9\.0/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a sample tree is not a version surface', () => {
  const root = tree({
    'package.json': pkg('1.0.0'),
    'examples/demo/pyproject.toml': '[project]\nname = "demo"\nversion = "0.0.1"\n',
  })
  try {
    assert.deepEqual(census.problems(root), [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a workspace root with no version still refuses an inherited member', () => {
  const root = tree({
    'package.json': pkg('1.0.0'),
    'Cargo.toml': '[workspace]\nmembers = ["crates/a"]\n',
    'crates/a/Cargo.toml': '[package]\nname = "a"\nversion.workspace = true\n',
  })
  try {
    assert.match(census.problems(root)[0], /crates\/a\/Cargo\.toml: version inherits the workspace/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
