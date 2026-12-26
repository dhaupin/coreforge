'use strict'

// A malformed package.json used to end a gate run with
//   SyntaxError: Expected double-quoted property name in JSON at position 37
//   at Module._compile (node:internal/modules/cjs/loader:1929:14)
// which reads as "the tool broke". It is not hypothetical: it is what a
// conflicted rebase looks like when the markers get committed. These legs hold
// the reader to naming the file and the line, and hold the gates that read a
// tree's JSON to refusing in their own voice.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdirSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')

const { parseJson, readJson } = require('../lib/read-json.cjs')

const ROOT = path.join(__dirname, '..')
const GATES = path.join(ROOT, 'lib', 'gates')
const CLI = path.join(ROOT, 'bin', 'coreforge.mjs')

const CONFLICT = '{\n  "name": "fixture",\n<<<<<<< HEAD\n  "version": "1.0.0"\n=======\n  "version": "1.1.0"\n>>>>>>> other\n}\n'

const tree = (files) => {
  const root = mkdtempSync(path.join(tmpdir(), 'read-json-'))
  for (const [rel, body] of Object.entries(files)) {
    const file = path.join(root, rel)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, body)
  }
  return root
}

test('a parse refusal names the line a reader has to open, not the byte offset', () => {
  assert.throws(
    () => parseJson(CONFLICT, 'package.json'),
    (e) => e.code === 'coreforge_json' && e.message === 'package.json:3: not valid JSON - Expected double-quoted property name',
  )
})

test('a refusal with no position still names the file, and a missing file says so', () => {
  assert.throws(() => parseJson('', 'package.json'), (e) => /^package\.json: not valid JSON - /.test(e.message))
  assert.throws(() => readJson(path.join(tmpdir(), 'coreforge-nope.json'), 'stamp.json'), (e) => e.message === 'stamp.json: does not exist')
})

test('a good file is returned as parsed JSON, unchanged', () => {
  assert.deepEqual(parseJson('{"a":[1,2]}', 'x.json'), { a: [1, 2] })
})

test('the gates that read a tree\'s JSON refuse by name and never print a stack', () => {
  const cases = [
    ['check-changelog.cjs', 'CHANGELOG', { 'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-01\n\n### Fixed\n- x\n' }],
    ['check-discussion.cjs', 'DISCUSSION', {}],
    ['check-stamp-receipt.cjs', 'STAMP RECEIPT', { 'MANIFEST.md': '# Manifest\n\n| file | sha |\n|---|---|\n' }],
  ]
  for (const [gate, label, extra] of cases) {
    const root = tree({ ...extra, 'package.json': CONFLICT })
    try {
      const result = spawnSync(process.execPath, [path.join(GATES, gate), '--root', root], { encoding: 'utf8' })
      assert.equal(result.status, 1, `${gate} should exit 1`)
      const out = result.stdout + result.stderr
      assert.match(out, new RegExp(`^${label}: FAIL \\(package\\.json:3: not valid JSON - `, 'm'), gate)
      assert.doesNotMatch(out, /node:internal|at JSON\.parse/, `${gate} printed a stack`)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
})

test('the stamp receipt refuses a malformed .coreforge/stamp.json by name too', () => {
  const root = tree({
    'MANIFEST.md': '# Manifest\n\n| file | sha |\n|---|---|\n',
    'package.json': JSON.stringify({ name: 'coreforge', version: '1.0.0' }),
    '.coreforge/stamp.json': '{ "coreforge": "1.0.0", \n',
  })
  try {
    const result = spawnSync(process.execPath, [path.join(GATES, 'check-stamp-receipt.cjs'), '--root', root], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /STAMP RECEIPT: FAIL \(\.coreforge\/stamp\.json:\d+: not valid JSON - /)
    assert.doesNotMatch(result.stderr, /node:internal/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('release-notes and release cut name the file instead of throwing a SyntaxError', () => {
  const root = tree({
    'CHANGELOG.md': '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-01\n\n### Fixed\n- x\n',
    'package.json': CONFLICT,
    'changelog.d/a.md': '### Added\n- a\n',
  })
  try {
    const notes = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'release-notes.cjs'), '--root', root], { encoding: 'utf8' })
    assert.equal(notes.status, 2)
    assert.match(notes.stderr, /release-notes: FAIL \(package\.json:3: not valid JSON - /)
    assert.doesNotMatch(notes.stderr, /node:internal/)

    const cut = spawnSync(process.execPath, [CLI, 'release', 'cut', '1.1.0', root, '--date', '2026-12-22'], { encoding: 'utf8' })
    assert.equal(cut.status, 1)
    assert.match(cut.stderr, /release cut: FAIL \(package\.json:3: not valid JSON - /)
    assert.doesNotMatch(cut.stderr, /node:internal/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
