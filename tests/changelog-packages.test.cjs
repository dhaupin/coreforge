'use strict'

// tests/changelog-packages.test.cjs - a nested release carries its own notes (coreforge#326).
//
// With `release.packages`, one tree publishes N packages and the lane's notes
// job runs `release-notes --root <pkg dir>`. So the receipt for a nested cut is
// `<dir>/CHANGELOG.md`, and a gate that only graded the root's version let a
// nested release ship with no notes while a root bump reddened a tree whose
// root had not changed at all.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const GATE = join(ROOT, 'lib/gates/check-changelog.cjs')

const ROOT_LOG = `# Changelog

## [Unreleased]

## [1.0.0] - 2026-01-01

### Fixed: the root cut (#1)

The root package's own receipt.
`

// `shape` picks the declaration a tree may use: the site's `release:` block, or
// the a-la-carte `release.config.json` beside package.json.
function tree({ packages = true, nestedLog = true, rootHeading = null, shape = 'site', nestedFiles, nestedBody } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-changelog-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'rootpkg', version: '1.0.0', files: ['CHANGELOG.md'] }, null, 2))
  writeFileSync(join(dir, 'CHANGELOG.md'), rootHeading ? ROOT_LOG + `\n${rootHeading}\n` : ROOT_LOG)
  const declaration = packages ? { packages: [{ dir: 'packages/dashboard' }] } : {}
  if (shape === 'file') {
    writeFileSync(join(dir, 'release.config.json'), JSON.stringify({ publishers: ['npm'], ...declaration }, null, 2))
  } else {
    // A real identity, written the way a site writes one: `releaseObject` reads
    // the block out of the source text, so the key is unquoted and indented.
    const block = packages ? "{ packages: [{ dir: 'packages/dashboard' }] }" : '{}'
    writeFileSync(join(dir, 'site.config.js'), `module.exports = {\n  name: 'rootpkg',\n  release: ${block},\n}\n`)
  }
  if (packages) {
    mkdirSync(join(dir, 'packages/dashboard'), { recursive: true })
    const manifest = { name: '@acme/dashboard', version: '1.4.0' }
    if (nestedFiles) manifest.files = nestedFiles
    writeFileSync(join(dir, 'packages/dashboard/package.json'), JSON.stringify(manifest, null, 2))
    if (nestedLog) {
      writeFileSync(
        join(dir, 'packages/dashboard/CHANGELOG.md'),
        nestedBody ?? `# Changelog\n\n## [Unreleased]\n\n## [1.4.0] - 2026-02-02\n\n### Added: a panel\n`,
      )
    }
  }
  return dir
}

function run(dir) {
  const res = spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' })
  rmSync(dir, { recursive: true, force: true })
  return res
}

test('a nested package with no changelog fails by its path', () => {
  const res = run(tree({ nestedLog: false }))
  assert.equal(res.status, 1, res.stdout + res.stderr)
  assert.match(res.stdout, /packages\/dashboard\/CHANGELOG\.md: no changelog for @acme\/dashboard@1\.4\.0 - the notes job reads this file/, res.stdout)
})

test('a nested package whose changelog names its version passes', () => {
  const res = run(tree())
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /CHANGELOG: PASS/, res.stdout)
})

test('a name@version heading in the root changelog is refused by name', () => {
  const res = run(tree({ rootHeading: '## [@acme/dashboard@1.4.0] - 2026-02-02\n' }))
  assert.equal(res.status, 1, res.stdout + res.stderr)
  assert.match(res.stdout, /"@acme\/dashboard@1\.4\.0" is not a receipt - a release\.packages entry carries its notes in its own CHANGELOG\.md/, res.stdout)
})

test('a tree with no release.packages keeps today\'s verdict', () => {
  const res = run(tree({ packages: false }))
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /CHANGELOG: PASS \(\[1\.0\.0\] - 2026-01-01 is the top release\)/, res.stdout)
})

test('a nested changelog missing from that package files fails at the nested manifest', () => {
  const res = run(tree({ nestedFiles: ['dist'] }))
  assert.equal(res.status, 1, res.stdout + res.stderr)
  assert.match(
    res.stdout,
    /packages\/dashboard\/package\.json: "files" does not carry CHANGELOG\.md/,
    res.stdout,
  )
})

test('a nested package with no files field ships everything, so it is not refused', () => {
  const res = run(tree())
  assert.equal(res.status, 0, res.stdout + res.stderr)
})





test('the release.config.json shape is graded too, not only the site block', () => {
  const res = run(tree({ shape: 'file', nestedLog: false }))
  assert.equal(res.status, 1, res.stdout + res.stderr)
  assert.match(res.stdout, /packages\/dashboard\/CHANGELOG\.md: no changelog for @acme\/dashboard@1\.4\.0/, res.stdout)
})
