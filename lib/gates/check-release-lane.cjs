#!/usr/bin/env node
'use strict'

// check-release-lane - the release ladder exists twice by design: the shell's
// own workflow and the copy `coreforge create` stamps into every site. They
// differ in how the verify leg is invoked (in-repo scripts vs the installed
// tool), not in what the lane guarantees, so this gate holds both to one shape.
//
// It exists because the v1.2.0 cut proved the drift: the shell lane stopped
// polling the registry for the tarball and the template copy kept polling,
// because nothing compared them. The lane is hand-copied, so the guard is a
// comparison, not a generator.
//
// The shape, per lane:
//   publish  - npm publish, then pack the bytes it published and upload them
//              as an artifact (so nothing later needs to poll the registry)
//   release  - download that artifact and attach it to the GH release, with
//              no sleep/retry loop against the registry
//   verify   - both ladders: --npm and --gh

const fs = require('node:fs')
const path = require('node:path')
const yaml = require('js-yaml')
const { resolveRoot } = require('../root.cjs')

// The tree this gate grades is the ADOPTER's, and `__dirname/../..` is only the
// adopter's root in a checkout: installed, it is `node_modules/coreforge`, so
// every adopter that ran this gate directly was told its own publish.yml was
// missing. resolveRoot() walks up to the nearest site.config.js outside
// node_modules - the rule every sibling gate already follows.
const ROOT = resolveRoot()

// The shell keeps two copies (its own lane and the one `create` stamps); a
// stamped site has one. Requiring the template copy everywhere failed every
// adopter on a gate about a file only the shell ships.
function isShell() {
  if (fs.existsSync(path.join(ROOT, 'templates', 'adopter', '.github', 'workflows', 'publish.yml'))) return true
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).name === 'coreforge'
  } catch {
    return false
  }
}

const LANES = [
  '.github/workflows/publish.yml',
  ...(isShell() ? ['templates/adopter/.github/workflows/publish.yml'] : []),
]

const problems = []

// A declared registry is a promise the lane keeps at cut time: the pypi job
// reads pyproject.toml for the name and version, the crates job asks cargo
// metadata, the npm job reads package.json. Declaring one without its manifest
// reds AFTER another publisher has already shipped, so it is refused here.
const { declaredRelease, missingManifests } = require(path.join(__dirname, '..', 'publish', 'render.cjs'))
// The connectors are the registry of what a lane may read: a stored credential
// is legal only when the connector that needs it declares it by name.
const registry = require(path.join(__dirname, '..', 'publish', 'index.cjs'))
// Read through the renderer's own reader, which knows both declaration
// surfaces: the site's `release:` block and the a la carte release.config.json.
// A reader that knew only the site went quiet in exactly the trees the file
// exists for, so a product repo's docker/pypi/crates declaration was never
// checked against its manifests.
let release = null
let declarationError = ''
try {
  release = declaredRelease(ROOT)
} catch (e) {
  declarationError = e.message
}
const declared = (release && release.publishers) || []
// A tree with a lane and no declaration is a hand-written lane: it was stamped
// before the lane was rendered from the release line, so it cannot be judged
// against the rendered shape. Say that, instead of only naming the two steps it
// is missing - the fix is one `publish:` block, not two hand-edits.
const declarationFile = fs.existsSync(path.join(ROOT, 'release.config.json')) ? 'release.config.json' : 'site.config.js'
const noDeclaration =
  declared.length === 0
    ? ` - and ${declarationFile} declares no publishers, so this lane is hand-written; add a \`publish:\` block and run \`coreforge publish declare\``
    : ''
