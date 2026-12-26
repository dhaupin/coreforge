'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')

test('create --docs-only stamps a web-less shell with an empty launcher', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-docs-only-'))
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.example', repo: 'https://github.com/acme/acme',
    }))
    const created = spawnSync(process.execPath, [CLI, 'create', dir, '--docs-only'], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)

    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /docsOnly: true/)
    assert.ok(!existsSync(join(dir, 'web', 'package.json')), 'docs-only must not ship the web app')
    assert.ok(existsSync(join(dir, 'docs', '_config.yml')))
    assert.match(cfg, /apps: \[\],/)

    const build = spawnSync(process.execPath, [CLI, 'build', dir], { encoding: 'utf8' })
    assert.equal(build.status, 0, build.stdout + build.stderr)

    const doc = spawnSync(process.execPath, [CLI, 'doctor', dir], { encoding: 'utf8' })
    assert.equal(doc.status, 0, doc.stdout + doc.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The other half of the same fact: sync skips its docs/* targets when the docs
// half is off, and update read the template anyway - so a landing-only tree got
// the whole docs lane written back on its first update (Gemfile, layouts,
// includes, five pages). `create` cannot stamp this shape (the template ships
// docs), so the fixture is a landing stamp with the switch flipped and docs/
// removed, which is how a site that wants one page actually arrives here.
test('a docs-disabled tree gets no docs lane back from update', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-docs-off-'))
  try {
    const created = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'acme', '--url', 'https://acme.example', '--repo', 'https://github.com/acme/acme'], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)

    const cfgPath = join(dir, 'site.config.js')
    const cfg = readFileSync(cfgPath, 'utf8').replace('docs: {\n    enabled: true,', 'docs: {\n    enabled: false,')
    writeFileSync(cfgPath, cfg)
    rmSync(join(dir, 'docs'), { recursive: true, force: true })
    rmSync(join(dir, '.github', 'workflows', 'docs-deploy.yml'), { force: true })

    const sync = spawnSync(process.execPath, [CLI, 'sync', dir], { encoding: 'utf8' })
    assert.equal(sync.status, 0, sync.stdout + sync.stderr)
    assert.ok(!existsSync(join(dir, 'docs')), 'sync must not re-create the docs half')

    const update = spawnSync(process.execPath, [CLI, 'update', '--check', dir], { encoding: 'utf8' })
    assert.notEqual(update.status, 2, update.stdout + update.stderr)
    // The site edited its own config, so `site-owned drift (kept):` is expected; a docs lane
    // is not.
    assert.doesNotMatch(update.stdout, /^added: docs\//m, 'update must not want the docs lane back')
    assert.doesNotMatch(update.stdout, /docs-deploy\.yml/, 'update must not want the docs workflow back')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
