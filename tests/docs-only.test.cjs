'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')

test('create --docs-only stamps a web-less shell with the family suite', () => {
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
    assert.match(cfg, /apps: \[\n    \{ id: "vant"/)

    const build = spawnSync(process.execPath, [CLI, 'build', dir], { encoding: 'utf8' })
    assert.equal(build.status, 0, build.stdout + build.stderr)

    const doc = spawnSync(process.execPath, [CLI, 'doctor', dir], { encoding: 'utf8' })
    assert.equal(doc.status, 0, doc.stdout + doc.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