if (declarationError) problems.push(`${declarationFile}: ${declarationError}`)
for (const { publisher, manifest } of missingManifests(ROOT, declared)) {
  problems.push(
    `${declarationFile}: release declares the "${publisher}" publisher but the tree has no ${manifest} - ` +
      `the ${publisher} job reads it at cut time, which fails after another registry already published`,
  )
}
for (const rel of LANES) {
  const file = path.join(ROOT, rel)
  if (!fs.existsSync(file)) {
    problems.push(`${rel}: missing`)
    continue
  }
  let doc
  try {
    doc = yaml.load(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    problems.push(`${rel}: not valid YAML (${e.message})`)
    continue
  }
  const jobs = (doc && doc.jobs) || {}
  for (const job of ['publish', 'release', 'verify']) {
    if (!jobs[job]) problems.push(`${rel}: job "${job}" is missing`)
  }
  const steps = (job) => (jobs[job] && jobs[job].steps) || []
  const runs = (job) => steps(job).map((s) => s.run || '').join('\n')
  const uses = (job) => steps(job).map((s) => s.uses || '').filter(Boolean)
  const pinned = (refs, action) => refs.some((u) => new RegExp(`^${action}@[0-9a-f]{40}$`).test(u))

  const pubRuns = runs('publish')
  if (!/npm publish/.test(pubRuns)) problems.push(`${rel}: publish job has no npm publish`)
  if (!/npm pack --pack-destination\s+"?\$RUNNER_TEMP\/ship"?/.test(pubRuns)) {
    problems.push(`${rel}: publish job must pack the tarball it published (npm pack --pack-destination "$RUNNER_TEMP/ship")`)
  }
  if (!pinned(uses('publish'), 'actions/upload-artifact')) {
    problems.push(`${rel}: publish job must upload the packed tarball (actions/upload-artifact, SHA-pinned)`)
  }

  const relRuns = runs('release')
  if (!/gh release upload/.test(relRuns)) problems.push(`${rel}: release job has no gh release upload`)
  if (/sleep\s+[0-9]/.test(relRuns) || /seq 1 [0-9]/.test(relRuns)) {
    problems.push(`${rel}: release job must not poll the registry - attach the artifact the publish job packed`)
  }
  if (!pinned(uses('release'), 'actions/download-artifact')) {
    problems.push(`${rel}: release job must download the packed tarball (actions/download-artifact, SHA-pinned)`)
  }

  const verRuns = runs('verify')
  if (!/--npm\b/.test(verRuns)) problems.push(`${rel}: verify job has no npm ladder (--npm)${noDeclaration}`)
  if (!/--gh\b/.test(verRuns)) problems.push(`${rel}: verify job has no GH-release ladder (--gh)${noDeclaration}`)

  // `npx --no-install coreforge` runs the tree's OWN devDependency. With no
  // install in the job it exits "canceled due to missing packages" - and the
  // pypi/crates proofs run AFTER their publish landed, so the cut ships and
  // then reds, which is the one order nobody wants. The install rides the job.
  for (const [name, job] of Object.entries(jobs)) {
    const jobSteps = (job && job.steps) || []
    const runsTool = jobSteps.some((s) => /npx\s+--no-install\s+coreforge/.test(s.run || ''))
    const installs = jobSteps.some((s) => /npm (?:ci|install)\b/.test(s.run || ''))
    if (runsTool && !installs) {
      problems.push(`${rel}: job "${name}" runs the installed tool (npx --no-install coreforge) but never installs it - add npm ci/install to that job`)
    }
  }

  // A job that uploads an artifact is a job that ships something, and the
  // release attaches whatever has been uploaded by the time it runs. So the
  // release must wait for every uploader: `needs: publish` alone cut the
  // release as soon as npm finished, while the wheels and the crate were still
  // building, and the release page then carried only what had landed by then.
  // The verify leg judges what GitHub serves, so it must run after the release
  // object exists. `needs: [publish]` alone let verify race release and red a
  // cut that landed (the packstruct 1.1.0 first run).
  const verifyNeeds = [].concat((jobs.verify && jobs.verify.needs) || [])
  if (jobs.release && !verifyNeeds.includes('release')) {
    problems.push(`${rel}: verify must wait for release (needs: ${JSON.stringify(verifyNeeds)}) - the --gh ladder reads the release object`)
  }

  // An artifact name is unique per workflow run (upload-artifact answers a
  // duplicate with a 409), and the release attaches what the uploaders left
  // behind. Two publishers under one name composed cleanly and then died
  // mid-cut, so the shape check refuses it here as well as in the renderer.
  const artifactNames = new Map()
  for (const [id, job] of Object.entries(jobs)) {
    for (const step of (job && job.steps) || []) {
      if (!/^actions\/upload-artifact@/.test(step.uses || '')) continue
      const name = step.with && step.with.name
      if (typeof name !== 'string') continue
      if (artifactNames.has(name)) {
        problems.push(
          `${rel}: jobs "${artifactNames.get(name)}" and "${id}" both upload an artifact named "${name}" - ` +
            'one workflow run cannot hold two artifacts under one name (give the second job its own name)',
        )
      } else {
        artifactNames.set(name, id)
      }
    }
  }

  // A lane that reads a secret is a lane with a stored credential, and the
  // shell permits exactly the ones a connector declares by name (Docker Hub is
  // the only one today: it has no OIDC trusted publishing). A credential nobody
  // declared is a credential nobody rotates, and a lane that reads one fails at
  // the cut with a 401 rather than at the review that could have said no.
  const declaredSecrets = new Set(
    registry.all().flatMap((d) => (d.credentials && d.credentials.names) || []),
  )
  // A namespace is not a credential - `vars.DOCKERHUB_ORG` is public config,
  // and the lane reads it beside the secrets. Declared the same way, so a typo
  // is refused here instead of resolving to an empty string at cut time.
  const declaredVars = new Set(
    registry.all().flatMap((d) => (d.credentials && d.credentials.vars) || []),
  )
  for (const [name, job] of Object.entries(jobs)) {
    for (const step of (job && job.steps) || []) {
      const text = `${step.run || ''}\n${JSON.stringify(step.env || {})}`
      for (const m of text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)) {
        if (!declaredSecrets.has(m[1])) {
          problems.push(
            `${rel}: job "${name}" reads secrets.${m[1]}, which no connector declares - ` +
              'the lane publishes with OIDC; a stored credential is declared by the connector that needs it (lib/publish/<id>.cjs credentials.names)',
          )
        }
      }
      for (const m of text.matchAll(/vars\.([A-Za-z0-9_]+)/g)) {
        if (!declaredVars.has(m[1])) {
          problems.push(
            `${rel}: job "${name}" reads vars.${m[1]}, which no connector declares - ` +
              'a lane variable is declared by the connector that reads it (lib/publish/<id>.cjs credentials.vars)',
          )
        }
      }
    }
  }

  const uploaders = Object.entries(jobs)
    .filter(([, job]) => ((job && job.steps) || []).some((s) => /^actions\/upload-artifact@/.test(s.uses || '')))
    .map(([id]) => id)
  const waited = [].concat((jobs.release && jobs.release.needs) || [])
  const unwaited = uploaders.filter((id) => id !== 'release' && !waited.includes(id))
  if (unwaited.length) {
    problems.push(
      `${rel}: release must wait for every job that uploads an artifact (not in needs: ${unwaited.join(', ')}) - ` +
        'a job publishes and uploads, so a release that needs only npm attaches a partial release page',
    )
  }
}

