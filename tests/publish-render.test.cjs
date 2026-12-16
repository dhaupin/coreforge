'use strict'

// tests/publish-render.test.cjs - the renderer's acceptance test is the
// shell's own lane: an npm-only render must reproduce the file byte for byte,
// so any drift after this point is a bug in the render, not in the change.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { renderPublishLane } = require('../lib/publish/render.cjs')

const ROOT = resolve(__dirname, '..')

test('an npm-only shell render is the shipped lane, byte for byte', () => {
  const rendered = renderPublishLane({ flavor: 'shell', publishers: ['npm'] })
  assert.equal(rendered, readFileSync(join(ROOT, '.github/workflows/publish.yml'), 'utf8'))
})

test('an npm-only adopter render is the stamped template, byte for byte', () => {
  const rendered = renderPublishLane({ flavor: 'adopter', publishers: ['npm'] })
  assert.equal(rendered, readFileSync(join(ROOT, 'templates/adopter/.github/workflows/publish.yml'), 'utf8'))
})

test('no declaration still means npm', () => {
  assert.equal(
    renderPublishLane({ flavor: 'shell' }),
    renderPublishLane({ flavor: 'shell', publishers: ['npm'] }),
  )
})

test('a declared publisher with no job fragment is refused by name', () => {
  assert.throws(
    () => renderPublishLane({ flavor: 'shell', publishers: ['npm', 'maven'] }),
    /maven: no shell job fragment in lib\/publish\/lane\/jobs/,
  )
})

test('the rendered lane parses as YAML', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'shell', publishers: ['npm'] }))
  assert.deepEqual(Object.keys(doc.jobs), ['publish', 'release', 'verify'])
})

test('a three-registry render carries one job per publisher', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'shell', publishers: ['npm', 'pypi', 'crates'] }))
  assert.deepEqual(Object.keys(doc.jobs), ['publish', 'publish-pypi', 'publish-crates', 'release', 'verify'])
  assert.equal(doc.jobs['publish-pypi'].needs, 'publish')
  assert.equal(doc.jobs['publish-crates'].needs, 'publish')
})

test('every publisher job proves its own bytes in its own job', () => {
  const text = renderPublishLane({ flavor: 'shell', publishers: ['npm', 'pypi', 'crates'] })
  assert.match(text, /--pypi dist --name/)
  assert.match(text, /--crates "target\/package\//)
})

test('npm must be declared first - the gate lives in its job', () => {
  assert.throws(
    () => renderPublishLane({ flavor: 'shell', publishers: ['pypi', 'npm'] }),
    /npm must be declared first/,
  )
})

test('the release job attaches every artifact, not one hard-coded tarball', () => {
  const text = renderPublishLane({ flavor: 'shell', publishers: ['npm', 'pypi'] })
  assert.match(text, /ship\/\*\/\*/)
  assert.doesNotMatch(text, /TARBALL="\$\(ls/)
})

test('0.x is allowed unless the tree declares the refusal', () => {
  const allowed = renderPublishLane({ flavor: 'shell', publishers: ['npm'] })
  assert.doesNotMatch(allowed, /refusing \$V/)
  assert.match(allowed, /0\.x is allowed: release\.refuseZero is false/)
  const refused = renderPublishLane({ flavor: 'shell', publishers: ['npm'], refuseZero: true })
  assert.match(refused, /this tree declares release\.refuseZero/)
  assert.match(refused, /0\.\*\) echo "publish gate: refusing/)
})

test('the adopter flavor renders all three publishers with the installed tool', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'crates'] }))
  assert.deepEqual(Object.keys(doc.jobs), ['publish', 'publish-pypi', 'publish-crates', 'release', 'verify'])
  const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'crates'] })
  assert.match(text, /npx --no-install coreforge verify-release --pypi/)
  assert.match(text, /npx --no-install coreforge verify-release --crates/)
})

test('the adopter fragments are the shell fragments plus the installed tool', () => {
  const { readFileSync } = require('node:fs')
  for (const id of ['pypi', 'crates']) {
    const shell = readFileSync(join(ROOT, `lib/publish/lane/jobs/${id}.shell.yml`), 'utf8')
    const adopter = readFileSync(join(ROOT, `lib/publish/lane/jobs/${id}.adopter.yml`), 'utf8')
    assert.equal(adopter, shell.replaceAll('node lib/verify-release.cjs', 'npx --no-install coreforge verify-release'))
  }
})

test('an unfilled lane is refused rather than stamped with a token', () => {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-apply-'))
  try {
    writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], refuseZero: false },\n}\n")
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    assert.throws(() => applyPublishers(dir, ['npm']), /__NAME__: the rendered lane still carries a template token/)
    assert.equal(applyPublishers(dir, ['npm'], false, (t) => t.split('__NAME__').join('demo')), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
