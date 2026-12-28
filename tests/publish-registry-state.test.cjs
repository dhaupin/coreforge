'use strict'

// tests/publish-registry-state.test.cjs - the npm publish step decides three
// things from the registry: publish, skip (the version is installable already),
// refuse (the number is a tombstone). npm says the same sentence for the second
// and the third - "cannot publish over previously published version" - so the
// decision has to come from `versions` against `time`, never from the wording.
// That was the timestruct 1.0.x cut: 1.0.1 existed only as a 2019 record, the
// step read it as a re-cut, and two release runs went to a number npm will
// refuse forever.
//
// The step is shell, so this test runs the rendered step itself against a
// stand-in `npm`: the registry is the only thing faked, and it is faked because
// the alternative is writing to the real one.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const yaml = require('js-yaml')
const { renderPublishLane } = require('../lib/publish/render.cjs')

const FAKE_NPM = `#!/usr/bin/env node
const { readFileSync, writeFileSync, appendFileSync } = require('node:fs')
const [, , ...args] = process.argv
appendFileSync(process.env.FAKE_CALLS, args.join(' ') + '\\n')
const registry = JSON.parse(readFileSync(process.env.FAKE_REGISTRY, 'utf8'))
const [verb, spec, field] = args
const mode = registry.publish ?? 'ok'
if (verb === 'view') {
  if (mode === 'down') {
    process.stderr.write('npm error 503 Service Unavailable - the registry did not answer\\n')
    process.exit(1)
  }
  if (field === 'versions') process.stdout.write(JSON.stringify(registry.versions))
  else if (field === 'time') process.stdout.write(JSON.stringify(registry.time))
  else process.stdout.write('null')
  process.exit(0)
}
if (verb === 'publish') {
  if (mode === 'ok') process.exit(0)
  if (mode === 'down') {
    process.stderr.write('npm error 503 Service Unavailable\\n')
    process.exit(1)
  }
  if (mode === 'conflict-then-live') {
    // A concurrent re-cut won the upload: the version is there when asked again.
    registry.versions = [...registry.versions, process.env.FAKE_VERSION]
    writeFileSync(process.env.FAKE_REGISTRY, JSON.stringify(registry))
  }
  process.stderr.write('npm error 400 Bad Request - PUT https://registry.npmjs.org/' + spec.split('@')[0] +
    ' - Cannot publish over previously published version "' + process.env.FAKE_VERSION + '".\\n')
  process.exit(1)
}
process.exit(1)
`

/** The rendered publish step's script, run against a scripted registry. */
function runStep({ versions = [], time = {}, publish = 'ok', version = '1.0.1', flavor = 'adopter' }) {
  const root = mkdtempSync(join(tmpdir(), 'cf-registry-'))
  const bin = join(root, 'bin')
  const pkg = join(root, 'pkg')
  mkdirSync(bin)
  mkdirSync(pkg)
  writeFileSync(join(bin, 'npm'), FAKE_NPM)
  chmodSync(join(bin, 'npm'), 0o755)
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'probe-pkg', version }))
  writeFileSync(join(root, 'registry.json'), JSON.stringify({ versions, time, publish }))
  writeFileSync(join(root, 'calls.log'), '')

  const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm'], root: null }))
  const step = lane.jobs.publish.steps.find((entry) => /npm publish \(OIDC/.test(entry.name ?? ''))
  assert.ok(step, `${flavor}: the lane has no npm publish step`)

  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE_REGISTRY: join(root, 'registry.json'),
    FAKE_CALLS: join(root, 'calls.log'),
    FAKE_VERSION: version,
    GITHUB_OUTPUT: join(root, 'output'),
  }
  let status = 0
  let out = ''
  try {
    out = execFileSync('bash', ['-c', step.run], { cwd: pkg, env, encoding: 'utf8', stdio: 'pipe' })
  } catch (error) {
    status = error.status ?? 1
    out = `${error.stdout ?? ''}${error.stderr ?? ''}`
  }
  const calls = readFileSync(join(root, 'calls.log'), 'utf8')
  return { status, out, calls, root }
}

test('a version the registry can install is a re-cut: skip, and do not upload again', () => {
  const run = runStep({ versions: ['1.0.1'], time: { created: '2019-11-30T13:55:03Z', '1.0.1': '2026-12-28T09:57:00Z' } })
  assert.equal(run.status, 0, run.out)
  assert.match(run.out, /probe-pkg@1\.0\.1 already on the registry -- skipping publish/)
  assert.ok(!/publish --provenance/.test(run.calls), `the step uploaded anyway: ${run.calls}`)
})

test('a version the registry only remembers is a tombstone: refuse, name the band, never upload', () => {
  const run = runStep({
    versions: [],
    time: {
      created: '2019-11-30T13:55:03Z',
      modified: '2026-12-28T08:48:08Z',
      '1.0.0': '2019-11-30T13:55:03Z',
      '1.0.1': '2019-11-30T14:01:41Z',
      '1.0.2': '2019-11-30T14:14:14Z',
    },
    version: '1.0.1',
  })
  assert.equal(run.status, 1, run.out)
  assert.match(run.out, /refusing - probe-pkg@1\.0\.1 existed once and does not now/)
  assert.match(run.out, /recorded but not installable: 1\.0\.0 1\.0\.1 1\.0\.2/)
  assert.ok(!/publish --provenance/.test(run.calls), `it uploaded a tombstone: ${run.calls}`)
})

