'use strict'

// tests/publish-render.test.cjs - the renderer's acceptance test is the
// shell's own lane: an npm-only render must reproduce the file byte for byte,
// so any drift after this point is a bug in the render, not in the change.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { renderPublishLane, laneFor } = require('../lib/publish/render.cjs')

const ROOT = resolve(__dirname, '..')

test('an npm-only shell render is the shipped lane, byte for byte', () => {
  const rendered = renderPublishLane({ flavor: 'shell', publishers: ['npm'] })
  assert.equal(rendered, readFileSync(join(ROOT, '.github/workflows/publish.yml'), 'utf8'))
})

test('an npm-only adopter render is the stamped template, byte for byte', () => {
  const rendered = renderPublishLane({ flavor: 'adopter', publishers: ['npm'] })
  assert.equal(rendered, readFileSync(join(ROOT, 'templates/adopter/.github/workflows/publish.yml'), 'utf8'))
})

test('the stamped lane derives --allow from `files`, not from a hand-kept list (#355)', () => {
  // A package-shaped adopter (`files: ["bin","examples"]`) was refused on
  // examples/ AFTER its cut had landed, because the stamped lane carried the
  // shell's site-shaped list by hand. The documented remedy - edit the lane -
  // is discarded by the next `publish declare`, so the lane has to derive.
  const lane = readFileSync(join(ROOT, 'templates/adopter/.github/workflows/publish.yml'), 'utf8')
  assert.match(lane, /verify-release --npm --version "\$V" --allow auto/)
  assert.doesNotMatch(lane, /ALLOW="web\/,docs\//, 'the hand-kept list is what rots against the tarball')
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

test('a served crate still packages the artifact the release attaches', () => {
  const yaml = require('js-yaml')
  for (const flavor of ['shell', 'adopter']) {
    const doc = yaml.load(renderPublishLane({ flavor, publishers: ['npm', 'crates'] }))
    const job = doc.jobs['publish-crates']
    const packageStep = job.steps.find((s) => s.name === 'package the crate this build produced')
    assert.ok(packageStep, `${flavor}: no crate package step`)
    assert.equal(packageStep.if, undefined, `${flavor}: package step skips a served crate, so the release loses its .crate`)
    assert.ok(
      job.steps.some((s) => /^actions\/upload-artifact@/.test(s.uses || '')),
      `${flavor}: no crate artifact upload`,
    )
  }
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
  // The shell runs `node lib/` because the shell IS the tree. An adopter has no
  // lib/, so it runs the installed package - and installs it in the same job:
  // `npx --no-install` with nothing on disk exits "canceled due to missing
  // packages" AFTER the publish landed, which ships a version and reds the cut.
  const INSTALL = readFileSync(join(ROOT, 'lib/publish/lane/jobs/pypi.adopter.yml'), 'utf8').match(
    / {6}# The proof below runs the INSTALLED tool[\s\S]*?npm install --no-fund --no-audit; fi\n\n/,
  )[0]
  for (const id of ['pypi', 'crates']) {
    const shell = readFileSync(join(ROOT, `lib/publish/lane/jobs/${id}.shell.yml`), 'utf8')
    const adopter = readFileSync(join(ROOT, `lib/publish/lane/jobs/${id}.adopter.yml`), 'utf8')
    assert.ok(adopter.includes(INSTALL), `${id}: the adopter fragment carries the install verbatim`)
    assert.equal(
      adopter.replace(INSTALL, ''),
      shell.replaceAll('node lib/verify-release.cjs', 'npx --no-install coreforge verify-release'),
    )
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

test('a declared key lands in the config whatever the line already ends with', () => {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const lines = [
    "  release: { publishers: ['npm'] },",
    "  release: { publishers: ['npm'], },",
    "  release: { publishers: ['npm']},",
  ]
  for (const line of lines) {
    const dir = mkdtempSync(join(tmpdir(), 'coreforge-append-'))
    try {
      writeFileSync(join(dir, 'site.config.js'), `module.exports = {\n${line}\n}\n`)
      mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
      applyPublishers(dir, ['npm', 'crates'], null, null, 'pkg-crate', { tagTrigger: true, environments: true })
      const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
      assert.doesNotMatch(cfg, /,\s*,/, `double comma after ${JSON.stringify(line)}`)
      const release = new Function(cfg.replace('module.exports =', 'return'))().release
      assert.deepEqual(release, {
        publishers: ['npm', 'crates'],
        cratesPackage: 'pkg-crate',
        tagTrigger: true,
        environments: true,
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test('a qualified entry names its own job and fills its distribution', () => {
  const yaml = require('js-yaml')
  const root = nativeRoot()
  const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native'], root })
  rmSync(root, { recursive: true, force: true })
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

test('a dry-run dispatch cannot reach a publish or a proof - in both flavors', () => {
  const yaml = require('js-yaml')
  const { renderPublishLane } = require('../lib/publish/render.cjs')
  // Both flavors, always: a lane change that only reaches the shell is the
  // mistake this test exists to catch, and it caught itself once already.
  //
  // A proof step counts as an offender here. It is meaningless in a dry-run -
  // it asserts a registry serves bytes nothing published - and it used to run
  // unconditionally, which is what made a real dry-run fail partway with a
  // green publish job above it.
  const DRY = "inputs.mode != 'dry-run'"
  const runs = (cond) => {
    if (cond === undefined || cond === null || cond === '') return true
    const text = String(cond)
    if (text.includes(DRY)) return false
    // the verify job's condition reads `needs.`, which cannot be evaluated here;
    // the guard in its text is what skips it, and that was checked above.
    if (/needs\./.test(text)) return true
    const js = text
      .replace(/\$\{\{|\}\}/g, '')
      .replace(/github\.event_name/g, 'event')
      .replace(/inputs\.mode/g, 'mode')
      .replace(/always\(\)/g, 'true')
    return new Function('event', 'mode', `return (${js})`)('workflow_dispatch', 'dry-run')
  }
  const verbs = /npm publish|gh-action-pypi-publish|cargo publish|twine upload|crates-io-auth-action/
  // A proof asserts what a REGISTRY serves or what a release carries, and a dry
  // run publishes nothing, so those cannot run in it. `verify-release --pack`
  // is not a proof: it judges a tarball on disk, needs no registry and no tag,
  // and it is exactly the question a rehearsal exists to ask.
  const isProof = (text) =>
    /prove the version is served|prove the served bytes/.test(text) ||
    (/verify-release/.test(text) && /--(?:npm|gh|pypi|crates|docker)\b/.test(text))
  for (const flavor of ['shell', 'adopter']) {
    const lane = yaml.load(renderPublishLane({ flavor, publishers: ['npm', 'pypi', 'crates'], cratesPackage: 'mycelium-db' }))
    const offenders = []
    for (const [job, def] of Object.entries(lane.jobs || {})) {
      if (!runs(def.if)) continue
      for (const step of def.steps || []) {
        const text = `${step.uses || ''}\n${step.run || ''}`
        const kind = verbs.test(text) ? 'publish' : isProof(text) ? 'proof' : null
        if (kind && runs(step.if)) offenders.push(`${job}: ${step.name || step.uses} (${kind})`)
      }
    }
    assert.deepEqual(offenders, [], `${flavor}: these steps would run during a dry-run dispatch`)
    // The other half of the rule: the pack gate is NOT a proof, so a rehearsal
    // must reach it. A dry run that skips the judge answers every question
    // except the one that cost bridgestruct 1.0.0.
    const gate = lane.jobs.publish.steps.find((step) => /the pack gate/.test(step.name ?? ''))
    assert.ok(gate, `${flavor}: the npm job carries no pack gate`)
    assert.equal(runs(gate.if), true, `${flavor}: the pack gate must run in a dry-run dispatch`)
    // named explicitly: a publish credential is a publish step, and fetching one
    // in a dry run fails outright on a tree whose trusted publishing wants an
    // environment the job does not declare.
    const crates = lane.jobs['publish-crates']
    const auth = crates.steps.find((s) => /crates-io-auth-action/.test(s.uses || ''))
    assert.ok(auth, `${flavor}: the crates job must still fetch its token to publish`)
    assert.match(String(auth.if), /inputs\.mode != 'dry-run'/, `${flavor}: the token fetch must skip in a dry-run`)
    assert.ok(lane.on.workflow_dispatch.inputs.mode.options.includes('dry-run'), `${flavor}: the dispatch must offer dry-run`)
    assert.equal(runs(lane.jobs.release.if), false, `${flavor}: release must skip in a dry-run`)
  }
})

test('a proof step is declared by the fragment, not guessed by the renderer', () => {
  // The renderer finds a publish step by verb. It cannot find a proof that way:
  // the command belongs to the tree (a maturin wheel is proved by the tree's own
  // script), so the fragment says `x-proof: true` and the renderer composes the
  // guard. Both halves of the lane must say it - a marker in one flavor is the
  // half-covered lane this repo keeps catching.
  for (const id of ['pypi', 'crates']) {
    for (const flavor of ['shell', 'adopter']) {
      const text = readFileSync(join(ROOT, `lib/publish/lane/jobs/${id}.${flavor}.yml`), 'utf8')
      assert.match(text, /^\s*x-proof: true$/m, `${id}.${flavor}: the proof step must be marked x-proof`)
    }
  }
  // npm's proof lives in the verify job, which is skipped at job level.
  const npm = readFileSync(join(ROOT, 'lib/publish/lane/jobs/npm.shell.yml'), 'utf8')
  assert.doesNotMatch(npm, /x-proof/, 'npm.shell: its proof is the verify job, not a marked step')
})

test('a marked proof step comes out guarded, and the marker never reaches the lane', () => {
  const fs = require('fs')
  const os = require('os')
  const path = require('path')
  const yaml = require('js-yaml')
  const { renderPublishLane } = require('../lib/publish/render.cjs')
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lane-proof-'))
  fs.mkdirSync(path.join(root, 'lib/publish/lane/jobs'), { recursive: true })
  // A tree's own distribution: its proof command is its own, so only the marker
  // tells the renderer this step asserts what a registry serves.
  fs.writeFileSync(
    path.join(root, 'lib/publish/lane/jobs/pypi.native.adopter.yml'),
    ['  publish:',
     '    runs-on: ubuntu-latest',
     '    steps:',
     '      - name: prove the version is served',
     '        x-proof: true',
     '        run: curl -sf https://pypi.org/pypi/example/json',
     ''].join('\n')
  )
  try {
    const text = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi:native'], root })
    const doc = yaml.load(text)
    const step = Object.values(doc.jobs).flatMap((j) => j.steps || []).find((s) => /curl -sf/.test(s.run || ''))
    assert.ok(step, 'the tree fragment must render')
    assert.match(String(step.if), /inputs\.mode != 'dry-run'/, 'a marked proof step must carry the dry-run guard')
    assert.doesNotMatch(text, /x-proof/, 'the marker is a renderer instruction - GitHub rejects an unknown step key')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the composer refuses what it cannot compose onto, by name', () => {
  const { guardFragmentSteps } = require('../lib/publish/render.cjs')
  // A marker with no step list would ride the lane as an unknown step key.
  assert.throws(
    () => guardFragmentSteps('  publish:\n    runs-on: ubuntu-latest\n        x-proof: true\n', 'nowhere.yml'),
    /nowhere\.yml: x-proof is marked on a step this fragment does not declare/,
  )
  // A flow-style step cannot take a composed guard; the parse error names the
  // fragment and the line rather than leaving a broken workflow behind.
  assert.throws(
    () => guardFragmentSteps(['  publish:', '    steps:', '      - {name: x, run: npm publish}', ''].join('\n'), 'flow.yml'),
    /flow\.yml: the composed fragment does not parse as YAML[\s\S]*flow-style/,
  )
})

test('the step list may sit at its key\'s own indent, and a sibling key is not a step', () => {
  const { guardFragmentSteps } = require('../lib/publish/render.cjs')
  // YAML allows `steps:` followed by `- name:` at the same column. Reading the
  // indent from the key instead of from the first item skipped that list, and a
  // skipped list is a publish step that never gets its guard.
  const flat = ['  publish:', '    steps:', '    - name: x', '      run: npm publish', ''].join('\n')
  assert.match(guardFragmentSteps(flat, 'flat.yml'), /^ {6}if: inputs\.mode != 'dry-run'$/m)
  // A job key after the last step ends the list; it must not be read as a step.
  const sibling = ['  publish:', '    steps:', '      - name: x', '        run: echo hi', '    timeout-minutes: 5', ''].join('\n')
  assert.equal(guardFragmentSteps(sibling, 'sibling.yml'), sibling)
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

// A stamped site is private: no tag fires it and nothing serializes it. A real
// release lane is the opposite on both counts, and mycelium's hand-edited lane
// was the proof - it had a tag trigger and a concurrency group the renderer
// could not produce, so every declare threw them away.
test('a stamped lane carries no tag trigger and no concurrency group', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'] }))
  assert.deepEqual(Object.keys(doc.on), ['workflow_dispatch'])
  assert.equal(doc.concurrency, undefined)
})

test('tagTrigger arms the lane on a version tag and serializes per ref', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'], tagTrigger: true }))
  assert.deepEqual(doc.on.push, { tags: ['v*'] })
  assert.deepEqual(doc.concurrency, { group: 'publish-${{ github.ref }}', 'cancel-in-progress': false })
  assert.ok(doc.on.workflow_dispatch, 'the manual dispatch stays available')
})

test('environments binds every publisher job to its gate, dry-run included', () => {
  const yaml = require('js-yaml')
  const root = nativeRoot()
  const doc = yaml.load(
    renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native', 'crates'], environments: true, root }),
  )
  rmSync(root, { recursive: true, force: true })
  const gates = Object.entries(doc.jobs)
    .filter(([id]) => id.startsWith('publish'))
    .map(([id, job]) => [id, job.environment && job.environment.name, job.name])
  assert.deepEqual(gates, [
    ['publish', "${{ inputs.mode == 'dry-run' && 'dry-run' || 'npm' }}", undefined],
    ['publish-pypi', "${{ inputs.mode == 'dry-run' && 'dry-run' || 'pypi' }}", undefined],
    ['publish-pypi-native', "${{ inputs.mode == 'dry-run' && 'dry-run' || 'pypi' }}", undefined],
    // crates.io registers the environment as `crates-io`, which is what the
    // connector declares and what the exchange sends.
    ['publish-crates', "${{ inputs.mode == 'dry-run' && 'dry-run' || 'crates-io' }}", undefined],
  ])
  // the release and verify jobs publish nothing, so no environment gates them
  assert.equal(doc.jobs.release.environment, undefined)
  assert.equal(doc.jobs.verify.environment, undefined)
})

test('a dry run still reaches no publish in an environment-gated lane', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(
    renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'crates'], environments: true, tagTrigger: true }),
  )
  const DRY = "inputs.mode != 'dry-run'"
  const verbs = /npm publish|gh-action-pypi-publish|cargo publish|crates-io-auth-action/
  const proofs = /prove the version is served|prove the served bytes/
  // `--pack` is the gate, not a proof: it reads bytes on disk (see the dry-run
  // test above), so only a registry or release leg is out of bounds here.
  const proofStep = (text) => proofs.test(text) || (/verify-release/.test(text) && /--(?:npm|gh|pypi|crates|docker)\b/.test(text))
  for (const [id, job] of Object.entries(doc.jobs)) {
    // a job whose own guard names the dry run is read as one that cannot run in it
    const jobRuns = !String(job.if || '').includes(DRY)
    for (const step of job.steps || []) {
      const text = `${step.uses || ''}\n${step.run || ''}`
      if (!verbs.test(text) && !proofStep(text)) continue
      assert.ok(!jobRuns || String(step.if || '').includes(DRY), `${id}: ${step.name || step.uses} reaches a publish in a dry run`)
    }
  }
})

test('a fragment that leaves an unknown token is refused, not shipped', () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const dir = mkdtempSync(join(tmpdir(), 'lane-token-'))
  try {
    mkdirSync(join(dir, 'lib/publish/lane/jobs'), { recursive: true })
    writeFileSync(
      join(dir, 'lib/publish/lane/jobs/pypi.native.adopter.yml'),
      '  publish:\n    name: native\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo {{mystery}}\n',
    )
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi:native'], root: dir }),
      /\{\{mystery\}\}: the rendered lane still carries a template token/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// A tree-owned fragment may indent its job body however it likes; the gate it
// gets back has to sit at that indent, or the lane it renders is broken YAML
// (mycelium's native fragment indents at six, the shell's at four).
test('the mode gate lands at the fragment\'s own indent', () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } = require('node:fs')
  const { tmpdir } = require('node:os')
  const yaml = require('js-yaml')
  const dir = mkdtempSync(join(tmpdir(), 'lane-indent-'))
  try {
    mkdirSync(join(dir, 'lib/publish/lane/jobs'), { recursive: true })
    writeFileSync(
      join(dir, 'lib/publish/lane/jobs/pypi.native.adopter.yml'),
      '  publish:\n      {{mode_name}}\n      needs: publish\n      runs-on: ubuntu-latest\n      steps:\n        - run: echo hi\n',
    )
    for (const environments of [false, true]) {
      const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi:native'], environments, root: dir }))
      const job = doc.jobs['publish-pypi-native']
      assert.equal(job.needs, 'publish')
      // pypi DECLARES `pypi` as its trusted-publisher environment, so the block
      // renders either way: the token exchange sends the job's environment, and
      // a job with none fails against a registration that has one.
      assert.equal(job.environment.name, "${{ inputs.mode == 'dry-run' && 'dry-run' || 'pypi' }}")
      // npm declares none, so the switch still decides for it.
      assert.equal(doc.jobs.publish.environment, environments ? doc.jobs.publish.environment : undefined)
      if (environments) assert.ok(doc.jobs.publish.environment)
      else assert.equal(doc.jobs.publish.name, "${{ inputs.mode == 'dry-run' && 'dry-run' || 'npm' }}")
    }
    assert.match(readFileSync(join(dir, 'lib/publish/lane/jobs/pypi.native.adopter.yml'), 'utf8'), /\{\{mode_name\}\}/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an environments map names the gate after the tree\'s own registration', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(
    renderPublishLane({
      flavor: 'adopter',
      publishers: ['npm', 'pypi', 'crates'],
      environments: { crates: 'crates-io' },
    }),
  )
  assert.equal(doc.jobs.publish.environment.name, "${{ inputs.mode == 'dry-run' && 'dry-run' || 'npm' }}")
  assert.equal(doc.jobs['publish-crates'].environment.name, "${{ inputs.mode == 'dry-run' && 'dry-run' || 'crates-io' }}")
  assert.equal(doc.jobs['publish-pypi'].environment.name, "${{ inputs.mode == 'dry-run' && 'dry-run' || 'pypi' }}")
})

// A tree-owned fragment for the qualified distribution: `pypi:native` builds
// its own wheels, so it ships its own job (and its own artifact name).
function nativeRoot(name = 'native-wheels-${{ matrix.os }}') {
  const dir = mkdtempSync(join(tmpdir(), 'ff-native-'))
  mkdirSync(join(dir, 'lib', 'publish', 'lane', 'jobs'), { recursive: true })
  writeFileSync(
    join(dir, 'lib', 'publish', 'lane', 'jobs', 'pypi.native.adopter.yml'),
    readFileSync(join(ROOT, 'lib', 'publish', 'lane', 'jobs', 'pypi.adopter.yml'), 'utf8').replace('name: dist', `name: ${name}`),
  )
  return dir
}

test('a job that runs the installed tool installs it first', () => {
  const yaml = require('js-yaml')
  const root = nativeRoot()
  const doc = yaml.load(
    renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native', 'crates'], environments: true, root }),
  )
  rmSync(root, { recursive: true, force: true })
  const ran = []
  for (const [id, job] of Object.entries(doc.jobs)) {
    const steps = job.steps || []
    if (!steps.some((s) => /npx --no-install coreforge/.test(s.run || ''))) continue
    ran.push(id)
    assert.ok(
      steps.some((s) => /npm (?:ci|install)\b/.test(s.run || '')),
      `${id}: runs \`npx --no-install coreforge\` with no install in the job - the proof reds after the publish landed`,
    )
  }
  // `publish` joined the list with the pre-publish pack gate: the npm job now
  // calls the ladder before the upload, so it needs the tool installed too.
  assert.deepEqual(ran.sort(), ['publish', 'publish-crates', 'publish-pypi', 'publish-pypi-native', 'release', 'verify'])
})

test('the release waits for every publisher that uploads an artifact', () => {
  const yaml = require('js-yaml')
  const root = nativeRoot()
  const doc = yaml.load(
    renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native', 'crates'], tagTrigger: true, root }),
  )
  rmSync(root, { recursive: true, force: true })
  const uploaders = Object.entries(doc.jobs)
    .filter(([, job]) => (job.steps || []).some((s) => /^actions\/upload-artifact@/.test(s.uses || '')))
    .map(([id]) => id)
  // `needs: publish` alone cut the release as soon as npm finished, while the
  // wheels and the crate were still building - the release page then attached
  // only what had been uploaded by then, which is not what the cut shipped.
  assert.deepEqual(uploaders.sort(), ['publish', 'publish-crates', 'publish-pypi', 'publish-pypi-native'])
  assert.deepEqual([].concat(doc.jobs.release.needs).sort(), uploaders.sort())
  // verify judges the release, so it waits for it (and transitively for them)
  assert.deepEqual([].concat(doc.jobs.verify.needs).sort(), ['publish', 'release'])
})

test('an npm-only lane still waits on the one job it has', () => {
  const yaml = require('js-yaml')
  const doc = yaml.load(renderPublishLane({ flavor: 'adopter', publishers: ['npm'] }))
  assert.deepEqual(doc.jobs.release.needs, ['publish'])
})

test('the verify leg looks for the tarball npm actually packs', () => {
  const lane = renderPublishLane({ flavor: 'adopter', publishers: ['npm'] })
  // @acme/widget packs as acme-widget-1.2.3.tgz, and the release attaches that
  // basename - a verify leg that asks for "$NAME-$V.tgz" reds on the first cut
  // of every scoped package, which is the name the template tells adopters to use.
  assert.match(lane, /ASSET="\$\{NAME#@\}"/)
  assert.match(lane, /--asset "\$ASSET"/)
  assert.doesNotMatch(lane, /--asset "\$NAME-\$V\.tgz"/)
})

test('publish declare --check refuses a lane the renderer would not produce', () => {
  const fsx = require('node:fs')
  const osx = require('node:os')
  const pathx = require('node:path')
  const { spawnSync } = require('node:child_process')
  const { renderPublishLane: render } = require('../lib/publish/render.cjs')
  const root = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'coreforge-declare-check-'))
  const laneFile = pathx.join(root, '.github', 'workflows', 'publish.yml')
  const cli = pathx.join(__dirname, '..', 'bin', 'coreforge.mjs')
  try {
    fsx.mkdirSync(pathx.dirname(laneFile), { recursive: true })
    fsx.writeFileSync(pathx.join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }))
    fsx.writeFileSync(pathx.join(root, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], refuseZero: false },\n}\n")
    fsx.writeFileSync(laneFile, render({ flavor: 'adopter', publishers: ['npm'] }))
    const pass = spawnSync(process.execPath, [cli, 'publish', 'declare', '--check', root], { encoding: 'utf8' })
    assert.equal(pass.status, 0, `${pass.stdout}${pass.stderr}`)
    assert.match(pass.stdout, /PASS/)
    // a hand edit is drift, and drift in the lane is what actually publishes
    fsx.appendFileSync(laneFile, '\n# hand-edited\n')
    const fail = spawnSync(process.execPath, [cli, 'publish', 'declare', '--check', root], { encoding: 'utf8' })
    assert.equal(fail.status, 1, `${fail.stdout}${fail.stderr}`)
    assert.match(fail.stderr, /first difference at line/)
    assert.match(fail.stderr, /hand-edited/)
  } finally {
    fsx.rmSync(root, { recursive: true, force: true })
  }
})

test('release.binProbe: false declares the opt-out the lane cannot be hand-edited into', () => {
  // The lane is generated and `publish declare --check` refuses a hand edit, so
  // an adopter whose CLI answers no `--version` (mycelium 0.3.0) needs a knob,
  // not a flag they add themselves.
  const withFlag = renderPublishLane({ flavor: 'adopter', publishers: ['npm'], binProbe: false })
  assert.match(withFlag, /verify-release --npm --version "\$V" --allow auto --no-bin-probe/)
  const without = renderPublishLane({ flavor: 'adopter', publishers: ['npm'] })
  assert.ok(!without.includes('--no-bin-probe'), 'the default lane must not opt out')

  // laneFor reads it from the release line, so declare --check compares the
  // lane the tree's own config asks for.
  const dir = mkdtempSync(join(tmpdir(), 'ff-binprobe-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }))
  writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], binProbe: false },\n}\n")
  assert.match(laneFor(dir), /--no-bin-probe/)
  writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], binProbe: 'no' },\n}\n")
  assert.throws(() => laneFor(dir), /release\.binProbe must be true or false - got 'no'/)
  rmSync(dir, { recursive: true, force: true })
})

test('declare writes the lane laneFor renders - two readers of one config, one answer', () => {
  // They diverged: `laneFor` (the --check reader) learned the binProbe knob and
  // `applyPublishers` (the write path) did not, so `publish declare` wrote a
  // lane that `publish declare --check` then refused. Any knob added to one
  // reader has to reach the other, and this is the test that says so.
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'ff-declare-roundtrip-'))
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }))
  writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], binProbe: false, tagTrigger: true },\n}\n")
  applyPublishers(dir, ['npm'])
  const onDisk = readFileSync(join(dir, '.github', 'workflows', 'publish.yml'), 'utf8')
  assert.equal(onDisk, laneFor(dir))
  assert.match(onDisk, /--no-bin-probe/)
  assert.match(onDisk, /tags: \['v\*'\]/)
  rmSync(dir, { recursive: true, force: true })
})

