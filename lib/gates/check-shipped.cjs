#!/usr/bin/env node
'use strict'

// check-shipped - poststruct audits the tree that actually shipped.
//
// Every gate in this directory reads source. This one reads the bytes the
// build produced: the head tags, the canonical, the sitemap, the JSON-LD, the
// one-h1 rule, the skip link. It is the difference between "the component
// says it emits an og:image" and "the page has one".
//
// Resolution follows the family wrapper convention (lib/lint-packs.cjs): the
// repo's own install first, then PATH, then a sibling poststruct checkout.
// Nothing is downloaded here. A missing tool with a built tree is a note, not
// a failure - adoption is opt-in, the same posture as the crashtest and
// eyestruct CI slots - EXCEPT when this repo declares poststruct as a
// dependency, because then a missing install is a broken install.
//
// Findings are poststruct's own: exit 1 is a refusal, always.

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const os = require('node:os')

const { flag, rejectUnknown } = require('../gate-flags.cjs')
rejectUnknown(['--root', '--dist', '--max-warnings'])
// The tree under audit is --root; the tool lives with the gate, so a fixture
// tree can be audited with this repo's own install.
const TOOL_ROOT = path.resolve(__dirname, '..', '..')
const ROOT = path.resolve(flag('--root') || TOOL_ROOT)
// --dist is relative to --root (absolute works too), so a tree whose output an
// external generator owns can be audited where it actually ships.
const DIST_FLAG = flag('--dist')
const DIST = path.resolve(ROOT, DIST_FLAG || path.join('web', 'dist'))
const show = (p) => {
  const rel = path.relative(ROOT, p)
  return rel && !rel.startsWith('..') ? rel : p
}

const fail = (msg) => { console.error(`SHIPPED: FAIL (${msg})`); process.exit(1) }

if (!fs.existsSync(DIST)) {
  // See check-head: an explicit --dist that is not there graded nothing, so it
  // fails; only the derived default may skip before a build.
  if (DIST_FLAG) fail(`--dist ${DIST} does not exist - name the directory the build wrote`)
  console.log(`SHIPPED: SKIP (no ${show(DIST)} - run the build first)`)
  process.exit(0)
}

function resolveTool() {
  // The audited tree's own install first, then the tool's. A site installs
  // poststruct as its own devDependency; a devDependency of a dependency (this
  // gate's package) is never installed, so looking only at TOOL_ROOT made the
  // documented fix in the refusal message ("npm install") impossible to satisfy.
  const siteLocal = path.join(ROOT, 'node_modules', '.bin', 'poststruct')
  if (fs.existsSync(siteLocal)) return [siteLocal]
  const local = path.join(TOOL_ROOT, 'node_modules', '.bin', 'poststruct')
  if (fs.existsSync(local)) return [local]
  const which = spawnSync('which', ['poststruct'], { encoding: 'utf8' })
  if (which.status === 0) return [which.stdout.trim()]
  const sibling = path.resolve(TOOL_ROOT, '..', 'poststruct', 'bin', 'cli.mjs')
  if (fs.existsSync(sibling)) return [process.execPath, sibling]
  return null
}

const readPin = (file) => {
  try {
    return (JSON.parse(fs.readFileSync(file, 'utf8')).devDependencies || {}).poststruct
  } catch {
    return undefined
  }
}
const tool = resolveTool()
// The declaration that matters is the SITE's: the shell carries its own pin in
// devDependencies, and npm ships that field inside the published package, so
// reading the shell's copy made every fresh site "declared but not installed"
// and failed its first build. A site that declares the audit and has not
// installed it is still broken, and still fails.
const declared = readPin(path.join(ROOT, 'package.json'))
const shellPin = readPin(path.join(TOOL_ROOT, 'package.json'))
if (!tool) {
  if (declared) fail(`poststruct ${declared} is declared in this site's package.json but not installed - npm install`)
  console.log(`SHIPPED: SKIP (this site does not declare poststruct - npm i -D poststruct@${shellPin || '1'} to audit the baked tree)`)
  process.exit(0)
}

const [cmd, ...pre] = tool