// One publisher, one mirror.
//
// The shape check above proves each lane is sound. These rules prove there is
// only one of each role, and that the roles do not bleed: `publish.yml` is the
// only file that publishes to a registry, `release.yml` mirrors what it
// shipped (labs/prd-multi-registry-release-lanes.md). mycelium carried both -
// the stamped npm lane (dormant on dispatch) and a hand-written release.yml
// that publishes to four registries and mints the release - so one file did two
// jobs with different failure modes, and a dispatched publish could mint a
// second release object for a version that already had one.
//
// The shape check still assumes the combined lane (publish + release + verify
// in one file), which is what the shell ships today. The connector work splits
// it into two files; when that lands, this check learns the split shape.
const REGISTRIES = [
  ['npm', /npm publish/],
  ['pypi', /gh-action-pypi-publish|twine upload/],
  ['crates.io', /cargo publish/],
  ['docker.io', /docker push/],
]
const WORKFLOWS = path.join(ROOT, '.github', 'workflows')
if (fs.existsSync(WORKFLOWS)) {
  const armed = []
  const minters = []
  const byRegistry = new Map()
  for (const name of fs.readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const file = path.join(WORKFLOWS, name)
    let doc
    try {
      doc = yaml.load(fs.readFileSync(file, 'utf8'))
    } catch (e) {
      // A workflow this gate cannot read is a workflow nothing here has
      // judged: skipping it in silence is how a broken lane stays invisible
      // until a tag.
      problems.push(`.github/workflows/${name}: not valid YAML (${e.message.split('\n')[0]}) - the release rules below cannot judge it`)
      continue
    }
    if (!doc) continue
    // YAML 1.1 reads the key `on` as the boolean true; YAML 1.2 keeps it a string.
    const on = doc.on ?? doc[true] ?? {}
    const push = Array.isArray(on.push) ? {} : on.push || {}
    if ((push.tags || []).includes('v*')) armed.push(name)
    // Steps publish two ways: a `run:` command (npm, cargo) and a `uses:` action
    // (pypa/gh-action-pypi-publish). Scanning only `run` missed every action.
    const steps = Object.values(doc.jobs || {}).flatMap((job) => job.steps || [])
    const text = steps.map((step) => `${step.run || ''}\n${step.uses || ''}`).join('\n')
    if (/gh release create|gh release upload|action-gh-release/.test(text)) minters.push(name)
    for (const [registry, re] of REGISTRIES) {
      if (!re.test(text)) continue
      if (!byRegistry.has(registry)) byRegistry.set(registry, [])
      byRegistry.get(registry).push(name)
    }
  }
  if (armed.length > 1 && minters.length > 1) {
    problems.push(`.github/workflows: ${armed.join(', ')} all fire on a version tag and ${minters.join(', ')} all mint the release - one publisher, one mirror`)
  }
  if (minters.length > 1) {
    problems.push(`.github/workflows: ${minters.join(', ')} all mint the GitHub release - one release lane per tree`)
  }
  for (const [registry, files] of byRegistry) {
    if (files.length > 1) {
      problems.push(`.github/workflows: ${files.join(', ')} all publish to ${registry} - keep one lane per registry`)
    }
    if (files.includes('release.yml')) {
      problems.push('.github/workflows/release.yml: publishes to ' + registry + ' - release.yml mirrors what publish.yml shipped; move the publish job there')
    }
  }

  // The registry has to know every registry this tree publishes to, and each
  // connector has to carry its own proof (lib/publish/index.cjs enforces both).
  // The shell keeps the connectors in lib/; an adopter runs the installed
  // package, so the registry is resolved from node_modules too - a tree that
  // publishes to a registry no connector covers is exactly what this checks.
  const CONNECTORS = [
    path.join(ROOT, 'lib', 'publish', 'index.cjs'),
    path.join(ROOT, 'node_modules', 'coreforge', 'lib', 'publish', 'index.cjs'),
  ].find((f) => fs.existsSync(f))
  if (CONNECTORS) {
    const connectors = require(CONNECTORS)
    problems.push(...connectors.problems(ROOT))
    problems.push(...connectors.coverage([...byRegistry.keys()], ROOT))
  }
}

if (problems.length) {
  console.error(`RELEASE LANE: FAIL (${problems.length} problem(s) across ${LANES.length} lane(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`RELEASE LANE: PASS (${LANES.length} lanes: publish packs, release attaches, verify judges both ladders)`)
