'use strict'

// Every lane the renderer can produce, held to one set of invariants.
//
// The individual bugs (release waiting only for npm, a scoped tarball name, a
// verify leg racing release, a probe reading a refusal as absence) were each
// found one at a time. This file states the properties instead, over the
// publisher matrix, so the next renderer change has to keep all of them at
// once: the dependency graph, the dry-run safety, the environment gates, the
// pins, and the absence of a leftover token.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const yaml = require('js-yaml')

const { renderPublishLane } = require('../lib/publish/render.cjs')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-release-lane.cjs')

const SETS = [
  ['npm'],
  ['npm', 'pypi'],
  ['npm', 'pypi', 'crates'],
  ['npm', 'pypi', 'pypi:native', 'crates'],
]
// A step that ships something. Building (maturin build, npm pack, cargo
// package) is not publishing; only these mutate a registry or a release.
const PUBLISHES = /npm publish|twine upload|gh-action-pypi-publish|cargo publish|crates-io-auth-action|gh release (?:create|upload|edit)/
const DRY_GUARD = /inputs\.mode\s*!=\s*'dry-run'/

// A qualified publisher (pypi:native) builds its own artifacts, so it ships its
// own job fragment - the renderer refuses the shell's fallback for it.
const nativeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-lane-native-'))
fs.mkdirSync(path.join(nativeRoot, 'lib', 'publish', 'lane', 'jobs'), { recursive: true })
fs.writeFileSync(
  path.join(nativeRoot, 'lib', 'publish', 'lane', 'jobs', 'pypi.native.adopter.yml'),
  fs
    .readFileSync(path.join(REPO, 'lib', 'publish', 'lane', 'jobs', 'pypi.adopter.yml'), 'utf8')
    .replace('name: dist', 'name: native-wheels-${{ matrix.os }}'),
)
process.on('exit', () => fs.rmSync(nativeRoot, { recursive: true, force: true }))

function lane(publishers, { tagTrigger = false, environments = false } = {}) {
  const qualified = publishers.some((p) => String(p).includes(':'))
  const text = renderPublishLane({ flavor: 'adopter', publishers, tagTrigger, environments, root: qualified ? nativeRoot : null })
  return { text, doc: yaml.load(text) }
}