// The prose pack (poststruct 1.4.0) is the family's default voice: no emoji,
// no AI cliches, no caps shout, no straight double quotes, a filler ledger.
// It arms itself the moment the resolved poststruct ships it - the pin bump is
// the switch, so this gate needs no edit then. Until then the audit runs with
// core rules only (dashes, lorem, whitespace, leaked markup), which is the
// physics half, and the pack's taste half is skipped with a printed note.
function toolPackageDir() {
  const bin = cmd.endsWith('poststruct') ? cmd : path.resolve(TOOL_ROOT, '..', 'poststruct')
  // `cmd` is usually node_modules/.bin/poststruct, a symlink into the package.
  // Resolving the link is the difference between reading the package root and
  // reading node_modules itself, where no pack has ever lived.
  try {
    return path.resolve(fs.realpathSync(bin), '..', '..')
  } catch {
    return path.resolve(bin, '..', '..')
  }
}
const packDir = path.join(toolPackageDir(), 'packs', 'public', 'prose')
// The budget is the voice half's gate: the pack ships its taste rules at warn
// so a first run reports a backlog instead of refusing the build, and this
// repo has none, so the default is zero. Two trees are not this repo. One
// disagrees with a rule: it demotes that rule in poststruct.config.json
// (merged below), because raising the budget would hide every other rule too.
// The other agrees with the rules and has a backlog: demoting would hide the
// next finding, so it declares its ratchet once - `maxWarnings` in the same
// config - and this leg and the tree's own `poststruct audit` read one number
// instead of the tree ordering its gates around this one (issue #206). The
// flag stays the override, and a tree with no config keeps zero.
const config = repoConfig()
if (config.maxWarnings !== undefined && !(Number.isInteger(config.maxWarnings) && config.maxWarnings >= 0)) {
  fail(`poststruct.config.json maxWarnings must be a non-negative integer (got ${JSON.stringify(config.maxWarnings)})`)
}
const budgetFlag = flag('--max-warnings')
const budget = budgetFlag !== null ? budgetFlag : String(config.maxWarnings ?? 0)
const budgetNote = budgetFlag !== null ? '' : config.maxWarnings !== undefined ? ', from poststruct.config.json' : ''
const toolVersion = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(toolPackageDir(), 'package.json'), 'utf8')).version
  } catch {
    return '0.0.0'
  }
})()
// --max-warnings landed in poststruct 1.5.0, and an older CLI would read the
// budget as the audit directory: the flag rides only when the tool has it.
const hasBudget = (() => {
  const [major, minor] = toolVersion.split('.').map(Number)
  return major > 1 || (major === 1 && minor >= 5)
})()
let cwd = ROOT
let args = [...pre, 'audit', DIST, ...(hasBudget ? ['--max-warnings', budget] : [])]
let armed = false
// A repo-level config keeps its checks map, language profile, and scope: the
// gate adds the family voice pack to what the tree already declared instead of
// replacing it, so `checks: { 'prose/filler-word': 'off' }` still works.
function repoConfig() {
  const file = path.join(ROOT, 'poststruct.config.json')
  if (!fs.existsSync(file)) return {}
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    fail(`poststruct.config.json is not valid JSON (${e.message})`)
  }
}
if (fs.existsSync(packDir)) {
  // poststruct reads its config from the cwd, so the pack is armed from a
  // throwaway directory and the audit target stays absolute: the repo root is
  // never written by a gate.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-shipped-'))
  // A site may list the prose pack in its own poststruct.config.json - the
  // stamped lane used to write exactly that file. Arming it twice is a
  // collision poststruct refuses by name ("pack name \"prose\" collides"), so
  // the composition is a set: the gate's default first, the site's extras
  // after, one entry per resolved path.
  const packs = [
    ...new Set([packDir, ...(Array.isArray(config.packs) ? config.packs.map((p) => path.resolve(ROOT, p)) : [])]),
  ]
  fs.writeFileSync(path.join(tmp, 'poststruct.config.json'), JSON.stringify({ ...config, packs }, null, 2) + '\n')
  cwd = tmp
  armed = true
}

const res = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
if (armed) console.log(`SHIPPED: prose pack armed from ${path.relative(ROOT, packDir) || packDir}${hasBudget ? ` (max-warnings ${budget}${budgetNote})` : ''}`)
else console.log('SHIPPED: prose pack not in the installed poststruct (arms at 1.4.0) - core rules only')
process.stdout.write(res.stdout || '')
process.stderr.write(res.stderr || '')
if (res.error) fail(`could not run poststruct (${res.error.message})`)
if (res.status !== 0) fail('poststruct refused the baked tree')
console.log('SHIPPED: PASS (poststruct audited the baked tree)')
