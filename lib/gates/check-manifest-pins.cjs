#!/usr/bin/env node
// check-manifest-pins.cjs - MANIFEST.md's engine-pin table is a receipt, so it
// must read the same versions the lanes actually install.
//
// House rule 4 says a pin bump moves the MANIFEST row in the same commit. That
// rule had no mechanism, and the table drifted from every engine it named:
// packstruct said 1.1.0 while the lane installed 1.1.4, eyestruct said 1.4.0
// while the lane installed 1.5.0, freestruct said 1.3.0 while the lane passed
// 1.5.0, and crashtest said 1.3.0 while the adopter template - the lane every
// stamped site gets - installed 1.4.0. A hand-copied number in a receipt table
// is a number that rots quietly, so this gate derives both sides from source:
// the lanes are parsed, the table is parsed, and a disagreement names file:line
// on each side.
//
// Both sides of a bump are checked, because they fail differently:
//   - table vs lane: the receipt lies about what CI runs.
//   - lane vs lane: the shell runs a different engine than the template it
//     ships, so the dogfood passes while every adopter gets another version.

const fs = require('node:fs')
const path = require('node:path')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

const ENGINES = ['prestruct', 'freestruct', 'poststruct', 'crashtest', 'eyestruct', 'packstruct']

rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? path.resolve(rootFlag) : path.join(__dirname, '..', '..')

const rel = (p) => path.relative(ROOT, p)

function workflowFiles() {
  const dirs = [path.join(ROOT, '.github', 'workflows')]
  const tpl = path.join(ROOT, 'templates')
  if (fs.existsSync(tpl)) {
    for (const name of fs.readdirSync(tpl).sort()) {
      const d = path.join(tpl, name, '.github', 'workflows')
      if (fs.existsSync(d)) dirs.push(d)
    }
  }
  const files = []
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir).sort()) {
      if (f.endsWith('.yml') || f.endsWith('.yaml')) files.push(path.join(dir, f))
    }
  }
  return files
}

// Every lane that names an engine version: an npm install of the tool, or the
// docs lane's freestruct-version input.
function lanePins() {
  const sites = new Map()
  const add = (engine, version, file, line, verb = 'installs') => {
    if (!sites.has(engine)) sites.set(engine, [])
    sites.get(engine).push({ version, file, line, verb })
  }
  for (const file of workflowFiles()) {
    const lines = fs.readFileSync(file, 'utf8').split('\n')
    lines.forEach((text, i) => {
      const install = text.match(new RegExp(`\\bnpm\\s+(?:install|i)\\b.*?\\b(${ENGINES.join('|')})@([0-9][0-9A-Za-z.+-]*)`))
      if (install) add(install[1], install[2], file, i + 1)
      const lane = text.match(/\bfreestruct-version:\s*['"]?([0-9][0-9A-Za-z.+-]*)/)
      if (lane) add('freestruct', lane[1], file, i + 1)
    })
  }
  return sites
}

// A pin can live in a manifest instead of a lane: a tool the battery cannot
// run without is a devDependency, so `npm ci` is its install and a hand-run
// gets the same version CI does. Those declarations are pins too - a receipt
// table that ignores them would read as an orphan row the day the last
// `--no-save` install left the lane. The landing has its own manifest, and the
// generated template carries the same pair, so both are read beside the root.

const MANIFEST_PIN_SOURCES = ['package.json', 'web/package.json', 'templates/adopter/package.json', 'templates/site/web/package.json']

function declaredPins() {
  const sites = new Map()
  for (const rel of MANIFEST_PIN_SOURCES) {
    const file = path.join(ROOT, rel)
    if (!fs.existsSync(file)) continue
    fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => {
      for (const engine of ENGINES) {
        // Exact only. A range (`^1.3.0`) is a floor, not a pin, and this gate
        // is about the number a lane runs - check-prestruct-pins holds the
        // range for prestruct.
        const m = text.match(new RegExp(`"${engine}"\\s*:\\s*"([0-9][0-9A-Za-z.+-]*)"`))
        if (!m) continue
        if (!sites.has(engine)) sites.set(engine, [])
        sites.get(engine).push({ version: m[1], file, line: i + 1, verb: 'declares' })
      }
    })
  }
  return sites
}

// The table's rows: | engine | `1.1.0` (npm; test.yml) | why |
function manifestPins() {
  const file = path.join(ROOT, 'MANIFEST.md')
  if (!fs.existsSync(file)) return { file, rows: new Map() }
  const rows = new Map()
  fs.readFileSync(file, 'utf8').split('\n').forEach((text, i) => {
    if (!text.startsWith('|')) return
    const cells = text.split('|').map((c) => c.trim())
    const engine = cells[1]
    if (!ENGINES.includes(engine)) return
    const pin = (cells[2] || '').match(/`([0-9][0-9A-Za-z.+-]*)`/)
    if (pin) rows.set(engine, { version: pin[1], line: i + 1 })
  })
  return { file, rows }
}

const lanes = lanePins()
const declared = declaredPins()
const pins = new Map([...lanes].map(([k, v]) => [k, [...v]]))
for (const [engine, sites] of declared) {
  if (!pins.has(engine)) pins.set(engine, [])
  pins.get(engine).push(...sites)
}
const manifest = manifestPins()

// A stamped site carries no pin table: MANIFEST.md is the shell's receipt, not
// a file `create` writes. Empty is vacuous green, never false-red - the same
// posture the battery takes for every family slot whose input does not exist
// yet. The shell's own tree always has the table, so a missing one there is a
// real failure and is caught by the row/lane comparison below.
if (!fs.existsSync(manifest.file)) {
  console.log('MANIFEST PINS: SKIP (no MANIFEST.md - this tree is not the shell)')
  process.exit(0)
}

const problems = []

for (const [engine, sites] of pins) {
  const versions = [...new Set(sites.map((s) => s.version))]
  if (versions.length > 1) {
    const detail = sites.map((s) => `${rel(s.file)}:${s.line} ${s.version}`).join(' vs ')
    problems.push(`${engine} is pinned at more than one version - ${detail}`)
  }
  const row = manifest.rows.get(engine)
  if (!row) {
    problems.push(`${engine} is pinned by ${rel(sites[0].file)}:${sites[0].line} but MANIFEST.md has no pin row for it`)
    continue
  }
  if (row.version !== sites[0].version) {
    problems.push(`MANIFEST.md:${row.line}: ${engine} says ${row.version} but ${rel(sites[0].file)}:${sites[0].line} ${sites[0].verb} ${sites[0].version}`)
  }
}

for (const [engine, row] of manifest.rows) {
  if (!pins.has(engine)) {
    problems.push(`MANIFEST.md:${row.line}: ${engine} has a pin row (${row.version}) but nothing pins it`)
  }
}

if (problems.length) {
  console.error(`MANIFEST PINS: FAIL (${problems.length})`)
  for (const p of problems) console.error(`  ${p}`)
  process.exit(1)
}

const sources = `${workflowFiles().length} workflow(s) and ${declared.size} manifest(s)`
console.log(`MANIFEST PINS: PASS (${pins.size} engine(s) agree with MANIFEST.md across ${sources})`)
