'use strict'

// tests/create-publishers.test.cjs - create writes the declaration and the lane
// together, or it refuses. A stamped tree whose config claims pypi and whose
// lane publishes npm is the drift the connector model exists to end.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')

function stamp(args) {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-create-')), 'site')
  const res = spawnSync(process.execPath, [join(ROOT, 'bin/coreforge.mjs'), 'create', dir, ...args], {
    encoding: 'utf8',
  })
  return { dir, res }
}

test('create --publishes declares the set and renders the lane to match', () => {
  const { dir, res } = stamp(['--name', 'demo', '--url', 'https://demo.example.com', '--repo', 'acme/demo', '--publishes', 'pypi,crates'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.doesNotMatch(res.stdout + res.stderr, /placeholder residue/)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /release: \{ publishers: \['npm', 'pypi', 'crates'\], refuseZero: false \}/)
    const lane = readFileSync(join(dir, '.github/workflows/publish.yml'), 'utf8')
    assert.match(lane, /^ {2}publish-pypi:$/m)
    assert.match(lane, /^ {2}publish-crates:$/m)
    assert.match(lane, /npx --no-install coreforge verify-release --pypi/)
    assert.doesNotMatch(lane, /__[A-Z_]+__/, 'the lane carries no unfilled placeholder')
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create without --publishes stays npm-only', () => {
  const { dir, res } = stamp(['--name', 'demo2', '--url', 'https://demo2.example.com', '--repo', 'acme/demo2'])
  try {
    assert.equal(res.status, 0, res.stdout + res.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /release: \{ publishers: \['npm'\], refuseZero: false \}/)
    const lane = readFileSync(join(dir, '.github/workflows/publish.yml'), 'utf8')
    assert.doesNotMatch(lane, /publish-pypi/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('create --publishes refuses an uncurated registry by name', () => {
  const { dir, res } = stamp(['--name', 'demo3', '--url', 'https://demo3.example.com', '--repo', 'acme/demo3', '--publishes', 'maven'])
  try {
    assert.equal(res.status, 1)
    assert.match(res.stdout + res.stderr, /maven: no connector in lib\/publish/)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
