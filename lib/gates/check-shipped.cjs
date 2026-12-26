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
const { pathToFileURL } = require('node:url')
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

if (fs.existsSync(DIST) && !fs.statSync(DIST).isDirectory()) {
  fail(`--dist ${DIST} is not a directory - name the directory the build wrote`)
}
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
// The tree may carry a JS or JSON poststruct config. poststruct itself prefers
// .js/.mjs/.json in that order, so the gate must read the same file; reading
// only JSON silently replaced a site's checks and budget with the shell
// defaults (Gistory and Vant both ship poststruct.config.js).
const CONFIG_FILES = ['poststruct.config.js', 'poststruct.config.mjs', 'poststruct.config.json']
const siteConfig = CONFIG_FILES.map((name) => path.join(ROOT, name)).find((file) => fs.existsSync(file)) || null
const configIsJson = siteConfig !== null && siteConfig.endsWith('.json')
let config = {}
if (configIsJson) {
  try {
    config = JSON.parse(fs.readFileSync(siteConfig, 'utf8'))
  } catch (e) {
    fail(`${path.basename(siteConfig)} is not valid JSON (${e.message})`)
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    fail(`${path.basename(siteConfig)} must be a JSON object (got ${JSON.stringify(config)})`)
  }
  if (config.packs !== undefined && !Array.isArray(config.packs)) {
    fail(`${path.basename(siteConfig)} packs must be an array of pack paths or names (got ${JSON.stringify(config.packs)})`)
  }
  if (Array.isArray(config.packs) && config.packs.some((p) => typeof p !== 'string' || !p.trim())) {
    fail(`${path.basename(siteConfig)} packs must name strings (got ${JSON.stringify(config.packs)})`)
  }
}
// The budget is the voice half's gate: the pack ships its taste rules at warn
// so a first run reports a backlog instead of refusing the build, and this repo
// has none, so the default is zero. A site that disagrees demotes a rule in its
// config; a site with a backlog declares `maxWarnings` once, and the gate and
// the tree's own `poststruct audit` read one number (#206). A JS config owns its
// budget too - the wrapper below leaves it in place.
if (configIsJson && config.maxWarnings !== undefined && !(Number.isInteger(config.maxWarnings) && config.maxWarnings >= 0)) {
  fail(`${path.basename(siteConfig)} maxWarnings must be a non-negative integer (got ${JSON.stringify(config.maxWarnings)})`)
}
const budgetFlag = flag('--max-warnings')
if (budgetFlag !== null && !/^\d+$/.test(budgetFlag)) {
  fail(`--max-warnings must be a non-negative integer (got ${JSON.stringify(budgetFlag)})`)
}
const budget = budgetFlag !== null
  ? budgetFlag
  : !siteConfig || configIsJson
    ? String(config.maxWarnings ?? 0)
    : null
const budgetNote = budgetFlag !== null || !configIsJson || config.maxWarnings === undefined
  ? ''
  : `, from ${path.basename(siteConfig)}`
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
let args = [...pre, 'audit', DIST, ...(hasBudget && budget !== null ? ['--max-warnings', budget] : [])]

// A pack spec is a local path when it has a path shape; a bare word or a scoped
// name is an npm package and must reach poststruct unchanged.
const isPackPath = (p) => typeof p === 'string'
  && (p.startsWith('.') || p.startsWith('/') || p.startsWith('~') || (!p.startsWith('@') && p.includes('/')))
const resolvePack = (p) => (isPackPath(p) ? path.resolve(ROOT, p) : p)
const packName = (p) => {
  try { return JSON.parse(fs.readFileSync(path.join(p, 'pack.json'), 'utf8')).name } catch { return null }
}
const sitePacks = configIsJson && Array.isArray(config.packs) ? config.packs.map(resolvePack) : []
const siteProse = sitePacks.find((p) => packName(p) === 'prose') || null

