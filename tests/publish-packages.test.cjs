'use strict'

// tests/publish-packages.test.cjs - a tree that ships more than one package.
//
// The contract: one tag names one package. `v<version>` is the root package,
// `<name>@<version>` a nested one, and the lane resolves that at run time so no
// name or version is copied into a generated file that can drift. These tests
// run the resolve script the lane actually carries - the bash is the contract,
// so it is executed rather than read.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')
const yaml = require('js-yaml')
const { renderPublishLane } = require('../lib/publish/render.cjs')

// A tree shaped like a product repo: the server at the root, a dashboard
// nested, and an image for the server only.
function tree() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-pkgs-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vant-os', version: '0.8.6' }))
  writeFileSync(join(dir, 'Dockerfile'), 'FROM node:22-alpine\n')
  mkdirSync(join(dir, 'web', 'dashboard'), { recursive: true })
  writeFileSync(join(dir, 'web', 'dashboard', 'package.json'), JSON.stringify({ name: 'vant-dashboard', version: '0.1.0-alpha.1' }))
  return dir
}

const PACKAGES = [{ dir: '.', docker: true }, { dir: 'web/dashboard', docker: false }]

function lane(dir, extra = {}) {
  const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], packages: PACKAGES, tagTrigger: true, root: dir, ...extra })
  return { text, doc: yaml.load(text) }
}

function resolveStep(doc) {
  const step = doc.jobs.publish.steps.find((s) => s.id === 'resolve')
  assert.ok(step, 'the lane carries a resolve step')
  return step
}

// The step's own env carries the declared dirs; TAG_REF/EVENT_NAME are the
// expressions GitHub fills in, so the test supplies them.
function runResolve(step, dir, env) {
  const stepEnv = {}
  for (const [key, value] of Object.entries(step.env || {})) {
    if (!/\$\{\{/.test(String(value))) stepEnv[key] = String(value)
  }
  const out = join(dir, 'gh-output.txt')
  writeFileSync(out, '')
  try {
    const stdout = execFileSync('bash', ['-c', step.run], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...stepEnv, ...env, GITHUB_OUTPUT: out } })
    return { status: 0, stdout, outputs: parseOutputs(readFileSync(out, 'utf8')) }
  } catch (e) {
    return { status: e.status, stdout: `${e.stdout || ''}${e.stderr || ''}`, outputs: parseOutputs(readFileSync(out, 'utf8')) }
  }
}

function parseOutputs(text) {
  const out = {}
  for (const line of text.split('\n')) {
    const m = line.match(/^([A-Za-z_]+)=(.*)$/)
    if (m) out[m[1]] = m[2]
  }
  return out
}