test('two publishers cannot upload one artifact name - the run refuses it with a 409', () => {
  // upload-artifact is unique per workflow run, and the release attaches what
  // the uploaders left behind. A tree-owned pypi:native fragment that copied
  // `dist` from the shell's composed cleanly and then died mid-cut, after npm
  // had already published.
  const dir = mkdtempSync(join(tmpdir(), 'ff-dupe-artifact-'))
  try {
    mkdirSync(join(dir, 'lib', 'publish', 'lane', 'jobs'), { recursive: true })
    writeFileSync(
      join(dir, 'lib', 'publish', 'lane', 'jobs', 'pypi.native.adopter.yml'),
      readFileSync(join(ROOT, 'lib', 'publish', 'lane', 'jobs', 'pypi.adopter.yml'), 'utf8'),
    )
    assert.throws(
      () => renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native'], root: dir }),
      /publish-pypi-native: uploads an artifact named "dist", which publish-pypi already uploads/,
    )
    // A name of its own composes, and the lane still parses.
    writeFileSync(
      join(dir, 'lib', 'publish', 'lane', 'jobs', 'pypi.native.adopter.yml'),
      readFileSync(join(ROOT, 'lib', 'publish', 'lane', 'jobs', 'pypi.adopter.yml'), 'utf8').replace(
        'name: dist',
        'name: native-wheels-${{ matrix.os }}',
      ),
    )
    const lane = renderPublishLane({ flavor: 'adopter', publishers: ['npm', 'pypi', 'pypi:native'], root: dir })
    assert.match(lane, /name: native-wheels-\$\{\{ matrix\.os \}\}/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a release object a formatter wrapped is still read, written, and rendered', () => {
  // Reading the release line by regex answered "no publishers" about a tree
  // that declares three: check-release-lane went quiet and `declare` refused
  // with the wrong reason. The object is read by its braces now.
  const { applyPublishers, releaseObject } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'ff-multiline-release-'))
  try {
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }))
    writeFileSync(
      join(dir, 'site.config.js'),
      "export default {\n  name: 'x',\n  release: {\n    publishers: ['npm'],\n    refuseZero: false,\n  },\n  url: 'https://x.example',\n}\n",
    )
    assert.equal(releaseObject(readFileSync(join(dir, 'site.config.js'), 'utf8')).text, "{ publishers: ['npm'], refuseZero: false, }")
    assert.equal(applyPublishers(dir, ['npm', 'pypi'], false), true)
    const after = readFileSync(join(dir, 'site.config.js'), 'utf8')
    // written back in place: the key, the indent, and the trailing comma stay
    assert.match(after, /^ {2}release: \{ publishers: \['npm', 'pypi'\], refuseZero: false, \},$/m)
    assert.match(after, /^ {2}url: 'https:\/\/x\.example',$/m)
    assert.match(laneFor(dir), /^ {2}publish-pypi:$/m)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('declare writes the shell flavor in the shell tree - one flavor reader, two callers', () => {
  // `declare` hardcoded the adopter flavor while `--check` auto-detected, so
  // running it in this repo replaced the curated lane with the stamped one and
  // every later `--check` failed. This test is the shell's own lane, twice.
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'ff-flavor-'))
  try {
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'coreforge', version: '1.0.0' }))
    writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], refuseZero: false },\n}\n")
    applyPublishers(dir, ['npm'], false)
    const written = readFileSync(join(dir, '.github', 'workflows', 'publish.yml'), 'utf8')
    assert.equal(written, renderPublishLane({ flavor: 'shell', publishers: ['npm'] }))
    assert.equal(written, laneFor(dir))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("declaring publishers preserves a tree's own refuseZero gate (never silently flips it off)", () => {
  // `publish declare` passed a hardcoded false into applyPublishers, so every
  // re-render erased a tree's 0.x refusal and the lane shipped without it.
  const { applyPublishers } = require('../lib/publish/render.cjs')
  const dir = mkdtempSync(join(tmpdir(), 'ff-refuse-zero-'))
  try {
    mkdirSync(join(dir, '.github', 'workflows'), { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }))
    writeFileSync(join(dir, 'site.config.js'), "export default {\n  release: { publishers: ['npm'], refuseZero: true },\n}\n")
    assert.equal(applyPublishers(dir, ['npm'], null), true)
    assert.match(readFileSync(join(dir, 'site.config.js'), 'utf8'), /refuseZero: true/)
    assert.match(readFileSync(join(dir, '.github', 'workflows', 'publish.yml'), 'utf8'), /0\.\*\) echo "publish gate: refusing/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a docker publisher composes a second job that builds in a dry-run and pushes only outside one', () => {
  // Docker Hub is the one connector with a stored credential, so the job that
  // logs in, pushes and proves is the one that must never run in a dry-run -
  // and the build must, or a dry-run proves nothing.
  const yaml = require('js-yaml')
  for (const flavor of ['adopter', 'shell']) {
    const doc = yaml.load(renderPublishLane({ flavor, publishers: ['npm', 'docker'] }))
    const job = doc.jobs['publish-docker']
    assert.ok(job, `${flavor}: no publish-docker job`)
    assert.deepEqual(doc.jobs.release.needs, ['publish', 'publish-docker'], `${flavor}: release must wait for both`)
    const named = (re) => job.steps.find((s) => re.test(s.run || ''))
    for (const [label, re] of [
      ['login', /docker login/],
      ['push', /docker push/],
      ['proof', /verify-release(\.cjs)? --docker/],
    ]) {
      const step = named(re)
      assert.ok(step, `${flavor}: no ${label} step`)
      assert.match(String(step.if || ''), /inputs\.mode != 'dry-run'/, `${flavor}: the ${label} step can run in a dry-run`)
    }
    const build = named(/docker build /)
    assert.ok(build, `${flavor}: no build step`)
    assert.equal(build.if, undefined, `${flavor}: the build must run in a dry-run too`)
    const upload = job.steps.find((s) => /^actions\/upload-artifact@/.test(s.uses || ''))
    assert.ok(upload, `${flavor}: the digest artifact is missing`)
    assert.equal(upload.with.name, 'image-digest')
    assert.match(String(upload.if || ''), /dry-run/, `${flavor}: a dry-run has no digest file to upload`)
  }
})

// A re-cut is a normal thing to do: a verify leg reds after a good publish, the
// tree is fixed, the tag is pushed again. The registry already has the version,
// and the publish step must read that as done rather than red the run - but it
// has to read it from the registry's own state, because npm says the same
// sentence for a tombstone (a version that existed once and can never be
// published again). tests/publish-registry-state.test.cjs runs the step against
// a scripted registry and proves all three verdicts.
test('a publish over a version the registry already has is the registry answering, not a failure', () => {
  const lane = renderPublishLane({ flavor: 'adopter', publishers: ['npm'], root: null })
  assert.match(lane, /if \[ "\$STATE" = published \]; then\s*\n\s*echo "\$NAME@\$LOCAL already on the registry -- skipping publish"/)
  assert.match(lane, /npm view \$\{spec\} --json/)
})