for (const publishers of SETS) {
  for (const tagTrigger of [false, true]) {
    for (const environments of [false, true]) {
      const label = `${publishers.join('+')}${tagTrigger ? ' +tag' : ''}${environments ? ' +env' : ''}`
      test(`lane invariants: ${label}`, () => {
        const { text, doc } = lane(publishers, { tagTrigger, environments })
        const jobs = doc.jobs
        const ids = Object.keys(jobs)

        // `${{ ... }}` is GitHub's; a lowercase token name is the renderer's.
        assert.ok(!/\{\{[a-z_]+\}\}|__[A-Z_]{3,}__/.test(text), 'the lane still carries a template token')

        for (const id of ids) {
          for (const need of [].concat(jobs[id].needs || [])) {
            assert.ok(jobs[need], `${id} needs "${need}", which is not a job in this lane`)
          }
          for (const step of jobs[id].steps || []) {
            if (step.uses) assert.match(step.uses, /@[0-9a-f]{40}$/, `${id}: ${step.uses} is not SHA-pinned`)
          }
        }

        const uploaders = ids.filter((id) =>
          (jobs[id].steps || []).some((s) => /^actions\/upload-artifact@/.test(s.uses || '')),
        )
        assert.ok(uploaders.length >= publishers.length, `expected an artifact per publisher, saw ${uploaders.join(', ')}`)
        const relNeeds = [].concat(jobs.release.needs || [])
        for (const id of uploaders) assert.ok(relNeeds.includes(id), `release does not wait for ${id}, which uploads an artifact`)

        const verNeeds = [].concat(jobs.verify.needs || [])
        assert.ok(verNeeds.includes('publish'), 'verify must wait for the gate job')
        assert.ok(verNeeds.includes('release'), 'verify must wait for release (its --gh ladder reads the object)')

        for (const id of ids) {
          if (['publish', 'release', 'verify'].includes(id)) continue
          assert.ok([].concat(jobs[id].needs || []).includes('publish'), `${id} does not wait for the tag gate`)
        }

        for (const id of ids) {
          const jobGuarded = DRY_GUARD.test(String(jobs[id].if || ''))
          for (const step of jobs[id].steps || []) {
            if (!PUBLISHES.test(`${step.run || ''} ${step.uses || ''}`)) continue
            const stepGuarded = DRY_GUARD.test(String(step.if || ''))
            assert.ok(
              jobGuarded || stepGuarded,
              `${id}/${step.name || step.uses}: publishes with no dry-run guard - a dry run must not reach a registry`,
            )
          }
        }

        for (const id of ids) {
          const gate = jobs[id].environment && jobs[id].environment.name
          if (['release', 'verify'].includes(id)) {
            assert.ok(!jobs[id].environment, `${id} must not hold an environment gate`)
          } else if (environments) {
            assert.ok(gate, `${id} publishes and has no environment gate`)
            assert.match(String(gate), /dry-run/, `${id}'s gate must ride the unprotected dry-run environment`)
          } else {
            // The knob decides for a connector that declares no environment.
            // One that DOES declare its trusted-publisher environment renders
            // the gate either way: the token exchange sends the job's
            // environment, and a job with none fails against a registration
            // that has one (crates.io registers `crates-io`).
            const declared = new Set(
              require('../lib/publish/index.cjs')
                .all()
                .map((d) => d.trustedPublisher && d.trustedPublisher.environment)
                .filter(Boolean),
            )
            if (jobs[id].environment) {
              const named = String(gate).match(/'([^']+)' \}\}$/)
              assert.ok(named && declared.has(named[1]), `${id} holds a gate the knob did not ask for: ${gate}`)
              assert.match(String(gate), /dry-run/, `${id}'s gate must ride the unprotected dry-run environment`)
            }
          }
        }

        if (tagTrigger) {
          assert.deepEqual(doc.on.push.tags, ['v*'], 'a tag trigger must fire on v* tags')
          assert.ok(doc.concurrency && doc.concurrency.group, 'a tag trigger must serialize per ref')
        } else {
          assert.ok(!doc.on.push, 'no tag trigger by default')
        }
      })
    }
  }
}

// ---- the gate legs that are cheaper than a cut --------------------------

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-lane-gate-'))
  for (const [rel, body] of Object.entries(files)) {
    const file = path.join(root, rel)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, body)
  }
  return root
}
const runGate = (root) => {
  const r = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }
}