test('a free number publishes, with the dist-tag its version earns', () => {
  const run = runStep({ versions: ['0.9.0'], time: { '0.9.0': '2026-12-28T08:49:25Z' }, version: '1.0.6' })
  assert.equal(run.status, 0, run.out)
  assert.match(run.calls, /publish --provenance.*--tag latest/)
  assert.match(run.out, /npm: probe-pkg@1\.0\.6 -> dist-tag latest/)
})

test('a prerelease asks for the next tag, not latest', () => {
  const run = runStep({ versions: ['1.0.6'], version: '1.1.0-alpha.1' })
  assert.equal(run.status, 0, run.out)
  assert.match(run.calls, /--tag next/)
})

test('a scoped name asks for public access, because npm defaults it to restricted', () => {
  const root = mkdtempSync(join(tmpdir(), 'cf-scoped-'))
  const bin = join(root, 'bin')
  const pkg = join(root, 'pkg')
  mkdirSync(bin)
  mkdirSync(pkg)
  writeFileSync(join(bin, 'npm'), FAKE_NPM)
  chmodSync(join(bin, 'npm'), 0o755)
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@creadev.org/tasks', version: '0.2.1' }))
  writeFileSync(join(root, 'registry.json'), JSON.stringify({ versions: [], time: {} }))
  writeFileSync(join(root, 'calls.log'), '')
  const lane = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], root: null }))
  const step = lane.jobs.publish.steps.find((entry) => /npm publish \(OIDC/.test(entry.name ?? ''))
  execFileSync('bash', ['-c', step.run], {
    cwd: pkg,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_REGISTRY: join(root, 'registry.json'), FAKE_CALLS: join(root, 'calls.log'), FAKE_VERSION: '0.2.1' },
    encoding: 'utf8',
  })
  assert.match(readFileSync(join(root, 'calls.log'), 'utf8'), /publish --provenance --access public --tag latest/)
})

test('a refusal is settled by the registry, not by npm wording: a lost race is a skip', () => {
  const run = runStep({ versions: [], time: {}, publish: 'conflict-then-live' })
  assert.equal(run.status, 0, run.out)
  assert.match(run.out, /is on the registry -- skipping publish \(the upload lost a race the registry settled\)/)
})

test('a refusal the registry does not back is red, and says nothing shipped', () => {
  const run = runStep({ versions: [], time: {}, publish: 'conflict' })
  assert.equal(run.status, 1, run.out)
  assert.match(run.out, /refused and the registry still does not serve probe-pkg@1\.0\.1 - nothing shipped/)
})

test('a registry that does not answer is refused rather than published blind', () => {
  const run = runStep({ versions: [], time: {}, publish: 'down' })
  assert.equal(run.status, 1, run.out)
  assert.match(run.out, /the registry did not answer for probe-pkg versions/)
  assert.ok(!/publish --provenance/.test(run.calls), `it published blind: ${run.calls}`)
})

test('both flavors carry the state probe, and neither reads npm wording', () => {
  for (const flavor of ['shell', 'adopter']) {
    const lane = renderPublishLane({ flavor, publishers: ['npm'] })
    assert.match(lane, /tombstoned/, `${flavor}: the tombstone verdict is missing`)
    assert.match(lane, /npm view \$\{spec\} --json/, `${flavor}: the probe does not read the registry`)
    assert.ok(!/EPUBLISHCONFLICT/.test(lane), `${flavor}: the step still greps npm's wording`)
  }
})

// A step that ships has to parse. The shell flavor kept one `fi` past the end
// of its own if-chain when the verdict moved into the probe, and 1.11.2
// published from that script before bash reached the stray token: the cut
// landed, the job died, and the release and verify legs never ran.
test('every rendered publish step parses under bash', () => {
  for (const flavor of ['shell', 'adopter']) {
    const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm'], root: null }))
    const step = lane.jobs.publish.steps.find((entry) => /npm publish \(OIDC/.test(entry.name ?? ''))
    assert.ok(step, `${flavor}: the lane has no npm publish step`)
    execFileSync('bash', ['-n'], { input: step.run, encoding: 'utf8' })
  }
})

test('the shell flavor reaches the same verdicts', () => {
  const published = runStep({ flavor: 'shell', versions: ['1.0.1'] })
  assert.equal(published.status, 0, published.out)
  assert.match(published.out, /probe-pkg@1\.0\.1 already on the registry/)

  const tombstone = runStep({ flavor: 'shell', versions: [], time: { '1.0.1': '2019-11-30T14:01:41Z' }, publish: 'conflict' })
  assert.equal(tombstone.status, 1, tombstone.out)
  assert.match(tombstone.out, /refusing - probe-pkg@1\.0\.1 existed once/)
  assert.match(tombstone.out, /not installable: 1\.0\.1/)

  const free = runStep({ flavor: 'shell', versions: [], time: {} })
  assert.equal(free.status, 0, free.out)
  assert.match(free.calls, /publish --provenance/)
})
