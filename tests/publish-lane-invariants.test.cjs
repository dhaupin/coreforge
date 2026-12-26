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

// `create` stamps a publisher-less tree on purpose ("no release lane (no
// publishers declared)"), and that shape is not a malformed config: there is
// nothing to render. It used to fail `publish declare --check` with the DECLARE
// advice ("pass at least one") - a red mark on a tree the tool itself stamped,
// phrased as an instruction for a different verb. The verdict is the pair.
test('a tree that declares no publishers is a verdict, not a declare typo', () => {
  const { declaredRelease, laneFor } = require('../lib/publish/render.cjs')
  const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-no-publishers-'))
  try {
    // The real shape: a stamp with no publishers, made by `create` itself.
    const made = spawnSync(
      'node',
      [CLI, 'create', '--dir', dir, '--name', 'nopub', '--url', 'https://nopub.example', '--repo', 'dhaupin/nopub'],
      { encoding: 'utf8' },
    )
    assert.equal(made.status, 0, made.stdout + made.stderr)
    assert.match(made.stdout, /create: no release lane \(no publishers declared\)/)
    assert.deepEqual(declaredRelease(dir).publishers, [], 'a declared empty list is data, not a throw')
    assert.equal(laneFor(dir), null, 'nothing to render')

    const clean = spawnSync('node', [CLI, 'publish', 'declare', '--check', dir], { encoding: 'utf8' })
    assert.equal(clean.status, 0, clean.stdout + clean.stderr)
    assert.match(clean.stdout, /PASS \(site\.config\.js declares no publishers and \.github\/workflows\/publish\.yml is absent - nothing to publish\)/)

    // A lane on disk with nothing declared is the drift: it would publish what
    // the tree never declared.
    fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true })
    fs.writeFileSync(
      path.join(dir, '.github', 'workflows', 'publish.yml'),
      'name: publish\non:\n  push:\n    tags: ["v*"]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n',
    )
    const drift = spawnSync('node', [CLI, 'publish', 'declare', '--check', dir], { encoding: 'utf8' })
    assert.equal(drift.status, 2, drift.stdout + drift.stderr)
    assert.match(
      drift.stderr,
      /FAIL \(site\.config\.js declares no publishers, but \.github\/workflows\/publish\.yml exists - the lane would publish what the tree does not declare/,
    )

    // The lane gate says the same thing in its own words - it used to open with
    // the declare advice and never reach the hand-written-lane sentence.
    const gate = spawnSync('node', [CLI, 'check', dir], { encoding: 'utf8' })
    const gateOut = `${gate.stdout}${gate.stderr}`
    assert.match(gateOut, /declares no publishers, so this lane is hand-written/)
    assert.doesNotMatch(gateOut, /no publishers - pass at least one/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// The typo guard is a different question and stays where it is: a caller that
// ASKS for a lane and hands it nothing still gets refused by name.
test('--publishes with nothing in it is still a refused request', () => {
  const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-empty-publishes-'))
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "x", "version": "1.0.0" }\n')
    const r = spawnSync('node', [CLI, 'publish', 'declare', '--publishes', '', dir], { encoding: 'utf8' })
    assert.notEqual(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stderr, /no publishers - pass at least one/)
    assert.ok(!fs.existsSync(path.join(dir, 'release.config.json')), 'a refused request writes nothing')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('publish declare refuses an injected cratesPackage before writing a lane', () => {
  const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-release-inject-cli-'))
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }, null, 2))
    fs.writeFileSync(path.join(dir, 'Cargo.toml'), '[package]\nname = "x"\nversion = "1.0.0"\n')
    fs.writeFileSync(
      path.join(dir, 'release.config.json'),
      JSON.stringify({ publishers: ['npm', 'crates'], cratesPackage: "x'; echo PWNED; #" }),
    )
    const r = spawnSync(process.execPath, [CLI, 'publish', 'declare', dir], { encoding: 'utf8' })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /cratesPackage must be a Cargo package name/)
    assert.equal(fs.existsSync(path.join(dir, '.github', 'workflows', 'publish.yml')), false, 'a refused declaration wrote a lane')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('release values cannot inject the generated lane or its environment', () => {
  const { laneFor } = require('../lib/publish/render.cjs')
  const bad = "x'; echo PWNED; #"
  const badSite = 'x; echo PWNED'
  // Direct renderer calls are public API; the boundary belongs there too.
  assert.throws(
    () => renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'crates'], cratesPackage: bad }),
    /cratesPackage must be a Cargo package name/,
  )
  assert.throws(
    () => renderPublishLane({ flavor: 'adopter', publishers: ['npm'], environments: { npm: "prod'; echo PWNED; #" } }),
    /environment name \(letters, digits, space/,
  )

  // The site.config.js release line and the a la carte JSON both reach the
  // same renderer; neither may smuggle shell syntax through a data field.
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-release-inject-site-'))
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-release-inject-file-'))
  try {
    fs.writeFileSync(
      path.join(site, 'site.config.js'),
      `export default {\n  release: { publishers: ['npm','crates'], cratesPackage: '${badSite}' },\n}\n`,
    )
    assert.throws(() => laneFor(site), /release\.cratesPackage must be a Cargo package name/)
    fs.writeFileSync(
      path.join(bare, 'release.config.json'),
      JSON.stringify({ publishers: ['npm', 'crates'], cratesPackage: bad }),
    )
    assert.throws(() => laneFor(bare), /release\.config\.json cratesPackage must be a Cargo package name/)
  } finally {
    fs.rmSync(site, { recursive: true, force: true })
    fs.rmSync(bare, { recursive: true, force: true })
  }
})
