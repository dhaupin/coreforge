'use strict'

// Performance budget: the gate measures the built gzip sizes, passes under the
// site.config.performance budget, bites over it, and skips without a dist.

const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')

function run(script, cwd) {
  try {
    return { code: 0, out: execFileSync('node', [script], { cwd, encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

function tempTree(jsBytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-perf-'))
  fs.mkdirSync(path.join(dir, 'lib', 'gates'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'web', 'dist', 'assets'), { recursive: true })
  fs.copyFileSync(path.join(REPO, 'site.config.js'), path.join(dir, 'site.config.js'))
  fs.copyFileSync(path.join(REPO, 'lib', 'root.cjs'), path.join(dir, 'lib', 'root.cjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'ownership.mjs'), path.join(dir, 'lib', 'ownership.mjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'gate-flags.cjs'), path.join(dir, 'lib', 'gate-flags.cjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'gates', 'check-performance.cjs'), path.join(dir, 'lib', 'gates', 'check-performance.cjs'))
  if (jsBytes) fs.writeFileSync(path.join(dir, 'web', 'dist', 'assets', 'app.js'), crypto.randomBytes(jsBytes))
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
  return dir
}

test('perf:check passes under budget', () => {
  const dir = tempTree(1024)
  const r = run(path.join(dir, 'lib', 'gates', 'check-performance.cjs'), dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PERF: PASS/)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('perf:check bites over budget', () => {
  const dir = tempTree(400 * 1024)
  const r = run(path.join(dir, 'lib', 'gates', 'check-performance.cjs'), dir)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /PERF: FAIL/)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('perf:check skips without a dist', () => {
  const dir = tempTree(0)
  fs.rmSync(path.join(dir, 'web', 'dist'), { recursive: true, force: true })
  const r = run(path.join(dir, 'lib', 'gates', 'check-performance.cjs'), dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PERF: SKIP/)
  fs.rmSync(dir, { recursive: true, force: true })
})