function linkRoot(tmp) {
  // The temp cwd is the config's frame (textDirs, frontmatter globs, npm pack
  // resolution). Link every top-level entry so those relative paths resolve
  // exactly as they do in the tree, without writing the tree.
  for (const name of fs.readdirSync(ROOT)) {
    if (name.startsWith('poststruct.config.')) continue
    const src = path.join(ROOT, name)
    try {
      const st = fs.statSync(src)
      fs.symlinkSync(src, path.join(tmp, name), st.isDirectory() ? 'junction' : 'file')
    } catch {}
  }
}

function jsConfigWrapper() {
  const add = fs.existsSync(packDir)
    ? `(names.has('prose') ? [] : [${JSON.stringify(packDir)}])`
    : '[]'
  return `import site from ${JSON.stringify(pathToFileURL(siteConfig).href)}
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const root = ${JSON.stringify(ROOT)}
const base = Object.prototype.hasOwnProperty.call(site, 'default') ? site.default : site
if (!base || typeof base !== 'object' || Array.isArray(base)) throw new Error('poststruct.config.js must export a config object')
if (base.maxWarnings !== undefined && (!Number.isInteger(base.maxWarnings) || base.maxWarnings < 0)) throw new Error('poststruct.config.js maxWarnings must be a non-negative integer')
if (base.packs !== undefined && !Array.isArray(base.packs)) throw new Error('poststruct.config.js packs must be an array')
if (Array.isArray(base.packs) && base.packs.some((p) => typeof p !== 'string' || !p.trim())) throw new Error('poststruct.config.js packs must name strings')
const isPath = (p) => typeof p === 'string' && (p.startsWith('.') || p.startsWith('/') || p.startsWith('~') || (!p.startsWith('@') && p.includes('/')))
const packs = (Array.isArray(base.packs) ? base.packs : []).map((p) => (isPath(p) ? resolve(root, p) : p))
const nameOf = (p) => { try { return JSON.parse(readFileSync(join(p, 'pack.json'), 'utf8')).name } catch { return null } }
const names = new Set(packs.map(nameOf))
export default { ...base, maxWarnings: Number.isInteger(base.maxWarnings) ? base.maxWarnings : 0, packs: [...new Set([...${add}, ...packs])] }
`
}

let armNote = ''
if (fs.existsSync(packDir) || (siteConfig && !configIsJson)) {
  // poststruct reads its config from the cwd, so the config/pack composition is
  // written to a throwaway directory and the audit target stays absolute: the
  // repo root is never written by a gate.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-shipped-'))
  linkRoot(tmp)
  if (siteConfig && !configIsJson) {
    // A JS config can carry functions (`scope.is404`) and comments; importing it
    // from a temp wrapper keeps all of it, while the wrapper arms the family
    // prose pack only when the site did not already name one.
    fs.writeFileSync(path.join(tmp, 'poststruct.config.mjs'), jsConfigWrapper())
    armNote = `site ${path.basename(siteConfig)} is authoritative (packs and budget read from the tree)`
  } else {
    const packs = [...new Set([...(fs.existsSync(packDir) && !siteProse ? [packDir] : []), ...sitePacks])]
    const merged = { ...config, maxWarnings: config.maxWarnings ?? 0, ...(packs.length ? { packs } : {}) }
    fs.writeFileSync(path.join(tmp, 'poststruct.config.json'), JSON.stringify(merged, null, 2) + '\n')
    if (packs.length) {
      const shown = siteProse || (fs.existsSync(packDir) ? packDir : packs[0])
      armNote = `prose pack armed from ${path.relative(ROOT, shown) || shown}${hasBudget && budget !== null ? ` (max-warnings ${budget}${budgetNote})` : ''}`
    }
  }
  cwd = tmp
}

const res = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
if (armNote) console.log(`SHIPPED: ${armNote}`)
else console.log('SHIPPED: prose pack not in the installed poststruct (arms at 1.4.0) - core rules only')
process.stdout.write(res.stdout || '')
process.stderr.write(res.stderr || '')
if (res.error) fail(`could not run poststruct (${res.error.message})`)
if (res.status !== 0) fail('poststruct refused the baked tree')
console.log('SHIPPED: PASS (poststruct audited the baked tree)')
