'use strict'

// tests/publish-pack-gate.test.cjs - the pack gate runs BEFORE the upload, and
// this is the proof that it can refuse one.
//
// A published version is immutable. bridgestruct 1.0.0 shipped 38 source maps
// and a root export with no `require` condition, and nothing noticed until the
// verify leg read the served tarball - after the mint, where the only fix is a
// new version. The ladder was right and in the wrong place, so the lane now
// packs the tarball in the publish job and judges it with the same ladder
// (`verify-release --pack`) before `npm publish` runs.
//
// The test runs the RENDERED steps, not a copy of them: the gate step and the
// publish step come out of the lane this repo ships, and they are concatenated
// into one shell so a refused gate is a publish that never runs - which is what
// a failed step means to the job. `npm` is a scripted stand-in that delegates
// `pack`/`install` to the real one and answers `publish`/`view` itself, so the
// registry half is the only thing faked and it is faked because the alternative
// is writing to the real one.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const yaml = require('js-yaml')
const { renderPublishLane } = require('../lib/publish/render.cjs')
const { npmChildEnv } = require('./npm-env.cjs')

const ROOT = join(__dirname, '..')
const REAL_NPM = execFileSync('bash', ['-c', 'command -v npm'], { encoding: 'utf8' }).trim()

// The registry half, and only that half: `pack` and `install` are what the
// ladder genuinely needs, so they reach the real npm. `publish` records the
// call instead of minting a version, and `view` answers the empty registry.
const FAKE_NPM = `#!/usr/bin/env node
const { spawnSync } = require('node:child_process')
const { appendFileSync } = require('node:fs')
const args = process.argv.slice(2)
if (args[0] === 'publish') {
  appendFileSync(process.env.FAKE_CALLS, 'publish ' + args.join(' ') + '\\n')
  process.exit(0)
}
if (args[0] === 'view') {
  appendFileSync(process.env.FAKE_CALLS, 'view ' + args.join(' ') + '\\n')
  process.stdout.write('[]')
  process.exit(0)
}
const run = spawnSync(process.env.REAL_NPM, args, { stdio: 'inherit' })
process.exit(run.status ?? 1)
`

