'use strict'

// tests/publish-registry.test.cjs - the connector registry's own battery.
//
// The registry carries two laws that a doc cannot enforce: no publish without a
// verify leg, and OIDC only. Each way of breaking them fails by name.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const REPO_ROOT = resolve(__dirname, '..')
const registry = require(join(REPO_ROOT, 'lib', 'publish', 'index.cjs'))
const npm = registry.get('npm')

test('every built-in connector validates', () => {
  assert.deepEqual(registry.problems(), [])
  assert.deepEqual(registry.all().map((d) => d.id).sort(), ['crates', 'npm', 'pypi'])
})

test('a connector with no verify leg is refused by name', () => {
  const problems = registry.validate({ ...npm, verify: undefined })
  assert.ok(problems.some((p) => /verify leg is missing/.test(p)), problems.join('\n'))
})

test('a publish that names a token is refused by name', () => {
  const problems = registry.validate({
    ...npm,
    publish: { command: 'npm publish --//registry.npmjs.org/:_authToken=${{ secrets.NPM_TOKEN }}' },
  })
  assert.ok(problems.some((p) => /trusted publishing \(OIDC\) only/.test(p)), problems.join('\n'))
})

test('a trusted publisher bound to another filename is refused', () => {
  const problems = registry.validate({
    ...npm,
    trustedPublisher: { ...npm.trustedPublisher, workflow: 'release.yml' },
  })
  assert.ok(problems.some((p) => /must be publish\.yml/.test(p)), problems.join('\n'))
})

test('the shell publishes npm, and npm has a connector', () => {
  assert.deepEqual(registry.coverage(['npm']), [])
})

test('an uncurated registry is refused by name', () => {
  const problems = registry.coverage(['npm', 'maven'])
  assert.equal(problems.length, 1)
  assert.match(problems[0], /^maven: no connector in lib\/publish/)
})

test('a connector whose workflow file is missing is refused', () => {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-connector-'))
  try {
    const problems = registry.problems(root)
    assert.equal(problems.length, 3)
    assert.match(problems[0], /publish\.yml is missing/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the lane gate passes on the live tree', () => {
  const res = spawnSync(process.execPath, [join(REPO_ROOT, 'lib', 'gates', 'check-release-lane.cjs')], {
    encoding: 'utf8',
  })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /PASS/)
})
