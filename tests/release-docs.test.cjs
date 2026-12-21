'use strict'

// tests/release-docs.test.cjs - the two release-receipt gates (issue #311).
//
// `check-changelog` holds the changelog to the version the tree ships, and
// `check-discussion` holds every version to a post in the docs lane. Both are
// "the claim and the receipt cannot disagree" gates, so both are tested from
// the refusal side: a green fixture proves little if the gate also passes the
// shapes it exists to refuse.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATES = path.join(__dirname, '..', 'lib', 'gates')
const CHANGELOG_GATE = path.join(GATES, 'check-changelog.cjs')
const DISCUSSION_GATE = path.join(GATES, 'check-discussion.cjs')

const GOOD_CHANGELOG = `# Changelog

## [Unreleased]

## [1.10.0] - 2026-12-19

A release.

### Fixed: a thing that was broken (#42)

- The thing is not broken now.
`

function tree({ version = '1.10.0', changelog = GOOD_CHANGELOG, files = ['CHANGELOG.md'], post = null } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-release-'))
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'acme', version, files }, null, 2))
  if (changelog !== null) fs.writeFileSync(path.join(root, 'CHANGELOG.md'), changelog)
  if (post !== null) {
    fs.mkdirSync(path.join(root, 'docs', 'discussions'), { recursive: true })
    fs.writeFileSync(path.join(root, 'docs', 'discussions', `announcing-v${version}.md`), post)
  }
  return root
}

// The four docs-lane fields plus the post's own version. `nav_order:` is NOT
// here on purpose: the template's instructions never asked for it, nothing in
// the lane reads it, and requiring it made an adopter's first cut red.
const GOOD_POST = `---
permalink: discussions/announcing-v1.10.0/
layout: default
title: Announcing v1.10.0
description: one sentence.
version: 1.10.0
---

# Announcing v1.10.0
`

function run(gate, root) {
  const r = spawnSync(process.execPath, [gate, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}\n${r.stderr}` }
}

test('changelog: a Keep-a-Changelog file at the packaged version passes', () => {
  const r = run(CHANGELOG_GATE, tree())
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /CHANGELOG: PASS \(\[1\.10\.0\] - 2026-12-19 is the top release\)/)
})

test('changelog: the top dated heading must name the packaged version', () => {
  const r = run(CHANGELOG_GATE, tree({ version: '1.11.0' }))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /CHANGELOG\.md:5: top release heading is \[1\.10\.0\], but package\.json says 1\.11\.0/)
})

test('changelog: an Unreleased block with entries passes while the dated top names the version', () => {
  const changelog = GOOD_CHANGELOG.replace('## [Unreleased]\n', '## [Unreleased]\n\n### Added\n\n- Not shipped yet.\n')
  const r = run(CHANGELOG_GATE, tree({ changelog }))
  assert.equal(r.code, 0, r.out)
})

test('changelog: a bare Fixed section is accepted - the family writes notes that way', () => {
  const changelog = GOOD_CHANGELOG.replace('### Fixed: a thing (#12)', '### Fixed')
  const r = run(CHANGELOG_GATE, tree({ changelog }))
  assert.equal(r.code, 0, r.out)
})

test('changelog: npm must ship the changelog', () => {
  const r = run(CHANGELOG_GATE, tree({ files: ['bin', 'lib'] }))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /"files" does not carry CHANGELOG\.md/)
})

test('changelog: a tree with no changelog is skipped, not failed', () => {
  const r = run(CHANGELOG_GATE, tree({ changelog: null }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /CHANGELOG: SKIP/)
})

test('discussion: a post carrying the packaged version passes', () => {
  const r = run(DISCUSSION_GATE, tree({ post: GOOD_POST }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DISCUSSION: PASS \(1\.10\.0 is announced/)
})

test('discussion: a version with no post fails and names the file it looked for', () => {
  const root = tree()
  fs.mkdirSync(path.join(root, 'docs', 'discussions'), { recursive: true })
  const r = run(DISCUSSION_GATE, root)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /docs\/discussions\/announcing-v1\.10\.0\.md: no post for 1\.10\.0/)
})

test('discussion: a post announcing another version is refused by line', () => {
  const r = run(DISCUSSION_GATE, tree({ post: GOOD_POST.replace('version: 1.10.0', 'version: 1.9.0') }))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /announcing-v1\.10\.0\.md:6: version: 1\.9\.0, but package\.json says 1\.10\.0/)
})

test('discussion: a post without nav_order passes - the field is inert, not required', () => {
  const r = run(DISCUSSION_GATE, tree({ post: GOOD_POST }))
  assert.equal(r.code, 0, r.out)
  assert.doesNotMatch(r.out, /nav_order/)
})

test('discussion: a post that still carries nav_order passes too', () => {
  const r = run(DISCUSSION_GATE, tree({ post: GOOD_POST.replace('version: 1.10.0\n', 'version: 1.10.0\nnav_order: 1\n') }))
  assert.equal(r.code, 0, r.out)
})

test('discussion: a post missing its version receipt is refused', () => {
  const r = run(DISCUSSION_GATE, tree({ post: GOOD_POST.replace('version: 1.10.0\n', '') }))
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /frontmatter has no `version:`/)
})

test('discussion: a tree with no docs lane is skipped, not failed', () => {
  const r = run(DISCUSSION_GATE, tree())
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DISCUSSION: SKIP/)
})

// A stamp ships a starter changelog (`## [Unreleased]` and nothing else) and a
// discussions lane with no posts. Demanding a receipt from a version nobody has
// cut made every fresh site red on its first push, which is the one thing a
// gate must never do. The law starts at the first dated heading.

test('changelog: a starter changelog with no release passes by name', () => {
  const r = run(CHANGELOG_GATE, tree({ changelog: '# Changelog\n\n## [Unreleased]\n\n- the first thing this site does\n', files: ['bin'] }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /CHANGELOG: PASS \(no dated release yet/)
})

test('discussion: an unreleased version owes no post', () => {
  const root = tree({ changelog: '# Changelog\n\n## [Unreleased]\n' })
  fs.mkdirSync(path.join(root, 'docs', 'discussions'), { recursive: true })
  const r = run(DISCUSSION_GATE, root)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /DISCUSSION: SKIP \(1\.10\.0 is unreleased/)
})
