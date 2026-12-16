'use strict'

// The generated theme surfaces name the SITE (issue #204). The shell's built-in
// pack is a scaffold artifact: it carries `__NAME__` where the site's name
// belongs, and `create` fills it for a fresh stamp. A tree that never got its
// own pack (every 1.1.x tree, migrated by `update`, which may not write
// site-owned files) falls back to the built-in copy, so `sync` has to fill the
// token or the adopter ships `/* __NAME__ shell theme ... */` as the first line
// of a file it is told to read.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const TOKEN = /__[A-Z][A-Z0-9_]*__/

const read = (...p) => fs.readFileSync(path.join(...p), 'utf8')

test('the built-in pack still carries the placeholder, so the fill is load-bearing', () => {
  // The TEMPLATE's pack is the built-in one a stamp ships; the dogfood's own
  // pack is the site's vendored copy and carries the site's name (the two were
  // one file until 1.7.1, so the dogfood shipped `__NAME__` in its header).
  assert.match(read(REPO, 'templates', 'site', 'web', 'src', 'themes', 'default.css'), TOKEN)
})

test('the dogfood\'s own pack names the site, not the scaffold token', () => {
  assert.match(read(REPO, 'web', 'src', 'themes', 'default.css'), /^\/\* coreforge shell theme/)
})

test('the dogfood\'s own generated surfaces carry no scaffold token', () => {
  for (const rel of ['web/src/themes/active.css', 'web/src/theme-paper.js', 'web/public/theme-boot.js']) {
    const text = read(REPO, rel)
    assert.doesNotMatch(text, TOKEN, `${rel} ships a scaffold token`)
  }
  assert.match(read(REPO, 'web/src/themes/active.css'), /^\/\* GENERATED[\s\S]*\n\/\* coreforge shell theme/m)
})

test('a tree with no vendored pack gets its own name in active.css', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-theme-token-'))
  try {
    const created = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'acme', '--url', 'https://acme.example', '--repo', 'https://github.com/acme/acme'], { cwd: REPO, encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)
    // The pre-1.5 shape: no vendored pack, so the built-in one is the source.
    fs.rmSync(path.join(dir, 'web/src/themes/default.css'))
    const synced = spawnSync(process.execPath, [CLI, 'sync', dir], { cwd: REPO, encoding: 'utf8' })
    assert.equal(synced.status, 0, synced.stdout + synced.stderr)
    const active = read(dir, 'web/src/themes/active.css')
    assert.doesNotMatch(active, TOKEN, 'the generated active.css must not ship a scaffold token')
    assert.match(active, /\n\/\* acme shell theme/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
