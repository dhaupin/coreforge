#!/usr/bin/env node
// check-lock.cjs - a manifest and its lockfile are one claim, and `npm ci`
// refuses the pair when they disagree (issue #203).
//
// `update` moves the shell's pins in `web/package.json` (prestruct, coreforge).
// Nothing in the local loop reads the lock afterwards: `npm run build` reuses
// whatever `node_modules` already holds, so the tree looks green until a clean
// install - CI, or the host's build - refuses it. poststruct shipped that way.
//
// The comparison is dependency-free on purpose: the gate rides a zero-dep tool
// tree and a stamped repo with no install step, so it reads the manifest and
// the lock as JSON rather than shelling out to npm. It understands an exact
// pin and a `^`/`~` range (the shapes the family writes); a spec it cannot
// read - a git URL, a `file:` path, `*`, `latest` - is not a claim it can
// refute, so it says so and moves on rather than pretending to pass.
//
// Exit 1 on any disagreement, naming the manifest, the package, and both sides.
// The pairs are the root package and every external app root (the shell's
// `web/`, a single `web.root`, or each `web.apps` entry); a pair the gate did
// not open is named under `skipped:` rather than passed over, so "PASS" never
// covers a manifest nobody compared (coreforge#480).

const fs = require('node:fs')
const path = require('node:path')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? path.resolve(rootFlag) : path.join(__dirname, '..', '..')

// Each app pair is <app.root>/package.json, not a hardcoded web/: a nested
// app (root 'app') keeps its own manifest and lock there, and a fleet keeps one
// per root (#477, Vant #816).
async function pairsFor() {
  let roots = ['web']
  if (fs.existsSync(path.join(ROOT, 'site.config.js'))) {
    try {
      const { loadSiteConfig } = require('../root.cjs')
      const { webRoot, webApps } = await import('../ownership.mjs')
      const site = await loadSiteConfig(ROOT)
      const apps = webApps(site)
      roots = apps.length ? apps.map((app) => app.root) : [webRoot(site)]
    } catch {
      roots = ['web']
    }
  }
  const pairs = [['package.json', 'package-lock.json']]
  for (const root of roots) {
    if (root) pairs.push([`${root}/package.json`, `${root}/package-lock.json`])
  }
  return pairs.filter((pair, i, all) => all.findIndex((p) => p[0] === pair[0] && p[1] === pair[1]) === i)
}

const readJson = (rel) => {
  const p = path.join(ROOT, rel)
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch (e) {
    return { __unreadable: e.message }
  }
}

// The version the lock resolved for a package. lockfileVersion 2 and 3 carry
// `packages["node_modules/<name>"]`; v1 carries `dependencies[<name>]`.
function lockedVersion(lock, name) {
  const entry = lock.packages?.[`node_modules/${name}`]
  if (entry && typeof entry.version === 'string') return entry.version
  const legacy = lock.dependencies?.[name]
  if (legacy && typeof legacy.version === 'string') return legacy.version
  return null
}

const parse = (v) => {
  const m = String(v).match(/^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/)
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] || '' } : null
}

const cmp = (a, b) => {
  for (const k of ['major', 'minor', 'patch']) {
    if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1
  }
  if (a.pre === b.pre) return 0
  if (!a.pre) return 1
  if (!b.pre) return -1
  return a.pre < b.pre ? -1 : 1
}

// Does `have` satisfy the manifest spec? null means "not a shape this gate
// reads" - the caller reports it as unchecked rather than passing it silently.
// A spec the gate CAN read with no lock entry is a failure, not a skip.
function satisfies(spec, have) {
  let s
  let kind
  if (/^\d+\.\d+\.\d+(?:-.+)?$/.test(spec)) {
    s = parse(spec)
    kind = 'exact'
  } else {
    const m = spec.match(/^([\^~])(\d+\.\d+\.\d+)$/)
    if (!m) return null
    s = parse(m[2])
    kind = m[1]
  }
  if (!s) return null
  const h = parse(have)
  if (!h) return false
  if (kind === 'exact') return cmp(h, s) === 0
  if (cmp(h, s) < 0) return false
  if (kind === '~') return h.major === s.major && h.minor === s.minor
  // ^: the leftmost non-zero field is fixed.
  if (s.major > 0) return h.major === s.major
  if (s.minor > 0) return h.major === 0 && h.minor === s.minor
  return h.major === 0 && h.minor === 0 && h.patch === s.patch
}

async function main() {
  const PAIRS = await pairsFor()
  const problems = []
  let checked = 0
  const unchecked = []
  // What the gate read, and what it did not. A pair it never opened used to be
  // invisible: a root `package.json` declaring a dependency with no lock beside
  // it printed "LOCK: PASS (0 pin(s) agree with their lock)", which reads as
  // agreement rather than as nothing checked (coreforge#480).
  const graded = []
  const skipped = []

  for (const [manifestRel, lockRel] of PAIRS) {
    const manifest = readJson(manifestRel)
    const lock = readJson(lockRel)
    if (manifest && !lock) {
      skipped.push(`${manifestRel} has no ${lockRel} - not graded (a package that installs another way is not this gate's claim)`)
      continue
    }
    if (lock && !manifest) {
      skipped.push(`${lockRel} has no ${manifestRel} - not graded (nothing to compare it against)`)
      continue
    }
    if (!manifest || !lock) continue
    graded.push(`${manifestRel} + ${lockRel}`)
    if (manifest.__unreadable) { problems.push(`${manifestRel}: not valid JSON (${manifest.__unreadable})`); continue }
    if (lock.__unreadable) { problems.push(`${lockRel}: not valid JSON (${lock.__unreadable})`); continue }
    // optionalDependencies are platform-scoped (npm omits them on another OS),
    // so a missing entry there is not evidence of drift.
    for (const field of ['dependencies', 'devDependencies']) {
      for (const [name, spec] of Object.entries(manifest[field] || {})) {
        const have = lockedVersion(lock, name)
        const ok = satisfies(spec, have)
        if (ok === null) { unchecked.push(`${manifestRel}: ${name}@${spec}`); continue }
        checked++
        if (ok) continue
        problems.push(have
          ? `${manifestRel}: ${name} wants ${spec}, ${lockRel} holds ${have}`
          : `${manifestRel}: ${name} wants ${spec}, ${lockRel} has no entry`)
      }
    }
  }

  if (problems.length) {
    console.error('LOCK: FAIL (the manifest and its lock disagree, so `npm ci` refuses this tree)')
    for (const p of problems) console.error(`  ${p}`)
    console.error('  fix: npm install --package-lock-only in the package directory, then commit the lock')
    process.exit(1)
  }

  const note = unchecked.length ? `; ${unchecked.length} spec(s) not read (${unchecked.slice(0, 3).join(', ')}${unchecked.length > 3 ? ', ...' : ''})` : ''
  // "0 pin(s) agree" was a green that read like a verdict on nothing; a tree with
  // no pair to open has no lock claim to refute, and says so.
  console.log(graded.length
    ? `LOCK: PASS (${checked} pin(s) agree with their lock${note})`
    : 'LOCK: PASS (nothing to grade - no manifest here has a lock beside it)')
  for (const pair of graded) console.log(`  graded: ${pair}`)
  for (const skip of skipped) console.log(`  skipped: ${skip}`)

}

main().catch((e) => {
  console.error(`LOCK: FAIL (${e.message})`)
  process.exit(1)
})