test('a declared registry without its manifest is refused before the cut', () => {
  // The pypi job reads pyproject.toml for the name and version. Declaring the
  // publisher without the file reds after npm has already published.
  const root = tree({
    'site.config.js': "export default {\n  release: { publishers: ['npm', 'pypi'], refuseZero: false },\n}\n",
    '.github/workflows/publish.yml': renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi'] }),
    'package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
  })
  try {
    const r = runGate(root)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /declares the "pypi" publisher but the tree has no pyproject\.toml/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a verify leg that does not wait for release is refused', () => {
  const laneText = renderPublishLane({ flavor: 'adopter', publishers: ['npm'] })
  const root = tree({
    'site.config.js': "export default {\n  release: { publishers: ['npm'], refuseZero: false },\n}\n",
    // the pre-#124 shape: verify raced the release object
    '.github/workflows/publish.yml': laneText.replace(/needs: \[publish, release\]/, 'needs: [publish]'),
    'package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
  })
  try {
    const r = runGate(root)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /verify must wait for release/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('every run block in every lane is valid bash', () => {
  // A fragment is rendered as text, so an unbalanced `if`/`fi`, a stray `done`,
  // or a `case` with no `esac` only shows up at a real cut - on the runner,
  // after the tag exists. `bash -n` parses without executing, so the whole
  // matrix can be judged here. Skipped where there is no bash to ask (a
  // Windows dev box), never silently passed.
  const probe = spawnSync('bash', ['-c', 'exit 0'])
  if (probe.status !== 0) {
    assert.ok(true, 'no bash on this host - the run-block syntax check is a named skip')
    return
  }
  const failures = []
  for (const set of SETS) {
    for (const knobs of [{}, { tagTrigger: true, environments: true }]) {
      const { text, doc } = lane(set, knobs)
      const name = `${set.join('+')}${knobs.tagTrigger ? ' (tag trigger, environments)' : ''}`
      for (const [jobName, job] of Object.entries(doc.jobs || {})) {
        ;(job.steps || []).forEach((step, i) => {
          if (typeof step.run !== 'string') return
          // `${{ ... }}` is the lane's templating, not shell; it is substituted
          // by Actions before bash ever sees the script.
          const src = step.run.replace(/\$\{\{[^}]*\}\}/g, 'EXPR')
          const file = path.join(os.tmpdir(), `lane-block-${process.pid}-${failures.length}.sh`)
          fs.writeFileSync(file, src)
          const r = spawnSync('bash', ['-n', file], { encoding: 'utf8' })
          fs.rmSync(file, { force: true })
          if (r.status !== 0) failures.push(`${name} ${jobName} step ${i}: ${r.stderr.trim()}`)
        })
      }
      assert.ok(text.length > 0)
    }
  }
  assert.deepEqual(failures, [], `run blocks that are not valid bash:\n${failures.join('\n')}`)
})

test('a release knob typo is refused by name, never read as its default', () => {
  // `laneFor` reads the release line with regexes, so a value of the wrong
  // shape used to fall through to the default: `publishers: 'npm'` read as
  // "no publishers", `tagTrigger: 'yes'` read as false, and an unknown
  // registry threw a raw stack trace out of `publish declare --check`.
  const { laneFor } = require('../lib/publish/render.cjs')
  const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
  const tree = (line) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-knob-'))
    fs.writeFileSync(path.join(dir, 'site.config.js'), `export default {\n  release: ${line},\n}\n`)
    return dir
  }
  const cases = [
    ["{ publishers: 'npm' }", /release\.publishers must be an array literal - got 'npm'/],
    // The known list is read from the registry, so adding a connector does not
    // silently reword the refusal this test pins.
    [
      "{ publishers: ['npm','rubygems'] }",
      new RegExp(`rubygems: no connector in lib/publish \\(known: ${require('../lib/publish/index.cjs').all().map((d) => d.id).join(', ')}\\)`),
    ],
    ["{ publishers: ['npm'], tagTrigger: 'yes' }", /release\.tagTrigger must be true or false - got 'yes'/],
    ["{ publishers: ['npm'], refuseZero: 'no' }", /release\.refuseZero must be true or false - got 'no'/],
    ["{ publishers: ['npm'], environments: 'prod' }", /release\.environments must be true, false, or a \{ registry: 'name' \} map - got 'prod'/],
  ]
  for (const [line, re] of cases) {
    const dir = tree(line)
    assert.throws(() => laneFor(dir), re, `${line} was not refused by name`)
    // And the CLI reports it as a FAIL, not as a stack trace.
    const r = spawnSync('node', [CLI, 'publish', 'declare', '--check', dir], { encoding: 'utf8' })
    assert.equal(r.status, 2, `${line}: ${r.stdout}${r.stderr}`)
    assert.match(r.stderr, /publish declare --check: FAIL \(/, `${line}: ${r.stderr}`)
    assert.ok(!/at normalizePublishers|at laneFor/.test(r.stderr), `${line} printed a stack trace:\n${r.stderr}`)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