/** The rendered gate step and the publish step, in the order the lane runs them. */
function steps(flavor) {
  const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm'], root: null }))
  const list = lane.jobs.publish.steps
  const gate = list.findIndex((step) => /the pack gate/.test(step.name ?? ''))
  const publish = list.findIndex((step) => /npm publish \(OIDC/.test(step.name ?? ''))
  assert.ok(gate >= 0, `${flavor}: the npm job carries no pack gate`)
  assert.ok(publish > gate, `${flavor}: the pack gate must run before the publish step`)
  return { gate: list[gate].run, publish: list[publish].run }
}

/**
 * Run the rendered gate and publish steps against a fixture package. The two
 * scripts share one shell, so a gate that exits non-zero stops the run before
 * the publish - the same thing a failed step does to a job.
 */
function runGate(flavor, { pkg, files, hook = null }) {
  const dir = mkdtempSync(join(tmpdir(), `cf-pack-gate-${flavor}-`))
  // The stand-in lives OUTSIDE the fixture: a fixture that declares
  // `"type": "module"` would otherwise make this CommonJS script an ES module.
  const tools = mkdtempSync(join(tmpdir(), `cf-pack-gate-bin-${flavor}-`))
  const bin = join(tools, 'bin')
  mkdirSync(bin)
  writeFileSync(join(bin, 'npm'), FAKE_NPM)
  chmodSync(join(bin, 'npm'), 0o755)
  writeFileSync(join(tools, 'calls.log'), '')

  const manifest = { name: `fx-${flavor}-${Math.random().toString(36).slice(2, 8)}`, version: '1.0.0', ...pkg }
  if (hook) manifest.scripts = { prepublishOnly: hook }
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
  for (const [name, body] of Object.entries(files)) {
    const abs = join(dir, name)
    mkdirSync(join(abs, '..'), { recursive: true })
    writeFileSync(abs, body)
  }
  // The shell flavor calls its own copy of the ladder; the adopter flavor calls
  // the installed tool, so it gets the bin a `npm ci` would have placed there.
  cpSync(join(ROOT, 'lib', 'verify-release.cjs'), join(dir, 'lib', 'verify-release.cjs'), { recursive: true })
  const binDir = join(dir, 'node_modules', '.bin')
  mkdirSync(binDir, { recursive: true })
  writeFileSync(join(binDir, 'coreforge'), `#!/bin/sh\nexec node ${JSON.stringify(join(ROOT, 'bin', 'coreforge.mjs'))} "$@"\n`)
  chmodSync(join(binDir, 'coreforge'), 0o755)

  const { gate, publish } = steps(flavor)
  const env = {
    ...npmChildEnv(),
    PATH: `${bin}:${process.env.PATH}`,
    RUNNER_TEMP: join(dir, 'runner'),
    REAL_NPM,
    FAKE_CALLS: join(tools, 'calls.log'),
  }
  let status = 0
  let out = ''
  try {
    out = execFileSync('bash', ['-c', `${gate}\n${publish}`], { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' })
  } catch (error) {
    status = error.status ?? 1
    out = `${error.stdout ?? ''}${error.stderr ?? ''}`
  }
  return { status, out, calls: readFileSync(join(tools, 'calls.log'), 'utf8') }
}

for (const flavor of ['shell', 'adopter']) {
  test(`${flavor}: a source map in the files set is refused before the upload`, () => {
    const { status, out, calls } = runGate(flavor, {
      pkg: { main: 'index.js', files: ['index.js', 'index.js.map'] },
      files: { 'index.js': 'module.exports = 1\n', 'index.js.map': '{}\n' },
    })
    assert.notEqual(status, 0, `the pack gate passed a tarball carrying a source map:\n${out}`)
    assert.match(out, /FORBIDDEN contents in the tarball: index\.js\.map \(forbidden suffix \.map\)/, `the refusal must name the map:\n${out}`)
    assert.doesNotMatch(out, /pack gate: .* is the tarball/, 'the gate reported a pass it did not reach')
    // The point of the gate: the registry was never asked, and nothing was minted.
    assert.equal(calls.includes('publish'), false, `npm publish ran after a refused gate: ${calls}`)
    assert.equal(calls.includes('view'), false, `the gate read the registry: ${calls}`)
  })

  test(`${flavor}: a clean tarball passes the pack gate and reaches the publish`, () => {
    const { status, out, calls } = runGate(flavor, {
      pkg: { main: 'index.js', files: ['index.js'] },
      files: { 'index.js': 'module.exports = 1\n' },
    })
    assert.equal(status, 0, `the pack gate refused a clean tarball (${status}):\n${out}`)
    assert.match(out, /PASS forbidden scan/, 'the forbidden scan never ran')
    assert.match(out, /PASS consumer probes/, 'the consumer probe never ran on a package that declares a main')
    assert.match(out, /pack gate: .*\.tgz is the tarball the registry will receive/, `the gate never reached its own pass line:\n${out}`)
    assert.match(calls, /^publish /m, `the publish step never ran after a clean gate: ${calls}`)
  })

  test(`${flavor}: an import-only root export is refused before the upload`, () => {
    // bridgestruct 1.0.0's second defect: `exports: { ".": { import } }` with no
    // `require` leg. A consumer on CommonJS cannot load the package at all, and
    // the only reader that notices is an install of the packed tarball.
    const { status, out, calls } = runGate(flavor, {
      pkg: { type: 'module', exports: { '.': { import: './index.js' } }, files: ['index.js'] },
      files: { 'index.js': 'export const x = 1\n' },
    })
    assert.notEqual(status, 0, `the pack gate passed an import-only root export:\n${out}`)
    assert.match(out, /consumer probe .* failed on the installed tarball/, `the refusal must name the consumer probe:\n${out}`)
    assert.equal(calls.includes('publish'), false, `npm publish ran after a refused gate: ${calls}`)
  })
}

test('adopter: the gate runs the build hook before it packs', () => {
  // A package whose artifacts are built in `prepublishOnly` packs an empty
  // dist/ unless the gate runs the hook the publish runs - and would then
  // refuse a tree that publishes fine. The hook writes the only file `files`
  // names, so a gate that packed first finds nothing to pack and says so.
  const { status, out } = runGate('adopter', {
    pkg: { main: 'dist/index.js', files: ['dist'] },
    files: { 'src/index.js': 'module.exports = 1\n' },
    hook: 'node -e "require(\'node:fs\').mkdirSync(\'dist\',{recursive:true});require(\'node:fs\').writeFileSync(\'dist/index.js\',\'module.exports = 1\\n\')"',
  })
  assert.equal(status, 0, `the gate did not build what it packs (${status}):\n${out}`)
  assert.match(out, /PASS consumer probes/, `the built entry point never reached the consumer probe:\n${out}`)
})

test('the gate takes its rules from the same place the verify leg does', () => {
  // One token, rendered twice: a cut cannot be judged by one set of tarball
  // rules and reported by another.
  for (const flavor of ['shell', 'adopter']) {
    const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm'], root: null }))
    const gate = lane.jobs.publish.steps.find((step) => /the pack gate/.test(step.name ?? ''))
    const verify = lane.jobs.verify.steps.map((step) => step.run ?? '').join('\n')
    const flags = gate.run.match(/verify-release(?:\.cjs)? --pack "\$TGZ" --version "\$V"([^\n]*)/)
    assert.ok(flags, `${flavor}: the gate does not call the pack ladder`)
    assert.equal(flags[1].trim(), '--allow auto', `${flavor}: the gate's flags are ${JSON.stringify(flags[1])}`)
    assert.ok(verify.includes(`verify-release.cjs --npm --version "$V"${flags[1]}`) || verify.includes(`verify-release --npm --version "$V"${flags[1]}`), `${flavor}: the verify leg renders different flags than the gate`)
  }
  // and the opt-out reaches both legs, because it is the same token.
  const quiet = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], binProbe: false }))
  const gate = quiet.jobs.publish.steps.find((step) => /the pack gate/.test(step.name ?? ''))
  assert.match(gate.run, /--pack "\$TGZ" --version "\$V" --allow auto --no-bin-probe/, 'binProbe: false never reached the gate')
  const verify = quiet.jobs.verify.steps.map((step) => step.run ?? '').join('\n')
  assert.match(verify, /--npm --version "\$V" --allow auto --no-bin-probe/, 'binProbe: false never reached the verify leg')
})

