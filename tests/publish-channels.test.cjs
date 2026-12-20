'use strict'

// tests/publish-channels.test.cjs - what a version means to a registry.
//
// A prerelease is not a release: `npm i` and `docker pull` both resolve
// `latest`, and GitHub serves the newest non-prerelease as the repository's
// "Latest release". So the same version string has to steer three places, and
// all three derive it the same way - from the version, never from a knob. The
// derivations are shell, so they are executed here, not read.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')
const { distTagFor } = require('../lib/verify-release.cjs')
const { renderPublishLane } = require('../lib/publish/render.cjs')

function tree(version) {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-channel-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vant-os', version }))
  writeFileSync(join(dir, 'Dockerfile'), 'FROM node:22-alpine\n')
  return dir
}

// Run one of the lane's run: blocks with GITHUB_OUTPUT captured.
function runScript(script, dir, extra = {}) {
  const out = join(dir, 'gh-output.txt')
  writeFileSync(out, '')
  const env = { ...process.env, GITHUB_OUTPUT: out, RUNNER_TEMP: dir, DOCKERHUB_USERNAME: 'vant', ...extra }
  try {
    const stdout = execFileSync('bash', ['-c', script], { cwd: dir, encoding: 'utf8', env })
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

// The docker fragment's own probe, with the image name handed in as the step
// output it reads. The `latest` decision is what this test is about.
function dockerProbe(lane, dir) {
  const script = lane.jobs['publish-docker'].steps.find((s) => s.id === 'probe').run
  return runScript(script.replace(/\$\{\{ needs\.publish\.outputs\.dir \}\}/g, dir), dir)
}

test('the docker probe keeps latest for a release and drops it for a prerelease', () => {
  for (const [version, want] of [
    ['0.8.6', 'true'],
    ['1.0.0', 'true'],
    ['1.2.0-alpha.1', 'false'],
    ['1.2.0-rc.1', 'false'],
  ]) {
    const dir = tree(version)
    try {
      const lane = require('js-yaml').load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], root: dir }))
      const r = dockerProbe(lane, dir)
      assert.equal(r.status, 0, r.stdout)
      assert.equal(r.outputs.version, version)
      assert.equal(r.outputs.latest, want, `${version} -> latest=${want}`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test('the image push skips latest for a prerelease and pushes it for a release', () => {
  const dir = tree('1.2.0')
  try {
    const lane = require('js-yaml').load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], root: dir }))
    const push = lane.jobs['publish-docker'].steps.find((s) => s.id === 'push').run
    // `docker` is not on this box; a stub that records its argv is enough to
    // prove which tags the step asks for.
    const stub = join(dir, 'docker')
    writeFileSync(stub, `#!/bin/sh\necho "$@" >> "${join(dir, 'calls.txt')}"\nif [ "$1" = inspect ]; then echo "vant/vant-os@sha256:${'a'.repeat(64)}"; fi\n`)
    execFileSync('chmod', ['+x', stub])
    writeFileSync(join(dir, 'calls.txt'), '')

    const path = { PATH: `${dir}:${process.env.PATH}` }
    const release = runScript(push.replace(/\$\{\{ steps\.probe\.outputs\.image \}\}/g, 'vant/vant-os').replace(/\$\{\{ steps\.probe\.outputs\.version \}\}/g, '1.2.0').replace(/\$\{\{ steps\.probe\.outputs\.latest \}\}/g, 'true'), dir, path)
    assert.equal(release.status, 0, release.stdout)
    const releaseCalls = readFileSync(join(dir, 'calls.txt'), 'utf8')
    assert.match(releaseCalls, /push vant\/vant-os:1\.2\.0\n/)
    assert.match(releaseCalls, /push vant\/vant-os:latest/)

    writeFileSync(join(dir, 'calls.txt'), '')
    const pre = runScript(push.replace(/\$\{\{ steps\.probe\.outputs\.image \}\}/g, 'vant/vant-os').replace(/\$\{\{ steps\.probe\.outputs\.version \}\}/g, '1.2.0-alpha.1').replace(/\$\{\{ steps\.probe\.outputs\.latest \}\}/g, 'false'), dir, path)
    assert.equal(pre.status, 0, pre.stdout)
    const preCalls = readFileSync(join(dir, 'calls.txt'), 'utf8')
    assert.match(preCalls, /push vant\/vant-os:1\.2\.0-alpha\.1\n/)
    assert.doesNotMatch(preCalls, /:latest/)
    assert.match(pre.stdout, /prerelease - not moving/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the release step marks a prerelease as one, so GitHub does not call it Latest', () => {
  const dir = tree('1.2.0')
  try {
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm'], root: dir })
    assert.match(text, /case "\$BLOCK_VERSION" in \*-\*\) PRE=--prerelease ;;/)
    assert.match(text, /--notes-file "\$RUNNER_TEMP\/notes\.md" \$\{PRE:\+\$PRE\}/)
    // The rule is executed: a hyphenated version yields the flag, a release none.
    for (const [version, want] of [['1.2.0-alpha.1', '--prerelease'], ['1.2.0', '']]) {
      const r = runScript(`case "${version}" in *-*) PRE=--prerelease ;; *) PRE= ;; esac\nprintf '%s' "\${PRE:+\$PRE}"`, dir)
      assert.equal(r.stdout, want)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the npm publish step derives the dist-tag it publishes under', () => {
  const dir = tree('1.2.0')
  try {
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm'], root: dir })
    assert.match(text, /DIST_TAG=latest\n\s*case "\$LOCAL" in \*-\*\) DIST_TAG=next ;;/)
    assert.match(text, /npm publish --provenance \$ACCESS --tag "\$DIST_TAG"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the ladder reads the dist-tag the publish step wrote', () => {
  assert.equal(distTagFor('1.2.0'), 'latest')
  assert.equal(distTagFor('0.0.1'), 'latest')
  assert.equal(distTagFor('1.2.0-alpha.1'), 'next')
  assert.equal(distTagFor('1.2.0-rc.1'), 'next')
  assert.equal(distTagFor('2.0.0-beta'), 'next')
})

// npm publishes a scoped name RESTRICTED unless it is told otherwise: a free
// plan refuses outright, and a paid one ships a package `npm install @scope/x`
// cannot fetch. The flag rides the name the lane already resolved, so no
// package has to remember `publishConfig.access`.
test('a scoped name publishes public, and an unscoped name does not ask', () => {
  const dir = tree('1.2.0')
  try {
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm'], root: dir })
    assert.match(text, /ACCESS=''\n\s*case "\$NAME" in @\*\) ACCESS='--access public' ;; esac/)
    const derive = (name) =>
      runScript(`NAME='${name}'\nACCESS=''\ncase "$NAME" in @*) ACCESS='--access public' ;; esac\nprintf '%s' "$ACCESS"`, dir).stdout
    assert.equal(derive('@acme/widget'), '--access public')
    assert.equal(derive('acme-widget'), '')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// An organization owns a Docker Hub repository while a USER authenticates to
// it (`docker login -u dhaupin` then `docker push creadev/<repo>`), so the
// namespace is a repository variable, not the account secret. Unset, the
// namespace is the account - a user-owned repository renders exactly as before.
test('the docker namespace is DOCKERHUB_ORG when set, the account otherwise', () => {
  const dir = tree('1.2.0')
  try {
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'docker'], root: dir })
    assert.match(text, /DOCKERHUB_ORG: \$\{\{ vars\.DOCKERHUB_ORG \}\}/)
    const image = (env) =>
      runScript(
        'NAMESPACE="${DOCKERHUB_ORG:-$DOCKERHUB_USERNAME}"\necho "image=${NAMESPACE:-dry-run}/vant-os" >> "$GITHUB_OUTPUT"',
        dir,
        env,
      ).outputs.image
    assert.equal(image({ DOCKERHUB_ORG: 'creadev' }), 'creadev/vant-os')
    assert.equal(image({ DOCKERHUB_ORG: '' }), 'vant/vant-os')
    assert.equal(image({ DOCKERHUB_ORG: '', DOCKERHUB_USERNAME: '' }), 'dry-run/vant-os')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
