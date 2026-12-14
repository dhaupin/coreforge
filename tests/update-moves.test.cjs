'use strict'

// The moved-page contract. `docs/cli.md` collided with every adopter's own CLI
// page at `cli/`, and `update` cannot merge two pages onto one permalink - it
// keeps the site's file and the shell's reference disappears silently (six of
// nine trees in the 1.5.1 sweep). The shell's page ships as
// `docs/shell-cli.md` at `shell-cli/`, and update moves a copy that is still
// the shell's rather than leaving two pages claiming one URL.
//
// Also pinned here: a staged conflict copy is not the site's work (its
// directory ignores itself), and `--out` writes only where it is told.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const {
  mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, cpSync, appendFileSync, readdirSync,
} = require('node:fs')
const { createHash } = require('node:crypto')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')
const TEMPLATE = join(REPO_ROOT, 'templates', 'site')
const GENERATOR = join(REPO_ROOT, 'lib', 'template.mjs')

const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

// A tree stamped at the 1.6.0 shape: the shell's CLI page at `docs/cli.md`,
// served at `cli/`, recorded in the receipt as the shell's own bytes.
function stampedAtOldShape(name) {
  const dir = mkdtempSync(join(tmpdir(), `coreforge-${name}-`))
  writeFileSync(join(dir, 'site.json'), JSON.stringify({
    name, url: `https://${name}.example`, repo: `https://github.com/example/${name}`,
  }))
  const created = cli(['create', dir])
  assert.equal(created.status, 0, created.stdout + created.stderr)

  const oldPage = readFileSync(join(dir, 'docs', 'shell-cli.md'), 'utf8')
    .replace('permalink: shell-cli/', 'permalink: cli/')
  rmSync(join(dir, 'docs', 'shell-cli.md'))
  writeFileSync(join(dir, 'docs', 'cli.md'), oldPage)

  const stampPath = join(dir, '.coreforge', 'stamp.json')
  const receipt = JSON.parse(readFileSync(stampPath, 'utf8'))
  delete receipt.files['docs/shell-cli.md']
  receipt.files['docs/cli.md'] = sha(Buffer.from(oldPage))
  writeFileSync(stampPath, JSON.stringify(receipt, null, 2) + '\n')
  return dir
}

test('the template ships the shell CLI page under its own name and URL', () => {
  const page = readFileSync(join(TEMPLATE, 'docs', 'shell-cli.md'), 'utf8')
  assert.match(page, /^permalink: shell-cli\/$/m, 'the shell page must not claim the site\'s cli/ permalink')
  assert.ok(!existsSync(join(TEMPLATE, 'docs', 'cli.md')), 'docs/cli.md must stay the site\'s own page')
})

test('update moves a shell CLI page to its own URL, not a second page on cli/', () => {
  const dir = stampedAtOldShape('movesite')
  const r = cli(['update', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /^moved: docs\/cli\.md -> docs\/shell-cli\.md$/m, 'update must report the move')
  assert.ok(!existsSync(join(dir, 'docs', 'cli.md')), 'the shell\'s copy must not stay at cli/')
  const moved = readFileSync(join(dir, 'docs', 'shell-cli.md'), 'utf8')
  assert.match(moved, /^permalink: shell-cli\/$/m)
})

test('a site-authored CLI page stays where it is, and the shell\'s lands beside it', () => {
  const dir = stampedAtOldShape('keepsite')
  appendFileSync(join(dir, 'docs', 'cli.md'), '\nThis site wrote this page.\n')
  const r = cli(['update', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /kept: the shell's CLI reference moved to docs\/shell-cli\.md/)
  const site = readFileSync(join(dir, 'docs', 'cli.md'), 'utf8')
  assert.match(site, /This site wrote this page/, 'a page the site authored is never moved or overwritten')
  assert.ok(existsSync(join(dir, 'docs', 'shell-cli.md')), 'the shell\'s reference lands under its own URL')
})

test('a staged conflict copy cannot be committed: the updates dir ignores itself', () => {
  const dir = stampedAtOldShape('conflictsite')
  // A shell file the site edited, against a receipt that records neither: the
  // one shape that stages a copy.
  const theme = join(dir, 'docs', 'theme.md')
  appendFileSync(theme, '\nsite edit\n')
  const stampPath = join(dir, '.coreforge', 'stamp.json')
  const receipt = JSON.parse(readFileSync(stampPath, 'utf8'))
  receipt.files['docs/theme.md'] = 'deadbeef'
  writeFileSync(stampPath, JSON.stringify(receipt, null, 2) + '\n')

  const r = cli(['update', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const staged = join(dir, '.coreforge', 'updates')
  assert.ok(existsSync(join(staged, 'docs', 'theme.md')), 'the conflicted copy is staged')
  const marker = readFileSync(join(staged, '.gitignore'), 'utf8')
  assert.match(marker, /^\*$/m, 'the staging dir must ignore its own contents')
})

test('the generator writes only where --out points', () => {
  const snapshot = (dir) => {
    const out = []
    const walk = (d, rel) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name
        if (e.isDirectory()) walk(join(d, e.name), r)
        else out.push(`${r} ${sha(readFileSync(join(d, e.name)))}`)
      }
    }
    walk(dir, '')
    return out.sort().join('\n')
  }
  const before = snapshot(TEMPLATE)
  const dest = mkdtempSync(join(tmpdir(), 'coreforge-out-'))
  const r = spawnSync(process.execPath, [GENERATOR, '--out', dest], { cwd: REPO_ROOT, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.ok(existsSync(join(dest, 'site.config.js')), 'the generator writes the template into --out')
  assert.equal(snapshot(TEMPLATE), before, 'a --out run must not touch the repo\'s templates/site')
})
