'use strict'

// The generated theme surfaces never ship a scaffold token (issue #204). #204
// met that by filling `__NAME__` in the built-in pack's header, which a tree
// with no vendored pack falls back to (every 1.1.x tree, migrated by `update`,
// which may not write site-owned files). The header names the SHELL's palette,
// not the site's, so it carries no token at all now - the requirement holds and
// there is nothing left to remember to fill.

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

test('the built-in pack names the shell, so it carries no scaffold token', () => {
  // The TEMPLATE's pack is the built-in one a stamp ships.
  const tpl = read(REPO, 'templates', 'site', 'web', 'src', 'themes', 'default.css')
  assert.doesNotMatch(tpl, TOKEN, 'the template pack ships a scaffold token')
  assert.match(tpl, /^\/\* the shell's default theme/)
})

test("the dogfood's own pack carries the same neutral header", () => {
  assert.match(read(REPO, 'web', 'src', 'themes', 'default.css'), /^\/\* the shell's default theme/)
})

test('the dogfood\'s own generated surfaces carry no scaffold token', () => {
  for (const rel of ['web/src/themes/active.css', 'web/src/theme-paper.js', 'web/public/theme-boot.js']) {
    const text = read(REPO, rel)
    assert.doesNotMatch(text, TOKEN, `${rel} ships a scaffold token`)
  }
  assert.match(read(REPO, 'web/src/themes/active.css'), /^\/\* GENERATED[\s\S]*\n\/\* the shell's default theme/m)
})

test('a tree with no vendored pack gets the shell header, not a scaffold token', () => {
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
    assert.match(active, /\n\/\* the shell's default theme/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
