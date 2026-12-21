'use strict'

// The version census GATE, not the library: `lib/version-census.cjs` is proven
// by tests/version-census.test.cjs, but the wrapper's contract - exit code,
// SKIP on a single ecosystem, `--expect`, the `--root` flag - is what CI and
// `npm run check` actually read. Nothing called it, so it could have stopped
// refusing and every leg would have stayed green (the hole the gate-reach
// census in tests/gate-reach.test.cjs now closes for every gate).

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATE = path.join(__dirname, '..', 'lib', 'gates', 'check-version-census.cjs')

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-census-gate-'))
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, body)
  }
  return dir
}

const npm = (v) => JSON.stringify({ name: 'demo', version: v }, null, 2)
const py = (v) => `[project]\nname = "demo"\nversion = "${v}"\n`

function run(dir, ...extra) {
  const r = spawnSync(process.execPath, [GATE, '--root', dir, ...extra], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

test('one ecosystem has nothing to reconcile and says so', () => {
  const dir = fixture({ 'package.json': npm('1.2.3') })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /VERSION CENSUS: SKIP \(package\.json - one ecosystem/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('two manifests that agree pass, naming each one', () => {
  const dir = fixture({ 'package.json': npm('1.2.3'), 'pyproject.toml': py('1.2.3') })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /VERSION CENSUS: PASS \(package\.json 1\.2\.3, pyproject\.toml 1\.2\.3\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('two manifests that disagree are refused, with both numbers', () => {
  const dir = fixture({ 'package.json': npm('1.2.3'), 'pyproject.toml': py('1.2.4') })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /VERSION CENSUS: FAIL/)
    assert.match(r.out, /manifests disagree: package\.json 1\.2\.3 != pyproject\.toml 1\.2\.4/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('--expect refuses a cut the tree did not declare', () => {
  const dir = fixture({ 'package.json': npm('1.2.3'), 'pyproject.toml': py('1.2.3') })
  try {
    const r = run(dir, '--expect', '2.0.0')
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /expected 2\.0\.0, found package\.json 1\.2\.3, pyproject\.toml 1\.2\.3/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a member that inherits the workspace version is refused, not guessed', () => {
  const dir = fixture({
    'package.json': npm('1.2.3'),
    'Cargo.toml': '[workspace]\nmembers = ["core"]\n',
    'core/Cargo.toml': '[package]\nname = "core"\nversion.workspace = true\n',
  })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /core\/Cargo\.toml: version inherits the workspace/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
