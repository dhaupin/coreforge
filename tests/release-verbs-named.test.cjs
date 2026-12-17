'use strict'

// tests/release-verbs-named.test.cjs - the release verbs run in CI, where a wrong
// directory is the common failure. A bare ENOENT stack out of node:fs names
// neither the file nor the fix.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const run = (script, args, cwd) =>
  spawnSync(process.execPath, [join(ROOT, 'lib', script), ...args], { encoding: 'utf8', cwd })

test('release-notes names the file it could not read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-notes-'))
  try {
    const r = run('release-notes.cjs', ['--root', dir], dir)
    assert.equal(r.status, 2)
    assert.match(r.stderr, /package\.json not found/)
    assert.doesNotMatch(r.stderr, /node:fs|ENOENT/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('publish declare names a directory that is not a site', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-pub-'))
  try {
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'coreforge.mjs'), 'publish', 'declare', '--publishes', 'npm', dir], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /no site\.config\.js at/)
    assert.doesNotMatch(r.stderr, /ENOENT/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
