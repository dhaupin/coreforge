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

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))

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
const NEEDS_MANIFEST = { npm: 'package.json', pypi: 'pyproject.toml', crates: 'Cargo.toml' }
function declaredPublishers() {
  try {
    const cfg = fs.readFileSync(path.join(ROOT, 'site.config.js'), 'utf8')
    const line = (cfg.match(/^ {2}release: \{[^\n]*\},$/m) || [])[0]
    const m = line && line.match(/publishers: \[([^\]]*)\]/)
    return m ? m[1].replace(/['\s]/g, '').split(',').filter(Boolean) : []
  } catch {
    return []
  }
}
for (const entry of declaredPublishers()) {
  const registry = entry.split(':')[0]
  const manifest = NEEDS_MANIFEST[registry]
  if (!manifest) continue
  // A tree-owned distribution (pypi:native) builds from its own project and
  // ships its own fragment; only the root-level publishers are checked here.
  if (entry.includes(':') || registry !== entry) continue
  if (!fs.existsSync(path.join(ROOT, manifest))) {
    problems.push(
      `site.config.js: release declares the "${entry}" publisher but the tree has no ${manifest} - ` +
        `the ${entry} job reads it at cut time, which fails after another registry already published`,
    )
  }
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
  if (!/--npm\b/.test(verRuns)) problems.push(`${rel}: verify job has no npm ladder (--npm)`)
  if (!/--gh\b/.test(verRuns)) problems.push(`${rel}: verify job has no GH-release ladder (--gh)`)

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
    } catch {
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
  const CONNECTORS = path.join(ROOT, 'lib', 'publish', 'index.cjs')
  if (fs.existsSync(CONNECTORS)) {
    const connectors = require(CONNECTORS)
    problems.push(...connectors.problems(ROOT))
    problems.push(...connectors.coverage([...byRegistry.keys()]))
  }
}

if (problems.length) {
  console.error(`RELEASE LANE: FAIL (${problems.length} problem(s) across ${LANES.length} lane(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`RELEASE LANE: PASS (${LANES.length} lanes: publish packs, release attaches, verify judges both ladders)`)
