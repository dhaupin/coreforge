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
  assert.match(text, /find "\$RUNNER_TEMP\/ship" -type f/)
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

test('a lane written without a fill carries no template token', () => {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-apply-'))
  try {
    writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], refuseZero: false },\n}\n")
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    // the adopter lane carries no identity token: the release title is the repo
    // name, so any tree can render it without a fill
    assert.equal(applyPublishers(dir, ['npm']), true)
    const lane = readFileSync(join(dir, '.github', 'workflows', 'publish.yml'), 'utf8')
    assert.doesNotMatch(lane, /__[A-Z_]{3,}__/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a qualified entry names its own job and fills its distribution', () => {
  const yaml = require('js-yaml')
  const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native'] })
  const doc = yaml.load(text)
  assert.deepEqual(Object.keys(doc.jobs), ['publish', 'publish-pypi', 'publish-pypi-native', 'release', 'verify'])
  assert.match(text, /DIST='native'/)
})

test('a tree owns the fragment for its own distribution', () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const root = mkdtempSync(join(tmpdir(), 'coreforge-owned-'))
  try {
    const dir = join(root, 'lib', 'publish', 'lane', 'jobs')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'pypi.native.adopter.yml'), '  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo OWNED-BY-THE-TREE\n')
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi:native'], root })
    assert.match(text, /OWNED-BY-THE-TREE/)
    assert.match(text, /^ {2}publish-pypi-native:$/m)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('a workspace crate is selected by package, not guessed from the root', () => {
  const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'crates'], cratesPackage: 'mycelium-db' })
  assert.match(text, /SEL='mycelium-db'/)
  assert.match(text, /run: cargo package -p mycelium-db/)
  assert.match(text, /run: cargo publish -p mycelium-db/)
  assert.doesNotMatch(text, /run: cargo publish\n/)
})

test('an empty qualifier is the plain connector, not a second distribution', () => {
  const { normalizePublishers } = require('../lib/publish/render.cjs')
  assert.deepEqual(normalizePublishers('pypi:,crates'), ['npm', 'pypi', 'crates'])
  assert.deepEqual(normalizePublishers('pypi:native,pypi'), ['npm', 'pypi:native', 'pypi'])
})

test('a dry-run dispatch cannot reach a publish command - in both flavors', () => {
  const yaml = require('js-yaml')
  const { renderPublishLane } = require('../lib/publish/render.cjs')
  // Both flavors, always: a lane change that only reaches the shell is the
  // mistake this test exists to catch, and it caught itself once already.
  const runs = (cond) => {
    if (!cond) return true
    const js = String(cond)
      .replace(/\$\{\{|\}\}/g, '')
      .replace(/github\.event_name/g, 'event')
      .replace(/inputs\.mode/g, 'mode')
      .replace(/always\(\)/g, 'true')
    return new Function('event', 'mode', `return (${js})`)('workflow_dispatch', 'dry-run')
  }
  const verbs = /npm publish|gh-action-pypi-publish|cargo publish/
  for (const flavor of ['shell', 'adopter']) {
    const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm', 'pypi', 'crates'] }))
    const offenders = []
    for (const [job, def] of Object.entries(lane.jobs || {})) {
      for (const step of def.steps || []) {
        const text = `${step.uses || ''}\n${step.run || ''}`
        if (verbs.test(text) && runs(step.if)) offenders.push(`${job}: ${step.name || step.uses}`)
      }
    }
    assert.deepEqual(offenders, [], `${flavor}: these steps would publish during a dry-run dispatch`)
    assert.ok(lane.on.workflow_dispatch.inputs.mode.options.includes('dry-run'), `${flavor}: the dispatch must offer dry-run`)
    assert.equal(runs(lane.jobs.release.if), false, `${flavor}: release must skip in a dry-run`)
  }
})

test('a tree-owned fragment cannot reach a publish command in a dry-run', () => {
  const fs = require('fs')
  const os = require('os')
  const path = require('path')
  const yaml = require('js-yaml')
  const { renderPublishLane } = require('../lib/publish/render.cjs')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lane-tree-'))
  fs.mkdirSync(path.join(root, 'lib/publish/lane/jobs'), { recursive: true })
  // A tree writes its own fragment and forgets the mode guard - the exact shape
  // that reached pypa/gh-action-pypi-publish on four OSes of a dry-run matrix.
  fs.writeFileSync(
    path.join(root, 'lib/publish/lane/jobs/pypi.native.adopter.yml'),
    ['  publish:',
     '    runs-on: ubuntu-latest',
     '    steps:',
     '      - name: publish the wheels',
     '        uses: pypa/gh-action-pypi-publish@7245906fb61fa33a13554f9d5fb856fe61758086',
     ''].join('\n')
  )
  const lane = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native'], root }))
  const step = Object.values(lane.jobs).flatMap((j) => j.steps || [])
    .find((s) => /gh-action-pypi-publish/.test(s.uses || ''))
  assert.ok(step, 'the tree fragment must render')
  assert.match(String(step.if), /inputs\.mode != 'dry-run'/, 'the renderer must guard a step the tree forgot')
  fs.rmSync(root, { recursive: true, force: true })
})
