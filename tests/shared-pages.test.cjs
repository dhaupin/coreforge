'use strict'

// tests/shared-pages.test.cjs - a page both halves render carries no Liquid.
//
// The landing projects `web/src/shared/*.md` with a dependency-free renderer
// that has no template engine; `sync` writes the docs copy, where Jekyll runs
// Liquid on the raw file before markdown. A token is therefore printed by one
// half and evaluated by the other - and a fence does not help, because Liquid
// runs before the fence is parsed. coreforge#445.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-shared-pages.cjs')

function run(pages) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shared-'))
  if (pages) {
    mkdirSync(join(root, 'web', 'src', 'shared'), { recursive: true })
    for (const [name, body] of Object.entries(pages)) {
      writeFileSync(join(root, 'web', 'src', 'shared', name), body)
    }
  }
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('a Liquid-free shared page passes', () => {
  const res = run({ 'why.md': '# Why\n\nA page the landing and the docs lane both render.\n' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /SHARED: PASS \(1 shared page\(s\), Liquid-free\)/)
})

test('an output token in prose fails by file:line', () => {
  const res = run({ 'why.md': '# Why\n\nUse {{ site.title }} here.\n' })
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /web\/src\/shared\/why\.md:3: Liquid token "\{\{"/)
  assert.match(res.stderr, /the landing prints it literally and the docs lane evaluates it/)
})

test('a tag token fails too', () => {
  const res = run({ 'what.md': '# What\n\n{% include nav.html %}\n' })
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /web\/src\/shared\/what\.md:3: Liquid token "\{%"/)
})

// The obvious fix is the one that does not work: Liquid runs on the raw file,
// so a token inside a fence is evaluated by the docs lane and printed by the
// landing. The gate has to refuse it or it teaches the wrong fix.
test('a token inside a fence still fails', () => {
  const res = run({ 'how.md': '# How\n\n```liquid\n{{ site.title }}\n```\n' })
  assert.equal(res.status, 1, res.stdout)
  assert.match(res.stderr, /web\/src\/shared\/how\.md:4: Liquid token "\{\{"/)
})

test('the message names the two ways out', () => {
  const res = run({ 'why.md': '{{ x }}\n' })
  assert.match(res.stderr, /Move the page to docs\/ if it needs Liquid/)
  assert.match(res.stderr, /write the braces as &#123;&#123; to show them/)
})

test('a tree with no shared pages is a skip, not a failure', () => {
  const res = run(null)
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /SHARED: SKIP \(no web\/src\/shared/)
})

test('an empty shared dir is a skip', () => {
  const res = run({})
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /SHARED: SKIP \(web\/src\/shared holds no \.md page\)/)
})

test('the dogfood passes', () => {
  const res = spawnSync(process.execPath, [GATE, '--root', ROOT], { encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /SHARED: PASS \(3 shared page\(s\), Liquid-free\)/)
})
