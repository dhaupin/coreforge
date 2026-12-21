'use strict'

// tests/publish-registry.test.cjs - the connector registry's own battery.
//
// The registry carries two laws that a doc cannot enforce: no publish without a
// verify leg, and OIDC only. Each way of breaking them fails by name.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const REPO_ROOT = resolve(__dirname, '..')
const registry = require(join(REPO_ROOT, 'lib', 'publish', 'index.cjs'))
const npm = registry.get('npm')

test('every built-in connector validates', () => {
  assert.deepEqual(registry.problems(), [])
  assert.deepEqual(registry.all().map((d) => d.id).sort(), ['crates', 'docker', 'npm', 'pypi'])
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

test('the one stored credential is declared, with a reason', () => {
  // Docker Hub has no OIDC trusted publishing, so it is the single registry the
  // shell lets hold a credential - and it has to say so: a stored credential
  // nobody declared is a credential nobody rotates.
  const docker = registry.get('docker')
  assert.equal(docker.credentials.kind, 'stored')
  assert.deepEqual(docker.credentials.names, ['DOCKERHUB_USERNAME', 'DOCKERHUB_TOKEN'])
  assert.match(docker.credentials.why, /no OIDC/, 'the exception has to name why it exists')
  assert.equal(registry.validate(docker).length, 0)
})

test('a stored credential with no names, or no reason, is refused by name', () => {
  const docker = registry.get('docker')
  const unnamed = registry.validate({ ...docker, credentials: { kind: 'stored', why: 'because' } })
  assert.ok(unnamed.some((p) => /credentials\.names is empty/.test(p)), unnamed.join('\n'))
  const unexplained = registry.validate({ ...docker, credentials: { kind: 'stored', names: ['X_TOKEN'] } })
  assert.ok(unexplained.some((p) => /credentials\.why is missing/.test(p)), unexplained.join('\n'))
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

test('a tree-local connector is not a seam, and the refusal names the file (#405)', () => {
  // The PRD promised `publish/<id>.cjs` in the tree and nothing loaded it. The
  // lane gate runs in every adopter's checkout and does not require adopter
  // code, so the file cannot be a connector - but a tree that ships one is told
  // which file is dead, not just which registry is unknown.
  const root = mkdtempSync(join(tmpdir(), 'coreforge-local-connector-'))
  try {
    mkdirSync(join(root, 'publish'), { recursive: true });
    writeFileSync(join(root, 'publish', 'maven.cjs'), 'module.exports = { id: "maven" }\n');
    const named = registry.coverage(['npm', 'maven'], root);
    assert.equal(named.length, 1);
    assert.match(named[0], /^maven: publish\/maven\.cjs is not loaded/);
    assert.match(named[0], /add one to the shell \(lib\/publish\/maven\.cjs\)/);
    const bare = registry.coverage(['npm', 'maven'], root + '-no-such-tree');
    assert.match(bare[0], /^maven: no connector in lib\/publish/);
    assert.doesNotMatch(bare[0], /is not loaded/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a connector whose workflow file is missing is refused', () => {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-connector-'))
  try {
    const problems = registry.problems(root)
    assert.equal(problems.length, registry.all().length, 'one refusal per connector whose workflow file is missing')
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