test('the root package tag resolves to the root package', () => {
  const dir = tree()
  try {
    const r = runResolve(resolveStep(lane(dir).doc), dir, { TAG_REF: 'v0.8.6', EVENT_NAME: 'push' })
    assert.equal(r.status, 0, r.stdout)
    assert.equal(r.outputs.dir, '.')
    assert.equal(r.outputs.version, '0.8.6')
    assert.equal(r.outputs.name, 'vant-os')
    assert.equal(r.outputs.tag, 'v0.8.6')
    assert.equal(r.outputs.docker, 'true')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a nested package is tagged <name>@<version> and ships no image', () => {
  const dir = tree()
  try {
    const r = runResolve(resolveStep(lane(dir).doc), dir, { TAG_REF: 'vant-dashboard@0.1.0-alpha.1', EVENT_NAME: 'push' })
    assert.equal(r.status, 0, r.stdout)
    assert.equal(r.outputs.dir, 'web/dashboard')
    assert.equal(r.outputs.version, '0.1.0-alpha.1')
    assert.equal(r.outputs.name, 'vant-dashboard')
    assert.equal(r.outputs.tag, 'vant-dashboard@0.1.0-alpha.1')
    assert.equal(r.outputs.docker, 'false')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a tag that names no declared package is refused, and says what it checked', () => {
  const dir = tree()
  try {
    const r = runResolve(resolveStep(lane(dir).doc), dir, { TAG_REF: 'v9.9.9', EVENT_NAME: 'push' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /names no declared package \(checked: \. web\/dashboard\)/)
    assert.match(r.stdout, /vX\.Y\.Z is the root package/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a tag that names two packages is refused - one tag, one package', () => {
  const dir = tree()
  try {
    // A stale copy of the dashboard at the same version: the tag names both, and
    // publishing one of them would be a coin flip.
    mkdirSync(join(dir, 'dist', 'dashboard'), { recursive: true })
    writeFileSync(join(dir, 'dist', 'dashboard', 'package.json'), JSON.stringify({ name: 'vant-dashboard', version: '0.1.0-alpha.1' }))
    const both = [...PACKAGES, { dir: 'dist/dashboard', docker: false }]
    const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: both, root: dir }))
    const r = runResolve(resolveStep(doc), dir, { TAG_REF: 'vant-dashboard@0.1.0-alpha.1', EVENT_NAME: 'push' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /names two packages/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a manual run can only mean the root package', () => {
  const dir = tree()
  try {
    const r = runResolve(resolveStep(lane(dir).doc), dir, { TAG_REF: '', EVENT_NAME: 'workflow_dispatch' })
    assert.equal(r.status, 0, r.stdout)
    assert.equal(r.outputs.dir, '.')
    assert.equal(r.outputs.tag, 'v0.8.6')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a manual run refuses a tree whose root package is not declared', () => {
  const dir = tree()
  try {
    const only = [{ dir: 'web/dashboard', docker: false }]
    const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: only, root: dir }))
    const r = runResolve(resolveStep(doc), dir, { TAG_REF: '', EVENT_NAME: 'workflow_dispatch' })
    assert.equal(r.status, 1)
    assert.match(r.stdout, /can only publish the root package/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the lane triggers on both tag shapes, puts the package dir on every run step, and guards the image job', () => {
  const dir = tree()
  try {
    const { doc } = lane(dir)
    assert.deepEqual(doc.on.push.tags, ['v*', '**@*'])
    // A job's `defaults` may not read `steps.resolve`: GitHub refuses the whole
    // file ("Unrecognized named-value: 'steps'") and the lane never runs. The dir
    // rides each step that runs a command instead, and the step that reads every
    // package.json stays at the root.
    assert.equal(doc.jobs.publish.defaults, undefined)
    assert.equal(resolveStep(doc)['working-directory'], '.')
    const runners = doc.jobs.publish.steps.filter((s) => typeof s.run === 'string' && s.id !== 'resolve')
    assert.ok(runners.length > 0, 'the publish job runs commands')
    for (const s of runners) {
      assert.equal(s['working-directory'], '${{ steps.resolve.outputs.dir }}', `${s.name || s.uses} runs in the package`)
    }
    assert.equal(doc.jobs.publish.outputs.dir, '${{ steps.resolve.outputs.dir }}')
    assert.equal(doc.jobs.publish.outputs.docker, '${{ steps.resolve.outputs.docker }}')
    // Precedence matters: `a || b && c` binds as `a || (b && c)`, which would
    // run the image job for a package that ships no image.
    assert.equal(
      doc.jobs['publish-docker'].if,
      "(github.event_name == 'push' || inputs.mode != 'verify-only') && needs.publish.outputs.docker == 'true'",
    )
    assert.equal(doc.jobs['publish-docker'].defaults.run['working-directory'], '${{ needs.publish.outputs.dir }}')
    // A skipped image job must not skip the release: skipped is not failed.
    assert.match(doc.jobs.release.if, /!cancelled\(\) && !failure\(\)/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the verify leg judges the package the tag named, and the release notes read that package', () => {
  const dir = tree()
  try {
    const { doc } = lane(dir)
    const verify = doc.jobs.verify.steps.find((s) => s.name && /trust ladder/.test(s.name))
    assert.match(verify.run, /cd "\$\{\{ needs\.publish\.outputs\.dir \}\}"/)
    assert.match(verify.run, /--tag "\$\{\{ needs\.publish\.outputs\.tag \}\}"/)
    const notes = doc.jobs.release.steps.find((s) => s.name && /release notes/.test(s.name))
    assert.match(notes.run, /--root "\$\{\{ needs\.publish\.outputs\.dir \}\}"/)
    // Two packages mean two releases from one repo: the title has to name which.
    const cut = doc.jobs.release.steps.find((s) => s.name && /cut the GH release/.test(s.name))
    assert.match(cut.run, /--title "\$\{\{ needs\.publish\.outputs\.name \}\} \$BLOCK_VERSION"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a tree without packages renders no resolve step and no defaults - the single-package lane is untouched', () => {
  const dir = tree()
  try {
    const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], tagTrigger: true, root: dir }))
    assert.equal(doc.jobs.publish.steps.some((s) => s.id === 'resolve'), false)
    assert.equal(doc.jobs.publish.defaults, undefined)
    assert.equal(doc.jobs.publish.outputs.dir, undefined)
    assert.deepEqual(doc.on.push.tags, ['v*'])
    assert.equal(doc.jobs['publish-docker'].if, "github.event_name == 'push' || inputs.mode != 'verify-only'")
    assert.equal(doc.jobs.release.if, "inputs.mode != 'dry-run'")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('packages are refused by name where the lane cannot honour them', () => {
  const dir = tree()
  try {
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi'], packages: PACKAGES, root: dir }),
      /pypi: does not read packages yet/,
    )
    assert.throws(
      () => renderPublishLane({ flavor: 'shell', publishers: ['npm'], packages: PACKAGES, root: dir }),
      /the multi-package lane is the adopter flavor/,
    )
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: [{ dir: 'nope' }], root: dir }),
      /nope has no package\.json/,
    )
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], packages: [{ dir: 'web/dashboard' }], root: dir }),
      /web\/dashboard would build an image but ships no Dockerfile/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a package dir is declared once', () => {
  const dir = tree()
  try {
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: [{ dir: '.' }, { dir: './' }], root: dir }),
      /declared twice/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The dir becomes the job's `working-directory`, which GitHub resolves against
// the checkout. A path that escapes it either fails at the cut or publishes
// something that is not in the repo, so the config reader refuses it - and it
// used to accept `../outside` whenever a package.json happened to live there.
test('a package dir that escapes the tree is refused, not rendered', () => {
  const dir = tree()
  try {
    for (const escape of ['../outside', '../../etc', '/tmp/outside', 'web/../../outside']) {
      assert.throws(
        () => renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: [{ dir: '.' }, { dir: escape }], root: dir }),
        /escapes the tree/,
        `${escape} was accepted`,
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a dir that normalizes back inside the tree is accepted and rendered clean', () => {
  const dir = tree()
  try {
    const lane = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], packages: [{ dir: '.' }, { dir: 'web/../web/dashboard', docker: false }], root: dir }))
    const resolve = lane.jobs.publish.steps.find((s) => s.id === 'resolve')
    assert.equal(resolve.env.PACKAGES, '. web/dashboard')
    assert.doesNotMatch(resolve.run, /web\/\.\./)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// --- a la carte: the same declaration without a site ------------------------
const { laneFor } = require('../lib/publish/render.cjs')

function bare(dir, cfg) {
  writeFileSync(join(dir, 'release.config.json'), typeof cfg === 'string' ? cfg : JSON.stringify(cfg, null, 2))
}

test('release.config.json renders the same lane a site config would', () => {
  const dir = tree()
  try {
    bare(dir, { publishers: ['npm', 'docker'], packages: [{ dir: '.' }, { dir: 'web/dashboard', docker: false }] })
    const text = laneFor(dir)
    assert.ok(text, 'a tree with no site.config.js still renders')
    const doc = yaml.load(text)
    assert.equal(doc.jobs.publish.steps.some((s) => s.id === 'resolve'), true)
    assert.equal(doc.jobs.publish.steps.find((s) => s.id === 'resolve').env.PACKAGES, '. web/dashboard')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a la carte refuses a key it does not read, by name', () => {
  const dir = tree()
  try {
    bare(dir, { publishers: ['npm'], publisher: ['npm'] })
    assert.throws(() => laneFor(dir), /unknown key "publisher" \(read: publishers, refuseZero/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a la carte refuses a file that is not JSON, by name', () => {
  const dir = tree()
  try {
    bare(dir, '{ publishers: [npm] }')
    assert.throws(() => laneFor(dir), /release\.config\.json: not valid JSON/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a site config wins over release.config.json - one tree, one declaration', () => {
  const dir = tree()
  try {
    bare(dir, { publishers: ['npm'] })
    writeFileSync(
      join(dir, 'site.config.js'),
      "export default {\n  name: 'Site',\n  release: { publishers: ['npm', 'docker'], packages: [{ dir: '.' }] },\n}\n",
    )
    const doc = yaml.load(laneFor(dir))
    assert.deepEqual(Object.keys(doc.jobs), ['publish', 'publish-docker', 'release', 'verify'])
    assert.equal(doc.jobs.publish.steps.find((s) => s.id === 'resolve').env.PACKAGES, '.')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The dir travels into the lane as a space-separated word list in `PACKAGES`
// and into a `case` match. A space makes one package look like two (so the
// resolve step can never match it), a quote breaks the YAML scalar, and a `$`
// or `;` is shell text. All are typos; the config read refuses them by name
// instead of rendering a lane that cannot publish.
test('a package dir must be a plain relative path', () => {
  const dir = tree()
  try {
    for (const bad of ['a b', "it's", 'a$(id)', 'a;b', 'a`b`']) {
      bare(dir, { publishers: ['npm'], packages: [{ dir: bad }] })
      assert.throws(() => laneFor(dir), /is not a plain relative path/, `refused: ${bad}`)
    }
    bare(dir, { publishers: ['npm'], packages: [{ dir: 'packages/@scope/x' }] })
    mkdirSync(join(dir, 'packages', '@scope', 'x'), { recursive: true })
    writeFileSync(join(dir, 'packages', '@scope', 'x', 'package.json'), '{ "name": "@scope/x" }\n')
    assert.match(laneFor(dir), /PACKAGES: 'packages\/@scope\/x'/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// `npm install` inside one workspace member reifies that member alone: the
// siblings are not linked, and a build that imports one fails on a tree nobody
// touched. The Install step therefore runs at the root of a workspace tree.
test('a workspace installs at the root, because a member install links nothing else', () => {
  const dir = tree()
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vant-os', version: '0.8.6', workspaces: ['web/*'] }))
  const install = lane(dir).doc.jobs.publish.steps.find((s) => /^Install/.test(s.name || ''))
  assert.equal(install['working-directory'], '.')
  rmSync(dir, { recursive: true, force: true })
})

test('a tree that is not a workspace installs in the package the tag named', () => {
  const dir = tree()
  const install = lane(dir).doc.jobs.publish.steps.find((s) => /^Install/.test(s.name || ''))
  assert.equal(install['working-directory'], '${{ steps.resolve.outputs.dir }}')
  rmSync(dir, { recursive: true, force: true })
})

// The ladder packs the release commit and compares it to the served tarball. A
// package whose dist/ is built packs nothing without the build, so the verify
// job runs the same pre-pack hook the publish ran - in the package, after an
// install at the root.
test('the verify leg runs the pre-pack hook in the package it is verifying', () => {
  const dir = tree()
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vant-os', version: '0.8.6', workspaces: ['web/*'] }))
  const doc = lane(dir).doc
  const hook = doc.jobs.verify.steps.find((s) => /build what the pack must contain/.test(s.name || ''))
  assert.ok(hook, 'the verify job carries the pre-pack hook')
  assert.equal(hook['working-directory'], '${{ needs.publish.outputs.dir }}')
  assert.match(hook.run, /npm run prepublishOnly --if-present/)
  rmSync(dir, { recursive: true, force: true })
})

// The GH leg reads the repository's source tarball, which is rooted at the repo.
// Run from a package dir it compares two different roots and reds a good cut.
test('the release leg reads the source tarball from the repository root', () => {
  const dir = tree()
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vant-os', version: '0.8.6', workspaces: ['web/*'] }))
  const step = lane(dir).doc.jobs.verify.steps.find((s) => /post-publish trust ladder/.test(s.name || ''))
  assert.match(step.run, /cd "\$\(git rev-parse --show-toplevel\)"\n\s*npx --no-install coreforge verify-release --gh/)
  rmSync(dir, { recursive: true, force: true })
})

test('the release is titled with the package the tag named, not a blank', () => {
  const dir = tree()
  try {
    const { doc } = lane(dir)
    const outputs = doc.jobs.publish.outputs
    assert.equal(outputs.name, '${{ steps.resolve.outputs.name }}', 'the resolve step reads the name; the job has to expose it')

    // Both sides of the claim: the step writes the output the job reads, and the
    // release step spends it. A missing output ships a title of " <version>".
    const r = runResolve(resolveStep(doc), dir, { TAG_REF: 'vant-dashboard@0.1.0-alpha.1', EVENT_NAME: 'push' })
    assert.equal(r.status, 0, r.stdout)
    assert.equal(r.outputs.name, 'vant-dashboard')

    const release = doc.jobs.release.steps.find((s) => /gh release create/.test(s.run || ''))
    assert.match(release.run, /--title "\$\{\{ needs\.publish\.outputs\.name \}\} \$BLOCK_VERSION"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