test('the gate needs no tag and no registry: it reads the packed bytes', () => {
  for (const flavor of ['shell', 'adopter']) {
    const { gate } = steps(flavor)
    assert.doesNotMatch(gate, /--npm|--gh|--pypi|--crates|--docker/, `${flavor}: the gate carries a registry leg`)
    assert.doesNotMatch(gate, /\$\{\{ github\.ref_name \}\}|\$TAG_REF/, `${flavor}: the gate reads the pushed tag`)
    assert.match(gate, /npm pack --pack-destination/, `${flavor}: the gate never packs the tree`)
  }
})

test('every rendered lane carries the gate, and it sits before the upload', () => {
  for (const flavor of ['shell', 'adopter']) {
    for (const publishers of [['npm'], ['npm', 'pypi', 'crates'], ['npm', 'docker']]) {
      const lane = yaml.load(renderPublishLane({ flavor, publishers, cratesPackage: 'x' }))
      const list = lane.jobs.publish.steps
      const gate = list.findIndex((step) => /the pack gate/.test(step.name ?? ''))
      const publish = list.findIndex((step) => /npm publish \(OIDC/.test(step.name ?? ''))
      assert.ok(gate >= 0, `${flavor}/${publishers.join('+')}: no pack gate`)
      assert.ok(gate < publish, `${flavor}/${publishers.join('+')}: the gate runs after the publish`)
      // a rehearsal publishes nothing, so it must still ask the question
      assert.equal(String(list[gate].if ?? ''), '', `${flavor}: the pack gate must run in a dry run too`)
    }
  }
})

test('the stamped lanes on disk carry the gate (a tree re-renders to it)', () => {
  for (const file of ['.github/workflows/publish.yml', 'templates/adopter/.github/workflows/publish.yml']) {
    const text = readFileSync(join(ROOT, file), 'utf8')
    assert.match(text, /- name: the pack gate - the tarball judged before the registry sees it/, `${file}: no pack gate`)
    assert.ok(
      text.indexOf('the pack gate') < text.indexOf('name: npm publish (OIDC'),
      `${file}: the pack gate is rendered after the publish`,
    )
    assert.match(text, /verify-release(?:\.cjs)? --pack "\$TGZ" --version "\$V" --allow auto/, `${file}: the gate does not call the pack ladder`)
  }
})

test('the gate is not a proof: a dry run runs it', () => {
  // The renderer guards publish steps and marked proofs, and a rehearsal skips
  // both. The gate is neither - it reads bytes on disk - so it must run, or a
  // dry run would answer every question except the one that cost 1.0.0.
  for (const flavor of ['shell', 'adopter']) {
    const text = readFileSync(join(ROOT, `lib/publish/lane/jobs/npm.${flavor}.yml`), 'utf8')
    const block = text.slice(text.indexOf('the pack gate'))
    assert.doesNotMatch(block.slice(0, block.indexOf('- name: npm publish')), /^\s*if: /m, `${flavor}: the gate is guarded`)
    assert.doesNotMatch(text, /x-proof/, `${flavor}: the gate must not be marked as a proof`)
  }
  assert.ok(existsSync(join(ROOT, 'lib/publish/lane/jobs/npm.shell.yml')))
})
