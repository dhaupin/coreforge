'use strict'

// The docs gems gate: one generated file names a plugin, one hand-owned file
// must carry its gem. pipestruct's docs lane went dark on exactly this drift
// (the config was regenerated with jekyll-redirect-from, the Gemfile still had
// the older rig's list) and no gate that avoids Ruby noticed.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATE = path.join(__dirname, '..', 'lib', 'gates', 'check-docs-gems.cjs')

function fixture({ plugins, gems }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-gems-'))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'docs', '_config.yml'),
    `title: site\nplugins:\n${plugins.map((p) => `  - ${p}\n`).join('')}`,
  )
  fs.writeFileSync(
    path.join(root, 'docs', 'Gemfile'),
    `source 'https://rubygems.org'\n${gems.map((g) => `gem '${g}'\n`).join('')}`,
  )
  return root
}

function run(root) {
  const r = spawnSync('node', [GATE, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` }
}

test('a plugin with its gem passes', () => {
  const r = run(fixture({ plugins: ['jekyll-redirect-from'], gems: ['jekyll', 'jekyll-redirect-from'] }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DOCS GEMS: PASS/)
})

test('a plugin with no gem fails by name, and says what the build does', () => {
  const r = run(fixture({ plugins: ['jekyll-redirect-from'], gems: ['jekyll'] }))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /docs\/Gemfile does not declare it/)
  assert.match(r.out, /cannot load such file -- jekyll-redirect-from/)
})

test('a gem the config does not load is not a problem', () => {
  const r = run(fixture({ plugins: ['jekyll-redirect-from'], gems: ['jekyll-redirect-from', 'bigdecimal', 'base64'] }))
  assert.equal(r.code, 0, r.out)
})

test('a tree with no docs pair passes (the gate is a comparison, not a marker)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-gems-empty-'))
  const r = run(root)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /no docs\/_config.yml \+ Gemfile pair/)
})
