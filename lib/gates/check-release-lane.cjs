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

const LANES = [
  '.github/workflows/publish.yml',
  'templates/adopter/.github/workflows/publish.yml',
]

const problems = []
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
}

if (problems.length) {
  console.error(`RELEASE LANE: FAIL (${problems.length} problem(s) across ${LANES.length} lane(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`RELEASE LANE: PASS (${LANES.length} lanes: publish packs, release attaches, verify judges both ladders)`)
