'use strict'

// tests/release-verbs-named.test.cjs - the release verbs run in CI, where a wrong
// directory is the common failure. A bare ENOENT stack out of node:fs names
// neither the file nor the fix.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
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

test('publish declare names a directory that is neither a site nor a package', () => {
  // A la carte changed the answer, not the shape of it: a tree with no
  // site.config.js but with a package.json can now declare the lane in
  // release.config.json. A directory with neither is still refused, by name.
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-pub-'))
  try {
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'coreforge.mjs'), 'publish', 'declare', '--publishes', 'npm', dir], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /no site\.config\.js and no package\.json at/)
    assert.doesNotMatch(r.stderr, /ENOENT/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('publish declare bootstraps release.config.json in a product repo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-bare-'))
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'product', version: '1.0.0' }, null, 2))
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'coreforge.mjs'), 'publish', 'declare', '--publishes', 'npm', dir], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const cfg = JSON.parse(readFileSync(join(dir, 'release.config.json'), 'utf8'))
    assert.deepEqual(cfg.publishers, ['npm'])
    const lane = readFileSync(join(dir, '.github', 'workflows', 'publish.yml'), 'utf8')
    assert.match(lane, /npx --no-install coreforge verify-release/)
    assert.match(lane, /tags: \['v\*'\]/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('publish declare names a malformed release.config.json on the write path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-bad-release-'))
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'product', version: '1.0.0' }, null, 2))
    writeFileSync(join(dir, 'release.config.json'), '{ "publishers": ["npm"],\n')
    const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'coreforge.mjs'), 'publish', 'declare', dir], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /release\.config\.json: not valid JSON - /)
    assert.doesNotMatch(r.stderr, /node:internal/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a refused publish declare leaves the site config untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-atomic-declare-'))
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'product', version: '1.0.0' }, null, 2))
    writeFileSync(join(dir, 'Cargo.toml'), '[package]\nname = "product"\nversion = "1.0.0"\n')
    const cfg = `export default {\n  release: { publishers: ['npm'], cratesPackage: 'x; echo PWNED' },\n}\n`
    writeFileSync(join(dir, 'site.config.js'), cfg)
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'bin', 'coreforge.mjs'), 'publish', 'declare', '--publishes', 'npm,crates', dir],
      { encoding: 'utf8' },
    )
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /cratesPackage must be a Cargo package name/)
    assert.equal(readFileSync(join(dir, 'site.config.js'), 'utf8'), cfg, 'the refused declare rewrote the config')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
