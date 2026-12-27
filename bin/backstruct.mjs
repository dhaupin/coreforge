#!/usr/bin/env node
// backstruct - the rewind schema (SPEC 1). One registry, one annotation form,
// seven gates, five registry verbs, three surface verbs (page, drift, release),
// and verify, which re-judges a bundle. No dependencies: the whole tool is this
// file plus node:fs. See SPEC.md.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, renameSync, unlinkSync, lstatSync, realpathSync, readlinkSync } from 'node:fs'
import { join, resolve, dirname, basename, relative, sep, isAbsolute } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)

// One table of flags: a value flag, a switch, or a verb. An unknown flag is a
// usage error, because a typo (`--evidance`) must not produce a clean run.
const VALUE_FLAGS = new Set(['--root', '--registry', '--dir', '--evidence', '--state', '--max-behind', '--md', '--html', '--changelog', '--discussions', '--pkg', '--approver', '--decision', '--by', '--why', '--today', '--version'])
const SWITCH_FLAGS = new Set(['--json', '--force', '--help', '-h'])
const WANTS_JSON = argv.some((a) => a === '--json' || a.startsWith('--json='))

// The call's fault is usage (2); the tree's fault is a finding (1). Both are
// machine-readable when --json is set, so a CI job never has to parse prose.
const fail = (msg, code) => {
  if (WANTS_JSON) console.log(JSON.stringify({ ok: false, error: { message: msg, code } }, null, 2))
  else console.error(`backstruct: ${msg}`)
  process.exit(code)
}
const usage = (msg) => fail(msg, 2)
const die = (msg, code = 2) => fail(msg, code)
const refuse = (msg) => fail(msg, 1)

function parseArgv(tokens) {
  const flags = new Map()
  const positional = []
  // One flag carries one value. `--root /tmp/a --root .` judged the last tree
  // and said nothing about the first: the duplicate key the loader refuses in
  // the registry, spelled on the command line, where the run that reads as
  // "both" is "only the last one, at exit 0".
  const once = (name, value) => {
    if (flags.has(name)) usage(`${name} is given twice (${JSON.stringify(flags.get(name))} and ${JSON.stringify(value)}) - one flag carries one value, and a run that took the second judged only that one`)
    flags.set(name, value)
  }
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (token === '--') { positional.push(...tokens.slice(i + 1)); break }
    if (!token.startsWith('-')) { positional.push(token); continue }
    const eq = token.indexOf('=')
    const name = eq > 0 ? token.slice(0, eq) : token
    if (SWITCH_FLAGS.has(name)) {
      if (eq > 0) usage(`${name} takes no value`)
      flags.set(name, true)
      continue
    }
    if (name === '--version' && (tokens[i + 1] === undefined || tokens[i + 1].startsWith('--'))) { flags.set(name, true); continue }
    if (!VALUE_FLAGS.has(name)) {
      const hint = positional[0] === 'trace' ? `; a name from the registry that begins with -- goes after the separator: backstruct trace -- ${name}` : ''
      usage(`unknown flag ${name} - \`backstruct --help\` lists the flags${hint}`)
    }
    // An empty value is an unset variable in the caller's shell, not a request:
    // `--root ""` resolved to the working directory and judged a tree nobody
    // named, and `--approver ""` recorded no approver while the caller believed
    // they had signed. Both used to be silent.
    if (eq > 0) {
      const inline = token.slice(eq + 1)
      if (!inline) usage(`${name} needs a value, and "" is not one - an empty value is an unset variable, not a request`)
      once(name, inline)
      continue
    }
    const value = tokens[i + 1]
    if (value === undefined || value.startsWith('--')) usage(`${name} needs a value`)
    if (value === '') usage(`${name} needs a value, and "" is not one - an empty value is an unset variable, not a request`)
    once(name, value)
    i += 1
  }
  return { flags, positional }
}

const { flags, positional } = parseArgv(argv)
const verb = positional[0] || 'check'
const flag = (n, d = null) => (flags.has(n) ? flags.get(n) : d)
const has = (n) => flags.has(n)
const ROOT = resolve(flag('--root', '.'))
const REGISTRY = resolve(ROOT, flag('--registry', 'back.json'))
const TODAY = (() => {
  const t = flag('--today')
  if (t && !/^\d{4}-\d{2}-\d{2}$/.test(t)) usage(`--today "${t}" is not YYYY-MM-DD`)
  return t || new Date().toISOString().slice(0, 10)
})()
const JSON_OUT = has('--json')
// The tool's own version comes from the installed package, not from the tree it
// is pointed at: `backstruct --version` in someone else's repo is still 0.2.2.
// A manifest that cannot be read is not a version of 0.0.0 to print and to write
// into an audit bundle; it is a tool that cannot say what it is, so it says so.
const TOOL_VERSION = (() => {
  const manifest = fileURLToPath(new URL('../package.json', import.meta.url))
  let raw
  try {
    // In a checkout of this repo the tool's own manifest IS the tree's
    // package.json, so this read happens before any verb runs: a pipe here hung
    // `check`, `plan` and the rest with no output at all.
    if (!statSync(manifest).isFile()) die('package.json beside the tool is not a regular file - the tool cannot say what version it is, and an audit bundle it wrote would name a version nobody shipped')
    raw = readFileSync(manifest, 'utf8')
  } catch (e) {
    die(`cannot read package.json beside the tool (${e.code ?? e.message}) - the tool cannot say what version it is, and an audit bundle it wrote would name a version nobody shipped`)
  }
  let version
  try {
    version = JSON.parse(raw).version
  } catch (e) {
    die(`package.json beside the tool is not JSON (${e.message}) - the tool cannot say what version it is`)
  }
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) die(`package.json beside the tool carries ${JSON.stringify(version)} as its version - a version is X.Y.Z, and every surface that prints one prints this`)
  return version
})()

if (flag('--version') === true && positional.length === 0) {
  console.log(TOOL_VERSION)
  process.exit(0)
}
if (flag('--version') === true) usage('--version needs a value here - the bare flag prints the tool version')

// Which flags each verb actually reads. The parser refuses a name that is not a
// flag at all, but a flag this verb does not take used to be a silent no-op:
// `check --state drift.json` printed PASS over a state it never compared, which
// an agent reads as "the state agrees". Same law as coreforge's flag table.
// `--version` is the tree's version said out loud, so every verb that compares
// versions reads it; `--dir` is read by check too, because the fixture gate
// reads its receipts there.
const GLOBAL_FLAGS = new Set(['--root', '--registry', '--json', '--help', '-h', '--version'])
const VERB_FLAGS = {
  check: ['--evidence', '--dir', '--today'],
  plan: ['--today'],
  trace: [],
  fixtures: ['--dir', '--today'],
  retire: ['--approver', '--decision', '--by', '--why', '--force'],
  page: ['--md', '--html'],
  drift: ['--state', '--max-behind', '--today'],
  release: ['--pkg', '--changelog', '--discussions'],
  verify: ['--dir'],
}
const verbFlags = VERB_FLAGS[verb]
if (verbFlags) {
  for (const name of flags.keys()) {
    if (GLOBAL_FLAGS.has(name) || verbFlags.includes(name)) continue
    const owner = Object.keys(VERB_FLAGS).find((v) => VERB_FLAGS[v].includes(name))
    const hint = owner ? `; ${owner} reads it` : ''
    usage(`${verb} does not take ${name}${hint} - it reads: ${['--root', '--registry', '--version', '--json', ...verbFlags].join(' ')}`)
  }
}

if (has('--help') || has('-h') || verb === 'help') {
  console.log(`backstruct - the rewind schema (SPEC 1)

usage: backstruct <verb> [--root DIR] [--registry back.json] [--version X.Y.Z] [--json]
       backstruct            (no verb: runs check)

docs: https://docs.creadev.org/backstruct/ - the registry format, the gates, and the CLI

verbs:
  check                 the seven gates; exit 1 on findings
  plan                  what is retirable now, and what blocks each item
  trace <name>          who still touches a name, and where it went
  fixtures              materialize declared old versions; write run receipts
  retire <id>           remove an entry and write its tombstone
  page                  render the registry (--html FILE, --md FILE)
  drift                 compare a state document with this tree
  release               check the version against its notes and announcement
  verify <bundle>       re-judge an evidence bundle: digests, the report's
                        own arithmetic, and a second run of check

flags:
  --root DIR            the tree to read (default: .)
  --registry FILE       the registry to read (default: back.json under --root)
  --dir DIR             with fixtures and check: where fixtures and receipts live (default: .backstruct/fixtures)
  --evidence DIR        with check: write the audit bundle (manifest + SHA256SUMS)
  --state FILE          with drift: the state document to compare against the tree
  --max-behind N        with drift: how far behind HEAD a stone may sit (default: 25)
  --md FILE             with page: also write the markdown surface
  --html FILE           with page: also write the HTML surface
  --changelog FILE      with release: the notes to read (default: CHANGELOG.md)
  --discussions DIR     with release: where announcement posts live (default: docs/discussions)
  --pkg FILE            with release: the manifest carrying the version (default: package.json)
  --approver WHO        with retire: record who signed; refuses when WHO is the owner
  --decision REF        with retire: the issue, ADR, or PR that justifies it
  --by WHO              with retire: who signs the retirement (default: the entry's owner)
  --why TEXT            with retire: the reason recorded in the tombstone
  --force               with retire: retire while the proof still exists
  --today YYYY-MM-DD    with check, plan, fixtures, drift: the date the gates compare against (default: today)
  --json                print the data the human output renders, refusals included
  --version X.Y.Z       the version this tree is at (check, release, drift), or the
                        one that removes the entry (retire); with no value, print
                        the tool's own version and exit
  --help, -h            print this and exit 0

A flag takes its value as --flag value or --flag=value. Exit codes: 0 clean,
1 findings or a refusal the tree caused, 2 usage or environment.`)
  process.exit(0)
}

// Every verb's positional count. `verify` was missing from this table, so
// `verify out/audit extra` judged the bundle and dropped the second argument
// without a word - the one shape the other verbs refuse.
const ARITY = { check: 1, plan: 1, page: 1, fixtures: 1, drift: 1, release: 1, trace: 2, retire: 2, verify: 2, help: 1 }
if (ARITY[verb] && positional.length > ARITY[verb]) usage(`unexpected argument "${positional[ARITY[verb]]}" after ${verb}`)

const ID_RE = /^[a-z][a-z0-9-]{2,40}$/
// A proof or a code location is a path this tree carries, and a URL is not one:
// `resolve` reads `https://host/x` as the path `https:/host/x`, which passes a
// containment test and then matches no file, so the scheme is refused by name.
const SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//
// A fixture names a package and a version, or an artifact the tree carries
// (SPEC 1 section 12.2: "committed or reproducibly materialized"). `npm pack`
// and `pip download` also accept a URL and any path on the machine, so the
// loader takes the two shapes it can vouch for and refuses the rest: a bare
// package spec, or a `./`-relative path inside this tree.
const PACKAGE_SPEC_RE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:(?:@|==|>=|<=|~=|!=|>|<)[A-Za-z0-9][A-Za-z0-9.*^~+=_-]*)?$/i
// Every field the tool renders, compares or hands to a shell is a string. A
// number or an object in one of them renders as [object Object] in the page and
// reached .split() in the proof check before this list existed.
const STRING_FIELDS = ['what', 'why', 'owner', 'replace', 'since', 'until', 'deprecatedIn', 'from', 'to', 'proof', 'migration', 'died', 'decision', 'retiredBy', 'approver']
// A field the tool does not read is a place a claim hides: a misspelled
// `fixtures` or `unitl` is silently ignored, and the entry still looks checked.
const ROOT_FIELDS = ['spec', 'project', 'untilScheme', 'scan', 'entries', 'tombstones']
const SCAN_FIELDS = ['glob', 'comment']
const FIXTURE_FIELDS = ['registry', 'spec']
const ENTRY_FIELDS = ['id', 'kind', 'code', 'fixtures', 'resolves', 'userFacing', ...STRING_FIELDS.filter((k) => k !== 'died' && k !== 'retiredBy')]
const TOMB_FIELDS = ['id', 'kind', ...STRING_FIELDS.filter((k) => k !== 'owner')]

const KINDS = ['alias', 'rename', 'key', 'surface', 'shim', 'data', 'artifact']

// SPEC 1 section 2 is the registry's grammar, and every gate reads the registry:
// a registry that breaks its own grammar has no findings to give, so the loader
// refuses it (exit 2) instead of reporting on a tree it cannot see straight.
const editDistance = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return d[a.length][b.length]
}

// A `./`-relative path that stays in the tree: the only non-package shape a
// fixture spec may take.
const inTreePath = (v) => v.startsWith('./') && !SCHEME_RE.test(v) && !v.split('/').includes('..') && !relative(ROOT, resolve(ROOT, v)).startsWith('..')

// Containment a symlink cannot walk through. The lexical test says the path is
// inside the tree; this says the file it lands on is too. Every segment is
// lstat'd from the root down, so a dangling link is caught as well - writing
// through one creates its target, and reading through one reads a file the
// tree does not carry.
// A file this tool reads has to be a file. A FIFO where the registry, a receipt
// or a state doc belongs makes `readFileSync` block forever - the run printed
// nothing and never returned - and a character device does the same with memory.
// `stat` is one syscall and it says which of the two a path is.
const isRegularFile = (p) => { try { return statSync(p).isFile() } catch { return false } }
// Neither a file nor a directory is a pipe, a socket or a device. A read blocks
// until a writer appears and a write blocks until a reader does, so the run
// prints nothing and never returns - CI hangs with no failing line to read. The
// registry and the drift state have refused this since they were written; the
// version manifest, the changelog, the fixture receipt and a page target were
// still opened straight at the path.
const isPipe = (p) => { try { const st = statSync(p); return !st.isFile() && !st.isDirectory() } catch { return false } }
const readText = (p, what) => {
  if (!isRegularFile(p)) die(`${relOf(p)} is not a regular file - ${what}`)
  return readFileSync(p, 'utf8')
}

const escapesTree = (abs) => {
  const root = realpathSync(ROOT)
  let cur = abs
  for (let hop = 0; hop < 32; hop++) {
    const rel = relative(root, cur)
    if (rel.startsWith('..') || isAbsolute(rel)) return true
    let acc = root
    let link = null
    for (const seg of rel ? rel.split(sep) : []) {
      acc = join(acc, seg)
      let st
      try { st = lstatSync(acc) } catch { break }
      if (st.isSymbolicLink()) { link = { at: acc, target: readlinkSync(acc) }; break }
    }
    if (!link) return false
    cur = isAbsolute(link.target) ? link.target : resolve(dirname(link.at), link.target)
  }
  return true
}

function shape(reg) {
  const at = relOf(REGISTRY)
  const bad = (msg) => die(`${at}: ${msg}`)
  const nearest = (k, allowed) => {
    const scored = allowed.map((a) => [a, editDistance(a.toLowerCase(), k.toLowerCase())]).filter(([a, n]) => n <= 2 && Math.abs(a.length - k.length) <= 2)
    scored.sort((x, y) => x[1] - y[1])
    return scored[0]?.[0]
  }
  const fields = (where, obj, allowed, belongs = {}) => {
    const prefix = where ? `${where}: ` : ''
    for (const k of Object.keys(obj)) {
      if (allowed.includes(k)) continue
      // `Object.hasOwn`: a field named `toString` or `__proto__` found the
      // inherited member and was reported as `toString function toString() {
      // [native code] }` - refused, but in a message that named nothing.
      if (Object.hasOwn(belongs, k)) bad(`${prefix}${k} ${belongs[k]}`)
      const hint = nearest(k, allowed)
      bad(`${prefix}unknown field "${k}"${hint ? ` - did you mean "${hint}"?` : ''} - the fields are the ones in SPEC 1 section 2 and https://docs.creadev.org/backstruct/registry/`)
    }
  }
  fields('', reg, ROOT_FIELDS)
  if (!Array.isArray(reg.entries)) bad('entries must be an array')
  if (!Array.isArray(reg.tombstones)) bad('tombstones must be an array')
  if (typeof reg.project !== 'string' || !reg.project.trim()) bad('no project - the registry does not say whose compatibility this is')
  // The project name is rendered into the generated page's frontmatter, where a
  // newline ends one key and starts another: a registry carrying one is writing
  // markup into a name. U+0085, U+2028 and U+2029 are line breaks to a YAML 1.1
  // parser too, and they split the block just as a \n did - the tab was refused
  // while these three were not, so the title lost everything after them.
  if (/[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(reg.project)) {
    // The message shows the name, and the name carries the separator the check
    // refused: printed raw, the refusal itself would break across two lines.
    const shown = JSON.stringify(reg.project).replace(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
    bad(`project ${shown} carries a control or line-separator character - a project name is one line, and the page renders it into frontmatter`)
  }
  if (!Array.isArray(reg.scan)) bad('scan must be an array of { glob, comment }')
  if (reg.untilScheme === undefined) bad('no untilScheme - the registry has to say whether its dates are semver or calendar dates')
  else if (!['semver', 'date'].includes(reg.untilScheme)) bad(`untilScheme ${JSON.stringify(reg.untilScheme)} is not semver or date`)
  reg.scan.forEach((rule, i) => {
    if (!rule || typeof rule !== 'object') bad(`scan[${i}] is not an object`)
    fields(`scan[${i}]`, rule, SCAN_FIELDS)
    if (typeof rule.glob !== 'string' || !rule.glob) bad(`scan[${i}] has no glob - an annotation nobody scans for is invisible`)
    if (typeof rule.comment !== 'string' || !rule.comment) bad(`scan[${i}] has no comment marker - an annotation inside a string literal is not a claim, and this rule cannot tell them apart`)
    const glob = rule.glob
    // The engine understands * within a segment and ** across them. Anything
    // else (?, [], {}, !, ..) would be taken literally and match nothing, which
    // is a rule that looks like it scans and does not.
    if (glob.endsWith('/') || glob.includes('//')) bad(`scan[${i}] glob "${glob}" cannot match a file - a rule names files with no trailing or doubled slash, and one that matches nothing is a scan that never happens`)
    if (!/^[A-Za-z0-9._*/-]+$/.test(glob)) bad(`scan[${i}] glob "${glob}" uses characters this engine does not read - it understands * and ** only, so ${JSON.stringify(glob)} would match nothing`)
    if (glob.startsWith('/') || glob.split('/').includes('..') || glob.split('/').includes('')) bad(`scan[${i}] glob "${glob}" is not a path inside the tree`)
    if (glob.split('/').some((s2) => s2.includes('**') && s2 !== '**')) bad(`scan[${i}] glob "${glob}" has ** inside a segment - ** is a segment of its own`)
    // The scan never enters these, so a glob naming one of them is a rule that
    // matches nothing - the same dead rule the empty-segment and ** checks
    // refuse, one directory over.
    const skipped = glob.split('/').find((s2) => s2 === 'node_modules' || s2 === '.git' || s2 === '.backstruct')
    if (skipped) bad(`scan[${i}] glob "${glob}" names ${skipped}, which the scan never enters - a rule that matches nothing is a scan that never happens`)
  })
  // A missing `scan` is refused; an empty one was read as a registry with nothing
  // to look at. The reasoning is the same for both, and it is the reason a rule
  // that matches no file is a finding: a run that reads no file is clean.
  if (!reg.scan.length) bad('scan is empty - a registry with no rule reads no file, so every annotation in the tree is invisible and the run is clean for the same reason a missing scan is; name at least one glob')
  const seen = new Set()
  reg.entries.forEach((e, i) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) bad(`entries[${i}] is not an object`)
    const where = `entries[${i}]${e.id ? ` (${e.id})` : ''}`
    fields(where, e, ENTRY_FIELDS, { died: 'belongs to a tombstone, not an entry - retire writes it', retiredBy: 'belongs to a tombstone, not an entry - retire writes it' })
    // A missing id is its own defect: `JSON.stringify(undefined)` is undefined,
    // and the message printed the word "undefined" instead of the reason.
    if (typeof e.id !== 'string' || !e.id) bad(`${where}: no id - an entry with no id cannot be annotated, traced or retired`)
    if (!ID_RE.test(e.id)) bad(`${where}: id ${JSON.stringify(e.id)} must match [a-z][a-z0-9-]{2,40} - no annotation can match it`)
    if (seen.has(e.id)) bad(`${where}: duplicate id - one id names one thing`)
    seen.add(e.id)
    if (!KINDS.includes(e.kind)) bad(`${where}: kind ${JSON.stringify(e.kind)} is not one of ${KINDS.join(', ')}`)
    if (!e.what) bad(`${where}: no what - the record does not say what the thing is`)
    if (!e.owner) bad(`${where}: no owner - a record with nobody behind it cannot be approved`)
    if (!e.why) bad(`${where}: no why - a record with no reason is a rule nobody can evaluate`)
    // null is the schema's way of saying "nothing here" (a key move's replace), and every gate reads it that way
    for (const k of STRING_FIELDS) if (e[k] !== undefined && e[k] !== null && typeof e[k] !== 'string') bad(`${where}: ${k} must be a string, not ${JSON.stringify(e[k])}`)
    // A string of spaces is an unset variable, not a record: `"why": " "` met
    // "a record with no reason is a rule nobody can evaluate" while saying
    // nothing, and the page rendered a blank cell. Same law as an empty flag.
    for (const k of STRING_FIELDS) if (typeof e[k] === 'string' && !e[k].trim()) bad(`${where}: ${k} is blank - a string of spaces is an unset variable, not a record`)
    if (e.resolves !== undefined && typeof e.resolves !== 'boolean') bad(`${where}: resolves must be true or false, not ${JSON.stringify(e.resolves)}`)
    if (e.userFacing !== undefined && typeof e.userFacing !== 'boolean') bad(`${where}: userFacing must be true or false, not ${JSON.stringify(e.userFacing)}`)
    if (e.code !== undefined && (!Array.isArray(e.code) || e.code.some((c) => typeof c !== 'string' || !c))) bad(`${where}: code must be an array of locations`)
    // One location is one claim, and the same location twice is one file counted
    // as two: a reader of `code` reads how far the entry reaches.
    if (Array.isArray(e.code)) {
      const seen = new Set()
      for (const c of e.code) {
        if (typeof c !== 'string') continue
        const at = c.trim()
        if (seen.has(at)) bad(`${where}: code lists ${JSON.stringify(at)} twice - one location is one claim, and a duplicate reads as a second file`)
        seen.add(at)
      }
    }
    // A rename names two paths in the tree (SPEC 1 section 3): a path that
    // leaves it is not a place in this repo, and the /back page would render it
    // as one.
    if (e.kind === 'rename') {
      for (const k of ['what', 'replace']) {
        const v = e[k]
        if (typeof v !== 'string' || !v) continue
        const q = v.split('#')[0]
        if (isAbsolute(q) || relative(ROOT, resolve(ROOT, q)).startsWith('..')) bad(`${where}: ${k} ${JSON.stringify(v)} is not a tree-relative path - a rename names a place in this tree`)
      }
    }
    // A proof or a code location is evidence the tree carries. A path that
    // leaves the tree is not: `existsSync` would pass any file on the machine
    // for a proof, and the annotation scan would never see it.
    const inside = (v) => {
      const q = v.split('#')[0]
      return q && !SCHEME_RE.test(q) && !isAbsolute(q) && !relative(ROOT, resolve(ROOT, q)).startsWith('..') && !escapesTree(resolve(ROOT, q))
    }
    for (const [k, v] of [['proof', e.proof], ...(e.code ?? []).map((c, j) => [`code[${j}]`, c])]) {
      if (typeof v !== 'string' || !v) continue
      if (SCHEME_RE.test(v)) bad(`${where}: ${k} ${JSON.stringify(v)} is a URL, not a path inside the tree - a proof is a check this tree carries, and nothing can verify a link offline`)
      if (!inside(v)) {
        const q = v.split('#')[0]
        const viaLink = !SCHEME_RE.test(q) && !isAbsolute(q) && !relative(ROOT, resolve(ROOT, q)).startsWith('..')
        bad(`${where}: ${k} ${JSON.stringify(v)} is ${viaLink ? 'a link out of the tree' : 'outside the tree'} - evidence the tree does not carry cannot be checked`)
      }
    }
    if (e.fixtures !== undefined) {
      if (!Array.isArray(e.fixtures)) bad(`${where}: fixtures must be an array of { registry, spec }`)
      e.fixtures.forEach((f, j) => {
        if (!f || typeof f !== 'object' || Array.isArray(f)) bad(`${where}: fixtures[${j}] is not an object`)
        fields(`${where}: fixtures[${j}]`, f, FIXTURE_FIELDS)
        if (typeof f.registry !== 'string' || !f.registry) bad(`${where}: fixtures[${j}] has no registry`)
        if (typeof f.spec !== 'string' || !f.spec) bad(`${where}: fixtures[${j}] has no spec`)
        else if (!PACKAGE_SPEC_RE.test(f.spec) && !inTreePath(f.spec)) bad(`${where}: fixtures[${j}].spec ${JSON.stringify(f.spec)} is not a package spec or a path in this tree - a fixture is a package (name[@version]) or a committed artifact (./path)`)
      })
    }
  })
  const dead = new Set()
  reg.tombstones.forEach((t, i) => {
    if (!t || typeof t !== 'object' || Array.isArray(t)) bad(`tombstones[${i}] is not an object`)
    const where = `tombstones[${i}]${t.id ? ` (${t.id})` : ''}`
    fields(where, t, TOMB_FIELDS, { owner: 'belongs to an entry - a tombstone records retiredBy', code: 'belongs to an entry - a tombstone names the thing, not the code that carried it' })
    if (typeof t.id !== 'string' || !t.id) bad(`${where}: no id - a tombstone with no id records that something died, not what`)
    if (!ID_RE.test(t.id)) bad(`${where}: id ${JSON.stringify(t.id)} must match [a-z][a-z0-9-]{2,40}`)
    for (const k of STRING_FIELDS) if (t[k] !== undefined && t[k] !== null && typeof t[k] !== 'string') bad(`${where}: ${k} must be a string, not ${JSON.stringify(t[k])}`)
    for (const k of STRING_FIELDS) if (typeof t[k] === 'string' && !t[k].trim()) bad(`${where}: ${k} is blank - a string of spaces is an unset variable, not a record`)
    if (dead.has(t.id)) bad(`${where}: duplicate tombstone - a tombstone is written once, never re-added`)
    dead.add(t.id)
    if (t.kind !== undefined && !KINDS.includes(t.kind)) bad(`${where}: kind ${JSON.stringify(t.kind)} is not one of ${KINDS.join(', ')}`)
  })
}

// JSON keeps the last of two identical keys, so a file can show two claims and
// hand the tool one - the diff a reviewer approved is not the registry that
// runs. The parser cannot report it, so the raw text is walked once: a stack of
// open objects and the keys each has already taken, no values built.
function duplicateKey(raw) {
  const stack = []
  let i = 0
  const readString = () => {
    const start = i
    i += 1
    while (i < raw.length) {
      if (raw[i] === '\\') { i += 2; continue }
      if (raw[i] === '"') { i += 1; break }
      i += 1
    }
    try { return JSON.parse(raw.slice(start, i)) } catch { return raw.slice(start + 1, i - 1) }
  }
  while (i < raw.length) {
    const c = raw[i]
    if (c === '"') {
      const s = readString()
      const top = stack[stack.length - 1]
      if (top && top.obj && top.key) {
        if (top.keys.has(s)) return s
        top.keys.add(s)
        top.key = false
      }
      continue
    }
    if (c === '{') { stack.push({ obj: true, key: true, keys: new Set() }); i += 1; continue }
    if (c === '[') { stack.push({ obj: false }); i += 1; continue }
    if (c === '}' || c === ']') { stack.pop(); i += 1; continue }
    if (c === ',') { const top = stack[stack.length - 1]; if (top && top.obj) top.key = true; i += 1; continue }
    i += 1
  }
  return null
}

function loadRegistry() {
  if (!existsSync(REGISTRY)) die(`no registry at ${REGISTRY} - SPEC 1 section 2, and the format is at https://docs.creadev.org/backstruct/registry/`)
  if (statSync(REGISTRY).isDirectory()) die(`${REGISTRY} is a directory - a registry is one JSON file`)
  let raw
  try { raw = readText(REGISTRY, 'the registry is the ledger this tool reads') } catch (e) { die(`cannot read ${REGISTRY} (${e.message})`) }
  // A byte-order mark is an editor's signature, not part of the JSON.
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1)
  let reg
  if (!raw.trim()) die(`${relOf(REGISTRY)} is empty - a registry names spec, project, untilScheme, scan, and its lists`)
  try { reg = JSON.parse(raw) } catch (e) { die(`${relOf(REGISTRY)} is not valid JSON (${e.message})`) }
  const dup = duplicateKey(raw)
  if (dup !== null) die(`${relOf(REGISTRY)}: the key ${JSON.stringify(dup)} appears twice in one object - JSON keeps the last one, so what the file shows is not what the tool reads; keep the one you meant`)
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) die(`${REGISTRY}: the registry is not an object`)
  // The value is quoted: `spec: "1"` printed as `spec 1 is not SPEC 1`, which
  // reads like the tool arguing with itself.
  if (reg.spec === undefined) die(`${relOf(REGISTRY)}: no spec - the registry has to say which SPEC it speaks, and this tool speaks SPEC 1`)
  if (reg.spec !== 1) die(`${relOf(REGISTRY)}: spec ${JSON.stringify(reg.spec)} is not SPEC 1`)
  // An omitted list reads as an empty one. A list that is present and not a
  // list is refused: `||=` turned `"entries": null` - what a generator writes
  // for "no entries" - into an empty registry that enforced nothing while every
  // annotation in the tree was reported as undeclared.
  if (reg.entries === undefined) reg.entries = []
  if (reg.tombstones === undefined) reg.tombstones = []
  shape(reg)
  return reg
}

// A tree that does not say what version it is at reads as 0.0.0, which keeps
// every date in the future; the flag on `known` lets the verbs that report a
// version say "none" instead of inventing one.
const projectVersionKnown = () => {
  const v = flag('--version')
  if (v) return { version: v, known: true }
  const p = join(ROOT, 'package.json')
  // A pipe is not an unreadable manifest to fall back from: the read itself never
  // returns, so the fallback below is never reached.
  if (existsSync(p) && !isPipe(p)) {
    try {
      const pkg = JSON.parse(readFileSync(p, 'utf8'))
      if (pkg.version) return { version: pkg.version, known: true }
    } catch { /* an unreadable manifest is no version, not a crash */ }
  }
  return { version: '0.0.0', known: false }
}
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/
// The same shape found inside a document. A release candidate is a version, and
// truncating one to its release made a matching stone look wrong.
const SEMVER_SRC = String.raw`(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)`
const semver = (v) => {
  const m = SEMVER_RE.exec(String(v ?? '').trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] || ''] : null
}
// A release outranks any of its prereleases: 1.0.0-rc.1 has not reached 1.0.0.
const preCmp = (a, b) => {
  if (a === b) return 0
  if (!a) return 1
  if (!b) return -1
  const x = a.split('.'); const y = b.split('.')
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    if (x[i] === undefined) return -1
    if (y[i] === undefined) return 1
    const nx = /^\d+$/.test(x[i]); const ny = /^\d+$/.test(y[i])
    if (nx && ny) { const d = Number(x[i]) - Number(y[i]); if (d) return d > 0 ? 1 : -1 }
    else if (nx !== ny) return nx ? -1 : 1
    else if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1
  }
  return 0
}
// null when either side is not a version. The old [0,0,0] fallback made an
// unreadable date compare as "long ago" and a typo pass for a deadline.
const cmp = (a, b) => {
  const x = semver(a); const y = semver(b)
  if (!x || !y) return null
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1
  return preCmp(x[3], y[3])
}
const isDate = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? ''))
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1) return false
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]
}
const inScheme = (scheme, v) => (scheme === 'date' ? isDate(v) : semver(v) !== null)
const order = (scheme, a, b) => (scheme === 'date' ? (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0) : cmp(a, b))

const seg = (s) => (s === '**' ? '\u0000' : s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))
// A `**` segment matches any number of directories. At the end of a rule it has
// to match the file as well: `lib/**` used to compile to `^lib/(?:[^/]+/)*$`,
// which matches no path at all, so the rule scanned nothing and the tree looked
// clean. A rule that cannot match is the one thing a scan must never be.
// A glob is matched segment by segment with a memo, not compiled to one regex.
// As a regex the language is a chain of nested repeats, so a registry could make
// the scan exponential by asking for it: `**/**/**/...` forty deep over a
// sixty-segment path never returned from `check`. The memo settles each (rule
// segment, path segment) pair once, which bounds a match by the product of the
// two lengths. `**` matches any number of directories, and at the end of a rule
// it has to match the file as well - `lib/**` used to compile to
// `^lib/(?:[^/]+/)*$`, which matched no path at all.
const globMatcher = (glob) => {
  const pat = glob.split('/')
  const last = pat.length - 1
  const memo = new Map()
  const at = (pi, si) => {
    const key = pi * 1e6 + si
    if (memo.has(key)) return memo.get(key)
    let ok
    if (pi > last) ok = si === path.length
    else if (pat[pi] === '**') {
      // A trailing `**` has to match the file as well, or `lib/**` names no file.
      ok = pi === last ? si < path.length : at(pi + 1, si) || (si < path.length && at(pi, si + 1))
    } else ok = si < path.length && segRx[pi].test(path[si]) && at(pi + 1, si + 1)
    memo.set(key, ok)
    return ok
  }
  const segRx = pat.map((s) => new RegExp(`^${s === '**' ? '[^/]*' : seg(s)}$`))
  let path = []
  return (rel) => { path = rel.split('/'); memo.clear(); return at(0, 0) }
}

function walk(dir, out = [], problems = []) {
  let entries
  // A directory that cannot be read is not an empty one: `return out` made a
  // permission-denied subtree invisible, and the scan's own rule - a rule that
  // matches no file is a scan that never happens - cannot see it either, because
  // the rest of the tree matched. The caller reports these by name.
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch (err) {
    problems.push({ where: relOf(dir), msg: `cannot be read (${err.code || err.message}), so nothing under it was scanned` })
    return out
  }
  for (const e of entries) {
    // The tool's own cache is not the project's tree: a materialized fixture is
    // a frozen copy of old code, so an annotation inside one is history, not a
    // claim in this tree. `**` reaches it now that a trailing globstar matches
    // files, which is why it is named here beside the two directories that were.
    if (e.name === 'node_modules' || e.name === '.git' || e.name === '.backstruct') continue
    if (e.isSymbolicLink()) continue
    const full = join(dir, e.name)
    if (e.isDirectory()) walk(full, out, problems)
    else out.push(full)
  }
  return out
}
const relOf = (f) => { const r = relative(ROOT, f).split(sep).join('/'); return r === '' ? '.' : r.startsWith('..') ? f : r }

// Every BACKSTRUCT annotation in the tree, with the line it sits on.
function scanAnnotations(reg) {
  const problems = []
  const files = walk(ROOT, [], problems)
  const found = []
  const seen = new Set()
  const unreadable = []
  const counts = []
  for (const [i, rule] of reg.scan.entries()) {
    const matches = globMatcher(rule.glob)
    let matched = 0
    for (const f of files) {
      const rel = relOf(f)
      if (!matches(rel)) continue
      matched += 1
      let text
      if (!isRegularFile(f)) { unreadable.push({ where: rel, msg: 'is not a regular file, so its annotations cannot be checked' }); continue }
      try { text = readFileSync(f, 'utf8') } catch (e) { unreadable.push({ where: rel, msg: `cannot be read (${e.code || e.message}), so its annotations cannot be checked` }); continue }
      // In markdown, a fenced block or an inline code span is an example of
      // the form, not a claim in the tree: a docs page that teaches the
      // annotation has to be able to show one. A real docs claim sits outside
      // both, as an HTML comment. Both fence spellings count, and a fence is
      // closed only by its own marker: a ``` block inside a ~~~ block (or the
      // reverse) is content, and a docs page may show either.
      let fence = null
      text.split('\n').forEach((line, n) => {
        if (rel.endsWith('.md')) {
          const mark = /^\s*(`{3,}|~{3,})/.exec(line)
          if (mark) { const m = mark[1][0]; if (!fence) fence = m; else if (fence === m) fence = null; return }
          if (fence) return
        }
        const prose = rel.endsWith('.md') ? line.replace(/`[^`]*`/g, '') : line
        for (const m of prose.matchAll(/BACKSTRUCT(-TOMBSTONE)?:\s*([a-z][a-z0-9-]{2,40})/g)) {
          // The rule's marker has to appear before the token: a claim lives in a
          // comment, and a string that happens to contain one is not a claim.
          if (!prose.slice(0, m.index).includes(rule.comment)) continue
          // Two rules can match one file (a broad `lib/**` beside a narrow
          // `lib/*.mjs`), and one annotation is one claim: a second copy of it
          // made the same finding print twice and the count say two.
          const key = `${m[1] ? 'T' : 'L'}|${m[2]}|${rel}:${n + 1}`
          if (seen.has(key)) continue
          seen.add(key)
          found.push({ id: m[2], tomb: Boolean(m[1]), where: `${rel}:${n + 1}` })
        }
      })
    }
    counts.push({ i, glob: rule.glob, matched })
  }
  return { found, unreadable: [...unreadable, ...problems], counts }
}

function gates(reg) {
  const { version, known: versionKnown } = projectVersionKnown()
  const findings = []
  const add = (gate, where, msg) => findings.push({ gate, where, msg })
  // A version nobody can read is not version 0.0.0. `cmp` answers null for an
  // unreadable side, and every `until` comparison then quietly does not happen -
  // the one gate that says "the version that ends this entry has arrived" would
  // report nothing on a tree that is at 5.0.0. The bundle already records
  // `version: null` here; the gate has to say the same thing out loud.
  if (reg.untilScheme !== 'date') {
    const pkgRel = relOf(join(ROOT, 'package.json'))
    const needsVersion = reg.entries.some((e) => e.until) || reg.tombstones.some((t) => t.died || t.until)
    if (needsVersion && !versionKnown) {
      add('back-dates', pkgRel, 'no readable version - package.json names none and --version was not given, so no until can be compared with the version this tree is at')
    } else if (needsVersion && !inScheme(reg.untilScheme, version)) {
      add('back-dates', pkgRel, `version ${JSON.stringify(String(version))} is not a ${reg.untilScheme} - no until can be compared with it`)
    }
  }
  const ids = new Set(reg.entries.map((e) => e.id))
  const dead = new Set(reg.tombstones.map((t) => t.id))
  const deadWhat = new Set(reg.tombstones.map((t) => String(t.what ?? '').trim()))
  const { found: annotations, unreadable, counts } = scanAnnotations(reg)
  for (const u of unreadable) add('back-code', u.where, u.msg)
  // A rule that matches no file is a scan that never happens: the annotations it
  // was written to find are invisible, and the tree looks clean because nothing
  // was read. The loader checks the glob's shape; this is the tree answering.
  for (const c of counts) if (c.matched === 0) add('back-code', `${relOf(REGISTRY)}:scan[${c.i}]`, `glob "${c.glob}" matched no file in this tree - a rule that matches nothing is a scan that never happens`)

  for (const e of reg.entries) {
    const at = `${relOf(REGISTRY)}:${e.id}`
    // back-dates
    const scheme = reg.untilScheme
    if (!e.since) add('back-dates', at, 'no since - a deprecation that never started cannot be ordered against the version that ends it')
    else if (!inScheme(scheme, e.since)) add('back-dates', at, `since "${e.since}" is not a ${scheme}`)
    if (!e.until) add('back-dates', at, 'no until - an entry without a death date is not legacy, it is the product')
    else if (!inScheme(scheme, e.until)) add('back-dates', at, `until "${e.until}" is not a ${scheme}`)
    else if (!e.decision) {
      const c = scheme === 'date' ? (String(e.until) <= TODAY ? 1 : -1) : cmp(version, e.until)
      if (c !== null && c >= 0) add('back-dates', at, `until ${e.until} passed (at ${scheme === 'date' ? TODAY : version}) with no decision`)
    }
    if (e.deprecatedIn && !inScheme(scheme, e.deprecatedIn)) add('back-dates', at, `deprecatedIn "${e.deprecatedIn}" is not a ${scheme}`)
    if (e.kind === 'data') {
      for (const k of ['from', 'to']) if (e[k] && !inScheme(scheme, e[k])) add('back-dates', at, `${k} "${e[k]}" is not a ${scheme}`)
    }
    if (e.since && e.until && inScheme(scheme, e.since) && inScheme(scheme, e.until)) {
      const c = order(scheme, e.since, e.until)
      if (c !== null && c >= 0) add('back-dates', at, `since ${e.since} is not before until ${e.until} - an entry that dies in the version it was born is not a deprecation`)
    }
    if (e.deprecatedIn && e.until && inScheme(scheme, e.deprecatedIn) && inScheme(scheme, e.until)) {
      const c = order(scheme, e.deprecatedIn, e.until)
      if (c !== null && c > 0) add('back-dates', at, `deprecatedIn ${e.deprecatedIn} is after until ${e.until} - the warning cannot start after the thing is gone`)
    }
    // The mirror of the row above: a warning cannot start before the surface exists
    // either, and only one direction was judged. Born deprecated is legal, so the
    // two dates may be the same.
    if (e.since && e.deprecatedIn && inScheme(scheme, e.since) && inScheme(scheme, e.deprecatedIn)) {
      const c = order(scheme, e.since, e.deprecatedIn)
      if (c !== null && c > 0) add('back-dates', at, `deprecatedIn ${e.deprecatedIn} is before since ${e.since} - the warning cannot start before the thing exists`)
    }
    // back-code: both directions
    for (const loc of e.code || []) {
      const rel = loc.split(':')[0]
      const path = join(ROOT, rel)
      if (!existsSync(path)) { add('back-code', at, `code location ${loc} does not exist`); continue }
      // The scan walks real files and refuses to follow links, so an annotation
      // behind one is invisible. Say that instead of "no annotation here".
      if (lstatSync(path).isSymbolicLink()) { add('back-code', at, `code location ${loc} is a symlink - the scan does not follow links, so name the file it points at`); continue }
      // Same reasoning for the three directories the scan refuses to enter: an
      // annotation there is invisible, and the file may well carry one. The
      // cache was the one left out, so a claim on a materialized fixture read
      // "no annotation here" about a file that had one.
      const unread = rel.split('/').find((p) => p === 'node_modules' || p === '.git' || p === '.backstruct')
      if (unread) { add('back-code', at, `code location ${loc} is under ${unread}/ - the scan does not enter it, so nothing there can be evidence`); continue }
      // A directory entry owns everything under it, and the registry's scan
      // globs need not cover it (a shell script is not a module) - so look
      // there directly instead of consulting the glob scan.
      if (statSync(path).isDirectory()) {
        // The id has to end where it ends: `\b` matches between `e` and `-`, so
        // an annotation naming `legacy-thing-old` counted as evidence for
        // `legacy-thing`, and the file-path branch (which compares ids exactly)
        // disagreed with this one about the same line.
        const rx = new RegExp(`BACKSTRUCT:\\s*${e.id}(?![a-z0-9-])`)
        const blocked = []
        const hit = walk(path, [], blocked).some((f) => isRegularFile(f) && rx.test(readFileSync(f, 'utf8')))
        if (!hit && blocked.length) add('back-code', at, `no BACKSTRUCT: ${e.id} annotation under ${rel}/ - and ${blocked.map((b) => b.where).join(', ')} cannot be read, so the check could not look everywhere`)
        else if (!hit) add('back-code', at, `no BACKSTRUCT: ${e.id} annotation under ${rel}/`)
        continue
      }
      // The scan keys an annotation by the walk's spelling (`lib/a.mjs`); a
      // registry may name the same file `./lib/a.mjs` or `lib//a.mjs`, all of
      // them inside the tree and accepted by the loader. Compare in the scan's
      // spelling, or an annotation sitting in the file reads as absent.
      const canon = relOf(join(ROOT, rel))
      const here = annotations.filter((a) => a.id === e.id && !a.tomb && a.where.startsWith(`${canon}:`))
      const line = loc.split(':')[1]
      if (!here.length) add('back-code', at, `no BACKSTRUCT: ${e.id} annotation in ${loc}`)
      else if (line && !here.some((a) => a.where === `${canon}:${line}`)) add('back-code', at, `code location ${loc} - the annotation is at ${here[0].where}`)
    }
    // back-proof
    if (!e.proof) add('back-proof', at, 'no proof - a legacy path nobody can run is a rumour')
    else {
      const p = e.proof.split('#')[0]
      const abs = join(ROOT, p)
      const isDir = existsSync(abs) && statSync(abs).isDirectory()
      // A proof that is the registry is the claim citing itself: the file exists
      // as long as the entry does, so the run is green and nothing was exercised.
      // Same reasoning as `replace` naming the entry itself, and it catches the
      // symlink that points at the registry as well as the path that spells it.
      const sameFile = (a, b) => { try { return realpathSync(a) === realpathSync(b) } catch { return resolve(a) === resolve(b) } }
      // A proof is a path the tree carries (the loader refuses a URL), so the
      // only question here is whether it is still there.
      if (sameFile(abs, REGISTRY)) add('back-proof', at, `proof ${p} is the registry itself - a claim cannot be its own evidence; name the test that exercises the old shape`)
      else if (!existsSync(abs) && !existsSync(join(abs, 'index.md'))) add('back-proof', at, `proof ${p} not found`)
      else if (isDir && !existsSync(join(abs, 'index.md'))) add('back-proof', at, `proof ${p} is a directory with no index.md - a proof is something you can run or read, not a folder`)
    }
    // back-proof, receipts: a declared fixture must have a receipt, and the receipt must match the bytes
    const receipt = (e.fixtures || []).length ? fixtureReceipt() : { fixtures: {} }
    for (const f of e.fixtures || []) {
      const key = `${e.id}:${f.registry}:${f.spec}`
      const rec = Object.hasOwn(receipt.fixtures, key) ? receipt.fixtures[key] : undefined
      if (!rec && !['npm', 'pypi'].includes(f.registry)) { add('back-proof', at, `${f.registry} is not a registry this tool knows (npm, pypi) - no fixture can be materialized for it`); continue }
      if (!rec) { add('back-proof', at, `no receipt for ${f.registry}:${f.spec} - run \`backstruct fixtures\``); continue }
      const abs = join(ROOT, rec.file)
      if (!existsSync(abs)) { add('back-proof', at, `fixture ${rec.file} is gone - re-run \`backstruct fixtures\``); continue }
      if (!isRegularFile(abs)) { add('back-proof', at, `fixture ${rec.file} is not a regular file - a receipt is a digest of a file, and a pipe has none`); continue }
      const digest = createHash('sha256').update(readFileSync(abs)).digest('hex')
      if (digest !== rec.sha256) add('back-proof', at, `fixture ${rec.file} does not match its receipt (${digest.slice(0, 12)} != ${rec.sha256.slice(0, 12)})`)
    }
    // back-dates / back-proof / back-code / back-silent-alias: the field each
    // kind adds (SPEC 1 section 3). Without it the record cannot be checked.
    if (e.kind === 'surface' && !e.deprecatedIn) add('back-dates', at, 'surface with no deprecatedIn - the warning started at a version, and that version is a date like any other')
    if (e.kind === 'data' && (!e.from || !e.to)) add('back-dates', at, 'data migration with no from/to - a schema move that names neither end cannot be replayed or refused')
    if (e.kind === 'key' && !e.migration) add('back-proof', at, 'key move with no migration - nothing reads the old shape, so nothing proves the move')
    if (e.kind === 'shim' && !(e.code || []).length) add('back-code', at, 'shim with no code - a translation with no file behind it is a promise nobody can read')
    // back-target
    if (e.kind === 'rename' && !e.replace) add('back-target', at, 'rename with no replace - nothing says where the path moved')
    // SPEC section 2 says these two kinds carry no replacement: a shim is the
    // translation and an artifact is the frozen thing, so a `replace` on either
    // points new work at a name the kind does not promise to keep.
    if ((e.kind === 'shim' || e.kind === 'artifact') && e.replace != null) add('back-target', at, `${e.kind === 'artifact' ? 'an artifact' : 'a shim'} carries no replace - it is ${e.kind === 'shim' ? 'the translation itself' : 'the frozen artifact itself'}, not a pointer at its successor`)
    if (e.replace) {
      const rep = String(e.replace).trim()
      if (rep === e.id) add('back-target', at, `replace "${e.replace}" names the entry itself - a replacement is something new work can use instead`)
      else if (dead.has(rep.replace(/^.*\//, '')) || deadWhat.has(rep)) add('back-target', at, `replace "${e.replace}" is itself retired`)
    }
    // back-silent-alias
    if (e.kind === 'alias' && typeof e.resolves !== 'boolean') add('back-silent-alias', at, 'alias with no resolves boolean - an alias that does not say whether it resolves is the ambiguity the kind exists to end')
    else if (e.kind === 'alias' && e.resolves !== false && !(e.userFacing === true || /^-/.test(String(e.what)))) add('back-silent-alias', at, `alias of an owned name must not resolve - it must fail and name ${e.replace}; a user-facing name says so with userFacing: true`)
    // back-tombstone: a retired id cannot still be an entry
    if (dead.has(e.id)) add('back-tombstone', at, `retired in a tombstone but still an entry`)
  }

  // The two forms are not interchangeable: a live annotation on a retired id
  // keeps a shim answering after the registry said it died, and a tombstone
  // annotation on a live id buries something the registry still carries.
  for (const a of annotations) {
    if (a.tomb) {
      if (ids.has(a.id)) add('back-code', a.where, `BACKSTRUCT-TOMBSTONE: ${a.id} is a live entry - the tombstone form belongs to a retired id`)
      else if (!dead.has(a.id)) add('back-code', a.where, `BACKSTRUCT-TOMBSTONE: ${a.id} has no tombstone in the registry`)
    } else if (!ids.has(a.id)) {
      add('back-code', a.where, dead.has(a.id) ? `BACKSTRUCT: ${a.id} is retired - the annotation must be BACKSTRUCT-TOMBSTONE: or gone` : `BACKSTRUCT: ${a.id} has no entry`)
    }
  }

  for (const t of reg.tombstones) {
    const at = `${relOf(REGISTRY)}:${t.id} (tombstone)`
    if (!t.died) add('back-tombstone', at, 'no died version')
    else if (!inScheme(reg.untilScheme, t.died)) add('back-tombstone', at, `died "${t.died}" is not a ${reg.untilScheme} - a tombstone whose date cannot be read cannot be ordered or compared`)
    if (!t.what) add('back-tombstone', at, 'no what - a tombstone has to name the thing that died')
    // A date the scheme cannot read is a finding, not a comparison that quietly
    // does not happen: the tombstone would look dated and judge nothing.
    for (const field of ['since', 'until']) {
      if (t[field] && !inScheme(reg.untilScheme, t[field])) add('back-tombstone', at, `${field} "${t[field]}" is not a ${reg.untilScheme} - a tombstone whose date cannot be read cannot be ordered or compared`)
    }
    if (t.since && t.died && inScheme(reg.untilScheme, t.since) && inScheme(reg.untilScheme, t.died)) {
      const c = order(reg.untilScheme, t.died, t.since)
      if (c !== null && c < 0) add('back-tombstone', at, `died ${t.died} is before since ${t.since} - a thing cannot die before it was carried, and a reader would date its life wrong`)
    }
    if (!('replace' in t) || t.replace === null || String(t.replace).trim() === '') add('back-tombstone', at, 'no replace - a tombstone must say what took its place')
    if (t.died && t.until && inScheme(reg.untilScheme, t.died) && inScheme(reg.untilScheme, t.until)) {
      const c = order(reg.untilScheme, t.died, t.until)
      if (c !== null && c < 0 && !t.decision) add('back-order', at, `retired at ${t.died} before its until ${t.until}, with no decision`)
    }
  }
  // Two runs over the same tree must print the same bytes, so the report is
  // ordered by place and then by gate rather than by walk order.
  // Ordered by place, and a place has a line number: comparing the whole
  // string put `docs/a.md:10` before `docs/a.md:9`, so a report a reader scans
  // top to bottom came out shuffled.
  const placeOf = (w) => {
    const at = String(w).lastIndexOf(':')
    const tail = String(w).slice(at + 1)
    return at > 0 && /^\d+$/.test(tail) ? [String(w).slice(0, at), Number(tail)] : [String(w), null]
  }
  const byPlace = (a, b) => {
    const [pa, la] = placeOf(a.where); const [pb, lb] = placeOf(b.where)
    if (pa !== pb) return pa < pb ? -1 : 1
    if (la !== lb) return la === null ? -1 : lb === null ? 1 : la - lb
    return a.gate.localeCompare(b.gate) || String(a.msg).localeCompare(String(b.msg))
  }
  findings.sort(byPlace)
  return { findings, version, annotations }
}

function render(findings, evidencePath) {
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings, ...(evidencePath ? { evidence: evidencePath } : {}) }, null, 2)); return }
  if (!findings.length) { console.log('backstruct check: PASS (every entry has a date and a proof, and every code claim matches the tree)'); return }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct check: ${findings.length} finding(s) across ${new Set(findings.map((f) => f.gate)).size} gate(s)`)
}

// Why a row is not retirable, in the words of the refusal it would meet. A date
// project is due against today, so a date still ahead is an early death like any
// other; a semver project is due against its version, and a tree that names none
// cannot be placed before or after the date at all.
function notDueReason(reg, e, version, versionKnown, decided = false) {
  if (e.until == null) return 'no until - a record with no date cannot be planned'
  if (!inScheme(reg.untilScheme, e.until)) return `until "${e.until}" is not a ${reg.untilScheme} - nothing can say whether it is due`
  if (!versionKnown && reg.untilScheme !== 'date') return 'not due - the tree names no version to compare'
  // A recorded decision answers the early-death question, not the date: the row
  // is still carried, and "proof still runs" alone sent the reader to delete a
  // proof that would not have made it retirable.
  if (decided) return `not due until ${e.until} - the decision on the record allows an early death`
  return `early death needs --decision (due ${e.until})`
}

function plan(reg) {
  // The gates run anyway (a row's date comparison is theirs), so their findings
  // are reported rather than thrown away: a plan printed over a registry that
  // `check` refuses reads as authoritative, and a row whose proof path is a typo
  // looks retirable for the same reason.
  const { version, findings } = gates(reg)
  // A tree with no version reads as 0.0.0 for the date comparison, but that is
  // not the tree saying it is at 0.0.0: "early death" would be a claim about a
  // version nobody named, so the row says what is actually missing.
  const { known: versionKnown } = projectVersionKnown()
  const rows = []
  for (const e of reg.entries) {
    const c = reg.untilScheme === 'date' ? (String(e.until) <= TODAY ? 1 : -1) : cmp(version, e.until)
    const due = c !== null && c >= 0
    const proofPath = e.proof ? e.proof.split('#')[0] : null
    const proofLive = proofPath ? existsSync(join(ROOT, proofPath)) : false
    const blockers = []
    if (!e.replace) blockers.push('no replace')
    if (proofLive) blockers.push('proof still runs')
    // A row whose entry was never carried yet cannot be retired at this version,
    // and no `--decision` lifts that - so it must not read as an early death.
    const now = reg.untilScheme === 'date' ? TODAY : version
    const beforeBirth = (reg.untilScheme === 'date' || versionKnown) && e.since && inScheme(reg.untilScheme, e.since) && (order(reg.untilScheme, now, e.since) ?? 0) < 0
    if (beforeBirth) blockers.push(`the tree is at ${now}, before since ${e.since} - nothing can be retired before it was carried`)
    else if (!due) blockers.push(notDueReason(reg, e, version, versionKnown, Boolean(e.decision)))
    rows.push({ id: e.id, kind: e.kind, until: e.until, due, proofLive, blocked: blockers.length ? blockers.join('; ') : null })
  }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: true, findings, entries: rows }, null, 2)); return }
  const ready = rows.filter((r) => r.due && !r.blocked)
  console.log(`backstruct plan: ${ready.length} retirable now, ${rows.length - ready.length} carried${findings.length ? ` (the registry has ${findings.length} finding(s) - run backstruct check)` : ''}`)
  const width = Math.max(4, ...rows.map((r) => r.id.length))
  for (const r of rows) {
    // A carried row says why, and a row is only RETIRE when both are true: a
    // date that has not arrived is not a blocker retire would raise, but it is
    // still the reason the row is not retirable.
    const why = r.blocked ?? (r.due ? null : 'not due yet')
    console.log(`  ${r.due && !r.blocked ? 'RETIRE  ' : 'carried '} ${r.id.padEnd(width)} ${r.kind.padEnd(9)} until ${String(r.until).padEnd(9)}${why ? ` - ${why}` : ''}`)
  }
}

// "Who still touches this" is not only the id: a path, a proof, a fixture spec,
// the file an annotation sits in, or the person who owns it are all ways to
// arrive at the same record. `fold` is identity for the search and lowercase for
// the hint a case-mismatched query earns.
// A decision reference and the dates are records too: "which decision retired
// this" and "what dies at 2.0.0" are questions the tool answers in its output,
// so `trace` has to be able to find them - it said "nobody wrote it down" about
// a decision the tombstone carried in its own text.
const TRACE_FIELDS = ['id', 'what', 'replace', 'why', 'owner', 'retiredBy', 'approver', 'migration', 'decision', 'died', 'since', 'until']
function traceReasons(h, needle, annotations, fold = String) {
  const n = fold(needle)
  const hit = (v) => v != null && fold(v).includes(n)
  const matched = []
  for (const k of TRACE_FIELDS) if (hit(h[k])) matched.push(k)
  for (const c of h.code || []) if (hit(c)) matched.push(`code ${c}`)
  if (hit(h.proof)) matched.push(`proof ${h.proof}`)
  for (const f of h.fixtures || []) if (hit(`${f.registry}:${f.spec}`)) matched.push(`fixture ${f.registry}:${f.spec}`)
  for (const a of annotations) if (a.id === h.id && hit(a.where)) matched.push(`annotation ${a.where}`)
  return matched
}

function trace(reg, q) {
  const { found: annotations } = scanAnnotations(reg)
  const all = [
    ...reg.entries.map((e) => ({ ...e, state: 'live' })),
    ...reg.tombstones.map((t) => ({ ...t, state: 'retired' })),
  ]
  const hits = all
    .map((h) => ({ ...h, matched: traceReasons(h, q, annotations) }))
    .filter((h) => h.matched.length)
  if (JSON_OUT) { console.log(JSON.stringify({ ok: true, matches: hits }, null, 2)); return }
  if (!hits.length) {
    // A case-mismatched query is the one miss the tool can explain: the record
    // is there, the search is exact. Saying "nobody wrote it down" here would be
    // false, and a false answer is the thing this verb exists to prevent.
    const near = all.filter((h) => traceReasons(h, q, annotations, (v) => String(v).toLowerCase()).length)
    if (near.length) console.log(`backstruct trace: nothing matches "${q}" - the search is case-sensitive; ignoring case it matches ${near.length} record(s): ${near.map((h) => h.id).join(', ')}`)
    else console.log(`backstruct trace: nothing knows "${q}" - which is not the same as it never existed, it means nobody wrote it down`)
    return
  }
  for (const h of hits) {
    const line = `${h.state === 'retired' ? 'died' : 'live'} ${h.id}: ${h.what ?? '?'} -> ${h.replace ?? 'nothing'}${h.state === 'retired' ? ` (died ${h.died}, ${h.decision || 'no decision recorded'})` : ` until ${h.until}`}`
    console.log(`${line} [${h.matched.join(', ')}]`)
  }
}

function retire(reg, id) {
  // The id is the operand: an unknown one is answered first, or a typo costs
  // two round trips - add --version, then learn the entry was never there.
  const i = reg.entries.findIndex((e) => e.id === id)
  if (i < 0) die(`no entry "${id}" - try \`backstruct trace ${id}\``)
  const version = flag('--version')
  if (typeof version !== 'string' || !version) usage('retire needs --version <the version that removes it>')
  const dated = inScheme(reg.untilScheme, version)
  if (!dated) usage(`--version "${version}" is not a ${reg.untilScheme} - a tombstone is dated in the project's own scheme`)
  if (!reg.entries[i].replace) refuse(`${id} has no replace - a tombstone must say what took its place; add one to the entry first`)
  const e = reg.entries[i]
  const approver = flag('--approver')
  // An identity is the handle, and a handle has one spelling: `@Dhaupin`,
  // `@dhaupin` and `dhaupin` are one person on GitHub, and a capital letter used
  // to sign your own retirement past this refusal.
  const samePerson = (a, b) => String(a ?? '').trim().replace(/^@/, '').toLowerCase() === String(b ?? '').trim().replace(/^@/, '').toLowerCase()
  if (approver && e.owner && samePerson(approver, e.owner)) refuse(`${id}: the approver must differ from the owner (${e.owner}) - separation of duties, SPEC 1 section 7.5, and a handle is the same person in any case or with or without the @`)
  const proofPath = e.proof ? e.proof.split('#')[0] : null
  if (proofPath && existsSync(join(ROOT, proofPath)) && !has('--force')) refuse(`proof ${proofPath} still exists - the old path is still exercised; delete the proof first, or --force`)
  // The entry may already record why it is carried past its date; that record is
  // the one the tombstone keeps, so it is not asked for twice and not lost.
  const decision = flag('--decision', e.decision ?? null)
  // `check` refuses a tombstone that died before its entry was carried, so the
  // verb that writes the tombstone refuses it too: `retire --version 1.0.0` on an
  // entry with `since: 1.2.0` wrote a ledger its own gate redded, and said success.
  if (e.since && inScheme(reg.untilScheme, e.since) && (order(reg.untilScheme, version, e.since) ?? 0) < 0) refuse(`${id} was carried from ${e.since}; dying at ${version} is before it existed - a tombstone cannot die before its entry was born`)
  const early = e.until && inScheme(reg.untilScheme, e.until) && (order(reg.untilScheme, version, e.until) ?? 0) < 0
  if (early && !decision) refuse(`${id} is due at ${e.until}; dying at ${version} is early, and an early death needs --decision <ref> - the record is why the date moved`)
  reg.tombstones.push({ id: e.id, kind: e.kind, what: e.what, replace: e.replace ?? null, since: e.since ?? null, until: e.until ?? null, died: version, decision, retiredBy: flag('--by', e.owner ?? null), approver: approver || undefined, proof: e.proof ?? null, why: flag('--why', e.why ?? null) })
  reg.entries.splice(i, 1)
  // A torn registry loses the whole ledger, so the new one lands in one rename.
  const target = existsSync(REGISTRY) && lstatSync(REGISTRY).isSymbolicLink() ? realpathSync(REGISTRY) : REGISTRY
  const tmp = `${target}.tmp-${process.pid}`
  // A retire is a two-record edit to a file a person maintains, so the file
  // keeps the indent it already uses: rewriting every line buries the change.
  const indent = (existsSync(target) ? readFileSync(target, 'utf8').match(/^([ \t]+)"/m) : null)?.[1] ?? '  '
  try {
    writeFileSync(tmp, `${JSON.stringify(reg, null, indent)}\n`)
    renameSync(tmp, target)
  } catch (err) {
    if (existsSync(tmp)) unlinkSync(tmp)
    die(`cannot write ${relOf(REGISTRY)} (${err.message}) - the registry is unchanged`)
  }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: true, retired: reg.tombstones[reg.tombstones.length - 1] }, null, 2)); return }
  console.log(`backstruct retire: ${id} died at ${version}; tombstone written`)
  console.log(`  next: leave BACKSTRUCT-TOMBSTONE: ${id} -> ${e.replace ?? 'nothing'}, died ${version} where the code was, and a stub at the old URL`)
}

// The page is generated from repo content and published, so a registry value is
// text to render, never markup to run: one pipe would break a markdown cell and
// one tag would run on the page.
const esc = (v) => String(v ?? '-').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// A registry value is text to render, never markup to run. The table cells were
// escaped; the frontmatter was not, and a plain YAML scalar cannot carry ": "
// at all - `project: "a: b"` wrote `title: /back - what a: b still carries...`,
// which is a ScannerError the page build refuses, from a page command that
// exited 0. Quoting makes every value a scalar; the three separators a YAML 1.1
// parser reads as line breaks are escaped rather than left to fold.
const yamlStr = (v) => JSON.stringify(String(v)).replace(/[\u0085\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
// A markdown cell: the pipes keep the table's shape, and the brackets keep a
// `why` from turning into a link (or an image) on the rendered page. The HTML
// renderer escapes for HTML and needs neither.
const cell = (v) => esc(v).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').replace(/\[/g, '\\[').replace(/\]/g, '\\]')

// A file where a directory belongs is the tree's shape, not a tool bug: the
// message says which path is in the way instead of printing an errno.
function mkdirOr(p, what) {
  try { mkdirSync(p, { recursive: true }) } catch (e) {
    die(`cannot write ${relOf(p)} for ${what} (${e.code ?? e.message}) - a file is in the way, or the directory is not writable`)
  }
}

function page(reg) {
  const dir = join(ROOT, 'back')
  const mdDefault = join(dir, 'index.md')
  const live = reg.entries.map((e) => `| \`${cell(e.id)}\` | ${cell(e.kind)} | ${cell(e.what)} | ${cell(e.replace ?? '-')} | ${cell(e.until)} | ${cell(e.why ?? '-')} |`).join('\n')
  const dead = reg.tombstones.map((t) => `| \`${cell(t.id)}\` | ${cell(t.kind)} | ${cell(t.what)} | ${cell(t.replace ?? '-')} | ${cell(t.died)} | ${cell(t.decision ?? '-')} |`).join('\n')
  // The H1 and the frontmatter title are one string: the page's own name is the
  // name in the nav and the tab, and two spellings of it is a claim that drifts.
  const title = `/back - what ${reg.project} still carries, and what it has retired`
  const body = `# ${title}

Generated by \`backstruct page\`. Do not edit: the registry is \`back.json\`, this page is its human face.

## Carried (dies on the date)

| id | kind | what | replace | until | why |
| --- | --- | --- | --- | --- | --- |
${live || '| none | - | - | - | - | - |'}

## Tombstones (already dead - an old name still answers here)

| id | kind | what | replace | died | decision |
| --- | --- | --- | --- | --- | --- |
${dead || '| none | - | - | - | - | - |'}

${reg.tombstones.length ? 'A tombstone is append-only: it is never edited, only superseded. If you are reading this because something you used has gone, the row above names what took its place and the version it left in.' : 'Nothing has been retired yet.'}
`
  const mdOut = flag('--md')
  const htmlOut = flag('--html')
  // The page is generated output, and the registry is the only copy of the
  // ledger: `page --md back.json` used to overwrite it with a markdown table.
  // The tool's own cache is off limits for the same reason - it is the tool's.
  const cache = join(ROOT, '.backstruct')
  // A write follows a symlink, so every comparison here is made on the file the
  // write would land on, not on the path it spells: `back/index.md -> ../back.json`
  // overwrote the ledger and printed `wrote back/index.md`, and the lexical
  // registry test could not see it.
  // A link that dangles still lands somewhere, so the resolution cannot depend on
  // the file existing: `a.html -> shared.html` and `b.html -> shared.html` were
  // two names for one file, and both writes reported success.
  const canon = (p) => {
    let at = resolve(p)
    for (let hop = 0; hop < 32; hop++) {
      let next = at
      try { next = realpathSync(at) } catch { try { next = resolve(dirname(at), readlinkSync(at)) } catch { /* not a link */ } }
      if (next === at) break
      at = next
    }
    return at
  }
  const guard = (p) => {
    const abs = resolve(p)
    // A page is a file in this repo (back/index.md, docs/back.md). `--md ../x`
    // wrote outside the tree and reported success, so the docs never updated
    // and nothing said so.
    const rel = relative(ROOT, abs)
    if (rel.startsWith('..') || isAbsolute(rel)) die(`${abs} is outside the tree - a generated page is a file in this repo, so --md and --html name a path inside it`)
    // A page is written, so a symlink in the path is a write outside the tree
    // that the lexical test above cannot see: `docs/back.md -> ~/.bashrc` would
    // have been followed and overwritten.
    if (escapesTree(abs)) die(`${relOf(abs)} is a link out of the tree - a generated page is written inside it, and a symlink would carry the write elsewhere`)
    const target = canon(abs)
    if (target === canon(resolve(REGISTRY))) die(`${relOf(abs)} is the registry${target === abs ? '' : ` (through a link to ${relOf(target)})`} - a generated page cannot overwrite the ledger`)
    // The version every date is judged against lives in the manifest, so a page
    // written over it turns a clean run into "no version" with the tool's own
    // output - and reported it as a page it wrote.
    if (target === canon(join(ROOT, 'package.json'))) die(`${relOf(abs)} is the version manifest - the gates read the tree's version from it, so a generated page cannot overwrite it`)
    const cacheAt = canon(cache)
    if (target === cacheAt || target.startsWith(`${cacheAt}${sep}`)) die(`${relOf(abs)} is inside ${relOf(cache)} - that directory is the tool's own cache`)
    // The write is made after this guard returns, and a write into a pipe blocks
    // until a reader appears: `page --md back/fifo.md` printed nothing and never
    // returned.
    // The write follows a link and the report does not: `--md outdir/x.md` with
    // `outdir -> docs` wrote docs/x.md and printed `wrote outdir/x.md`, so the
    // file the tool named is not the file it wrote. A page is written to a file,
    // and the run says which one - so the link has to be named as the file it is,
    // or refused here. `existsSync` decides which canon() answers: a real file
    // resolves whole, a file not yet written resolves by its directory.
    const lands = existsSync(abs) ? target : join(canon(dirname(abs)), basename(abs))
    if (lands !== abs) die(`${relOf(abs)} is a link to ${relOf(lands)} - a generated page reports the file it wrote, so name that file: ${JSON.stringify(relOf(lands))}`)
    if (isPipe(target)) die(`${relOf(abs)} is not a regular file - a generated page is written to a file, and a write into a pipe blocks until a reader appears`)
  }
  const mdPath = mdOut ? resolve(ROOT, mdOut) : null
  const htmlPath = htmlOut ? resolve(ROOT, htmlOut) : null
  guard(mdDefault)
  if (mdPath) guard(mdPath)
  if (htmlPath) guard(htmlPath)
  if (mdPath && htmlPath && canon(mdPath) === canon(htmlPath)) die('--md and --html name the same file - one file cannot be both')
  // A directory where a page belongs threw EISDIR through the top-level handler:
  // "this is a bug in backstruct" for a tree with a stray directory in it.
  const writePage = (p2, text) => {
    try { writeFileSync(p2, text) } catch (e) {
      die(`cannot write ${relOf(p2)} (${e.code ?? e.message}) - a page is a file, and a directory or an unwritable path cannot hold one`)
    }
  }
  mkdirOr(dir, 'the /back page')
  const wrote = [relOf(mdDefault)]
  writePage(mdDefault, body)
  if (mdPath) {
    const front = `---\npermalink: back/\nlayout: default\ntitle: ${yamlStr(title)}\ndescription: ${yamlStr(`What ${reg.project} still carries for compatibility, and what it has retired. Generated from back.json by backstruct page - do not edit.`)}\nnav_order: 3\n---\n\n`
    mkdirOr(dirname(mdPath), 'the markdown page')
    writePage(mdPath, front + body)
    wrote.push(relOf(mdPath))
  }
  if (htmlPath) wrote.push(relOf(htmlPath))
  const done = () => {
    if (JSON_OUT) { console.log(JSON.stringify({ ok: true, wrote, entries: reg.entries.length, tombstones: reg.tombstones.length }, null, 2)); return }
    for (const w of wrote) console.log(`backstruct page: wrote ${w}`)
    console.log(`backstruct page: ${reg.entries.length} carried, ${reg.tombstones.length} tombstones`)
  }
  if (!htmlOut) { done(); return }
  const tr = (cells, strong = -1) => `<tr>${cells.map((c, i) => `<td>${i === 0 ? `<code>${esc(c)}</code>` : i === strong ? `<strong>${esc(c)}</strong>` : esc(c)}</td>`).join('')}</tr>`
  const liveRows = reg.entries.map((e) => tr([e.id, e.kind, e.what, e.replace ?? '-', e.until, e.why ?? '-'])).join('\n')
  const deadRows = reg.tombstones.map((t) => tr([t.id, t.kind, t.what, t.replace ?? '-', t.died, t.decision ?? '-'], 4)).join('\n')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>/back - ${esc(reg.project)}</title>
<style>
:root{--paper:#fbfaf7;--surface:#fff;--ink:#1b1a17;--ink-soft:#5b5850;--line:#e3ded2;--accent:#8a5a2b;--moss:#3f6b4a}
@media (prefers-color-scheme:dark){:root{--paper:#14130f;--surface:#1c1a15;--ink:#efeae0;--ink-soft:#a9a396;--line:#332f26;--accent:#d8a05c;--moss:#8fbf9c}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:56rem;margin:0 auto;padding:4rem 1.5rem 6rem}
pre{background:var(--surface);border:1px solid var(--line);border-radius:.5rem;padding:1rem 1.25rem;overflow-x:auto;font-size:.86rem;line-height:1.7}
pre code{font-size:1em}
h1{font-size:2rem;line-height:1.15;margin:0 0 .5rem;letter-spacing:-.02em}
p.lede{color:var(--ink-soft);margin:0 0 3rem;max-width:42rem}
h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;color:var(--accent);margin:3rem 0 .75rem}
table{width:100%;border-collapse:collapse;font-size:.94rem;background:var(--surface);border:1px solid var(--line);border-radius:.5rem;overflow:hidden}
th,td{text-align:left;padding:.6rem .75rem;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.72rem;text-transform:uppercase;letter-spacing:.08em;color:var(--ink-soft);font-weight:600}
tr:last-child td{border-bottom:0}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.86em}
.note{margin-top:2.5rem;padding:1rem 1.25rem;border-left:3px solid var(--moss);background:var(--surface);color:var(--ink-soft);font-size:.92rem}
footer{margin-top:4rem;color:var(--ink-soft);font-size:.82rem}
a{color:var(--accent)}
</style></head><body><main>
<h1>/back</h1>
<p class="lede">What <strong>${esc(reg.project)}</strong> still carries for compatibility's sake, and what it has retired. Generated by <code>backstruct page</code> from <code>back.json</code> - never hand-edited.</p>
<pre><code>npm i -D backstruct          # or: node bin/backstruct.mjs
backstruct check             # seven gates: dates, code, proofs, targets, aliases, order, tombstones
backstruct plan              # what is retirable now, and what blocks each
backstruct page --html out/index.html</code></pre>
<h2>Carried (dies on the date)</h2>
<table><thead><tr><th>id</th><th>kind</th><th>what</th><th>replace</th><th>until</th><th>why</th></tr></thead><tbody>
${liveRows || '<tr><td colspan="6">nothing carried</td></tr>'}
</tbody></table>
<h2>Tombstones (already dead - an old name still answers here)</h2>
<table><thead><tr><th>id</th><th>kind</th><th>what</th><th>replace</th><th>died</th><th>decision</th></tr></thead><tbody>
${deadRows || '<tr><td colspan="6">nothing retired yet</td></tr>'}
</tbody></table>
<div class="note">A tombstone is append-only: never edited, only superseded. If something you used has gone, its row names what took its place and the version it left in. Spec: <a href="https://github.com/dhaupin/backstruct/blob/main/SPEC.md">SPEC 1</a>.</div>
<footer>backstruct ${esc(TOOL_VERSION)} - SPEC ${esc(reg.spec)} - the rewind schema</footer>
</main></body></html>
`
  mkdirOr(dirname(htmlPath), 'the html page')
  writePage(htmlPath, html)
  done()
}

const FIXTURE_DIR = () => {
  const dir = resolve(ROOT, flag('--dir', '.backstruct/fixtures'))
  if (relative(ROOT, dir).startsWith('..') || isAbsolute(relative(ROOT, dir))) usage(`--dir ${relOf(dir)} is outside the tree - fixtures are materialized into the repo that declares them`)
  if (escapesTree(dir)) usage(`--dir ${relOf(dir)} is a link out of the tree - fixtures are materialized into the repo that declares them`)
  return dir
}
function fixtureReceipt() {
  const p = join(FIXTURE_DIR(), 'receipt.json')
  // The catch below tests `isRegularFile` for a directory, and it is the right
  // test - but a pipe never reaches it: the read it guards is what blocks.
  if (isPipe(p)) die(`${relOf(p)} is not a regular file - the receipt is the evidence for the artifacts beside it, and a pipe carries none`)
  let raw
  try { raw = readFileSync(p, 'utf8') } catch (e) {
    if (e.code === 'ENOENT') return { fixtures: {} }
    if (e.code === 'EISDIR' || !isRegularFile(p)) die(`${relOf(p)} is not a regular file - the receipt is the evidence for the artifacts beside it`)
    die(`cannot read ${relOf(p)} (${e.code ?? e.message}) - the receipt is the evidence for the artifacts beside it`)
  }
  let parsed
  try { parsed = JSON.parse(raw) } catch (e) {
    // An unreadable receipt is not an empty one: the prune below deletes every
    // artifact the receipt does not account for, so reading a corrupt file as
    // "nothing was ever materialized" would destroy the evidence silently.
    die(`${relOf(p)} is not valid JSON (${e.message}) - the receipt is the evidence for the artifacts beside it; repair or remove it by hand`)
  }
  // A receipt is an object carrying one map. `5`, `null` and `[]` are valid JSON
  // and each crashed the reader on `Object.hasOwn(undefined, ...)`, which is a
  // bug report against the tool for a file the tree broke; reading them as an
  // empty receipt instead would let the prune delete the artifacts beside them.
  const shaped = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
  const fixtures = shaped && parsed.fixtures && typeof parsed.fixtures === 'object' && !Array.isArray(parsed.fixtures) ? parsed.fixtures : null
  if (!fixtures) die(`${relOf(p)} is not a receipt - a receipt is {"fixtures": {"<entry>:<registry>:<spec>": {"file", "sha256"}}}, and reading this as "nothing was materialized" would let the prune delete the artifacts beside it; repair or remove it by hand`)
  // A receipt names files in the cache beside it. One that points elsewhere is
  // not this cache's receipt, and the prune would act on a directory it cannot
  // account for.
  const dir = FIXTURE_DIR()
  for (const [key, rec] of Object.entries(fixtures)) {
    const file = typeof rec?.file === 'string' ? resolve(ROOT, rec.file) : null
    if (!file || relative(dir, file).startsWith('..')) die(`${relOf(p)} names ${JSON.stringify(rec?.file)} for ${key}, which is not in ${relOf(dir)} - the receipt and the artifacts beside it are one record; repair or remove it by hand`)
  }
  return parsed
}

// A package manager's reason is never the first line it prints (a bare code)
// and never the last (the path to its log). Prefer the line that reads like a
// sentence - "no matching version", "not found" - and fall back to the longest
// one, which is the sentence in every npm and pip failure this has seen.
function whyFailed(r, bin) {
  if (r.error && r.error.code === 'ENOENT') return `${bin} is not on PATH`
  const lines = `${r.stderr || ''}\n${r.stdout || ''}`
    .split('\n').map((l) => l.trim().replace(/^npm error /, '').replace(/^ERROR: /, '')).filter(Boolean)
    // npm prints its own stack, and the longest line of it is a node internal:
    // the reader needs the sentence, not the frame.
    .filter((l) => !/^at /.test(l) && !/^code [A-Z0-9]+$/.test(l) && !/^A complete log/.test(l)
      && !/^If you are behind a proxy/.test(l) && !/^[{}]$/.test(l) && !/^(code|errno|syscall|address|port|type)\b:? /.test(l))
  const wanted = [
    /(no matching version|not found|E404|ETARGET|could not|does not exist|no such|cannot|unable to)/i,
    /(failed, reason:|network|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|timed out|proxy)/i,
  ]
  for (const re of wanted) { const hit = lines.find((l) => re.test(l)); if (hit) return hit }
  return lines[0] || `${bin} exited ${r.status} with no output`
}

// A fixture is the old version itself, materialized and digested. The receipt is
// what makes it checkable offline: the artifact plus the digest it had when it
// arrived. An unreachable past is a finding, not a skip.
function fixtures(reg) {
  const dir = FIXTURE_DIR()
  mkdirOr(dir, 'the fixture cache')
  // A prune is a delete, so the cache may only hold what this tool writes: the
  // receipt and one `<id>--<registry>--<spec>` directory per fixture. Anything
  // else means --dir pointed somewhere else, and `--dir .` would take the tree
  // with it.
  const ours = (name) => name === 'receipt.json' || /^[a-z][a-z0-9-]{2,40}--[A-Za-z0-9._-]+--/.test(name)
  const foreign = readdirSync(dir).filter((n) => !ours(n))
  if (foreign.length) {
    usage(`${relOf(dir)} holds ${foreign.slice(0, 3).join(', ')}${foreign.length > 3 ? ', ...' : ''} - that is not a fixture cache, and the prune would delete it; point --dir at an empty directory or the one \`fixtures\` already wrote`)
  }
  const receipt = fixtureReceipt()
  // A receipt for a fixture nobody declares any more is not evidence, it is junk
  // that keeps its directory alive. A declared fixture whose re-run failed keeps
  // its receipt: an offline tree must not lose the proof it already has.
  const declared = new Set(reg.entries.flatMap((e) => (e.fixtures || []).map((f) => `${e.id}:${f.registry}:${f.spec}`)))
  for (const k of Object.keys(receipt.fixtures)) if (!declared.has(k)) delete receipt.fixtures[k]
  const findings = []
  const made = []
  for (const e of reg.entries) {
    for (const f of e.fixtures || []) {
      // One directory per fixture, not per registry: two versions of one package
      // in the same entry would otherwise share a directory and a tarball.
      const id = `${e.id}--${f.registry}--${String(f.spec).replace(/[^A-Za-z0-9._-]+/g, '-')}`
      const target = join(dir, id)
      // Materialize into a staging directory and move it into place only when it
      // worked: a failed re-run must leave the artifact and receipt it already had,
      // and whatever the pack writes is the only thing that ends up in `target`.
      const staging = `${target}.staging`
      // Every way out of this fixture removes its staging directory: a failed
      // run leaves the artifact and receipt it already had, and nothing else.
      const failed = (msg) => { findings.push({ gate: 'back-proof', where: `back.json:${e.id}`, msg }); rmSync(staging, { recursive: true, force: true }) }
      rmSync(staging, { recursive: true, force: true })
      mkdirOr(staging, 'the fixture cache')
      const spec = String(f.spec ?? '')
      if (!spec || spec.startsWith('-') || /\s/.test(spec)) { failed(`fixture spec ${JSON.stringify(f.spec)} is not a package spec - a spec is never a flag`); continue }
      const args = f.registry === 'npm' ? ['pack', '--pack-destination', staging, '--loglevel=error', '--', spec]
        : f.registry === 'pypi' ? ['download', '-d', staging, '--no-deps', '-q', spec]
        : null
      if (!args) { failed(`registry ${f.registry} is not supported yet (npm, pypi)`); continue }
      const bin = f.registry === 'npm' ? 'npm' : 'pip'
      // A fixture is a write verb: inheriting an ambient `npm publish --dry-run`
      // would turn materialization into a silent no-op.
      const env = { ...process.env }
      delete env.npm_config_dry_run
      const r = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', env })
      if (r.status !== 0) { failed(`cannot materialize ${f.registry}:${f.spec} - ${whyFailed(r, bin)}`); continue }
      const file = readdirSync(staging).filter((x) => /\.(tgz|whl|tar\.gz)$/.test(x) && isRegularFile(join(staging, x))).pop()
      if (!file) { failed(`${bin} produced nothing for ${f.spec}`); continue }
      const digest = createHash('sha256').update(readFileSync(join(staging, file))).digest('hex')
      rmSync(target, { recursive: true, force: true })
      renameSync(staging, target)
      receipt.fixtures[`${e.id}:${f.registry}:${f.spec}`] = { file: relative(ROOT, join(target, file)), sha256: digest, resolvedAt: TODAY }
      made.push({ id: e.id, registry: f.registry, spec: f.spec, file: relative(ROOT, join(target, file)), sha256: digest })
      if (!JSON_OUT) console.log(`fixtures: ${e.id} <- ${f.registry}:${f.spec} (${file}, ${digest.slice(0, 12)})`)
    }
  }
  const keep = new Set(Object.values(receipt.fixtures).map((r) => relative(dir, resolve(ROOT, r.file)).split(sep)[0]))
  for (const entry of readdirSync(dir)) if (entry !== 'receipt.json' && !keep.has(entry)) rmSync(join(dir, entry), { recursive: true, force: true })
  writeFileSync(join(dir, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`)
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings, materialized: made }, null, 2)); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct fixtures: ${Object.keys(receipt.fixtures).length} materialized, ${findings.length} finding(s)`)
  return findings
}

// The evidence bundle: the registry, its receipts, and the run's findings,
// copied into one directory with a digest per file. An auditor recomputes the
// digests with sha256sum; no server, account, or network is involved.
const BUNDLE_FILES = ['back.json', 'receipts/fixtures.json', 'report.json', 'manifest.json', 'SHA256SUMS']

function evidence(reg, findings) {
  const out = flag('--evidence')
  if (!out) usage('--evidence needs a directory')
  const dir = resolve(ROOT, out)
  if (relative(ROOT, dir).startsWith('..') || isAbsolute(relative(ROOT, dir))) usage(`--evidence ${relOf(dir)} is outside the tree - a bundle is written into the repo it audits`)
  if (escapesTree(dir)) usage(`--evidence ${relOf(dir)} is a link out of the tree - a bundle is written into the repo it audits`)
  // `.backstruct` is the tool's own cache, and the fixture prune owns everything
  // in it: a bundle written to `.backstruct/fixtures/audit` made `fixtures`
  // refuse the whole cache until someone moved it.
  const cacheDir = resolve(ROOT, '.backstruct')
  if (dir === cacheDir || dir.startsWith(`${cacheDir}${sep}`)) usage(`--evidence ${relOf(dir)} is inside ${relOf(cacheDir)} - that directory is the tool's own cache, and a bundle the tree carries does not live in it`)
  if (existsSync(dir) && !statSync(dir).isDirectory()) usage(`--evidence ${relOf(dir)} is a file - the bundle needs a directory`)
  if (existsSync(dir)) {
    const stray = walk(dir).map((f) => relative(dir, f).split(sep).join('/')).filter((f) => !BUNDLE_FILES.includes(f))
    if (stray.length) usage(`${relOf(dir)} holds files this bundle does not own (${stray.slice(0, 3).join(', ')}${stray.length > 3 ? ', ...' : ''}) - point --evidence at an empty directory`)
    // A bundle owns exactly these names, and it replaces them with files. A
    // directory standing in one of them made `unlinkSync` throw EISDIR, which the
    // top-level handler reported as a bug in the tool.
    const blocked = BUNDLE_FILES.filter((f) => existsSync(join(dir, f)) && !isRegularFile(join(dir, f)))
    if (blocked.length) usage(`${relOf(join(dir, blocked[0]))} is not a regular file - the bundle owns ${BUNDLE_FILES.length} names, and a directory cannot be replaced by one of them`)
    for (const f of BUNDLE_FILES) { const stale = join(dir, f); if (existsSync(stale)) unlinkSync(stale) }
  }
  mkdirOr(dir, 'the evidence bundle')
  const files = []
  const put = (name, body) => {
    const target = join(dir, name)
    mkdirOr(dirname(target), 'the evidence bundle')
    writeFileSync(target, body)
    files.push({ name, sha256: createHash('sha256').update(body).digest('hex') })
  }
  put('back.json', readFileSync(REGISTRY))
  const receipt = join(FIXTURE_DIR(), 'receipt.json')
  if (existsSync(receipt) && isRegularFile(receipt)) put('receipts/fixtures.json', readFileSync(receipt))
  const { version: treeVersion, known: versionKnown } = projectVersionKnown()
  // The bundle copies the registry as `back.json`, so the name it had in the tree
  // is lost - and with it the prefix of every finding's `where`. A tree that
  // names its registry `alt.json` cut a bundle that could never re-run clean.
  const report = { project: reg.project, spec: reg.spec, registry: relOf(REGISTRY), version: versionKnown ? treeVersion : null, at: TODAY, ok: findings.length === 0, findings }
  put('report.json', `${JSON.stringify(report, null, 2)}\n`)
  const manifest = { spec: reg.spec, project: reg.project, version: versionKnown ? treeVersion : null, generatedAt: TODAY, tool: { name: 'backstruct', version: TOOL_VERSION }, files }
  const manifestBody = `${JSON.stringify(manifest, null, 2)}\n`
  writeFileSync(join(dir, 'manifest.json'), manifestBody)
  // The manifest cannot list its own digest, so SHA256SUMS carries it: the
  // bundle's claim is otherwise the one document an auditor cannot check.
  const sums = [...files, { name: 'manifest.json', sha256: createHash('sha256').update(manifestBody).digest('hex') }]
  writeFileSync(join(dir, 'SHA256SUMS'), `${sums.map((f) => `${f.sha256}  ${f.name}`).join('\n')}\n`)
  if (!JSON_OUT) console.log(`backstruct evidence: wrote ${relOf(dir)} (${sums.length + 1} file(s); verify with \`cd ${relOf(dir)} && sha256sum -c SHA256SUMS\`)`)
  return relOf(dir)
}

// verify: the bundle's claim, re-judged.
//
// `sha256sum -c` proves the files are the ones the manifest names. It cannot
// prove the report is what this tool says about this tree: a report.json edited
// to `ok: true` with its digests recomputed passes every hash check ever
// written. So verify judges three things a digest cannot:
//
//   1. the bundle's own arithmetic - SHA256SUMS against the bytes, the manifest
//      against SHA256SUMS, and the manifest against the report;
//   2. that the bundle describes THIS tree - the registry and receipt it copied
//      must still be the tree's, or the report is about a tree that moved;
//   3. a second run - `check --today <the bundle's day>` in a fresh process,
//      compared finding for finding with the recorded report. The bundle's own
//      date is used because dueness moves with the clock: a bundle from
//      yesterday re-judged today would differ for a reason that is not a defect.
//
// No signature, no trust anchor: verify binds a bundle to a run, not to a
// person. It says REPRODUCED, never "authentic".
const VERIFY_FILES = ['back.json', 'report.json', 'manifest.json', 'SHA256SUMS']

function verify() {
  const dirArg = positional[1]
  if (!dirArg) usage('verify needs a bundle directory - the one --evidence wrote')
  const dir = resolve(process.cwd(), dirArg)
  if (!existsSync(dir)) die(`verify: ${relOf(dir)} does not exist`)
  if (!statSync(dir).isDirectory()) die(`verify: ${relOf(dir)} is a file - a bundle is a directory`)
  const findings = []
  const add = (gate, where, msg) => findings.push({ gate, where, msg })
  const sha = (buf) => createHash('sha256').update(buf).digest('hex')

  const bodies = {}
  for (const name of VERIFY_FILES) {
    const p = join(dir, name)
    if (!existsSync(p) || !isRegularFile(p)) { add('bundle-missing', name, 'the bundle does not carry this file'); continue }
    bodies[name] = readFileSync(p)
  }
  if (!bodies['SHA256SUMS']) {
    for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
    console.log(`backstruct verify: ${findings.length} finding(s)`)
    process.exit(1)
  }

  // 1. The digests, and the manifest that carries them.
  const listed = new Map()
  const sumsText = bodies['SHA256SUMS'].toString('utf8')
  // A checkout or an editor that rewrote the file with CRLF endings made every
  // line malformed, and the cascade read as nine defects: the sums, the stray
  // files, the manifest. The digests are fine; the endings are the one cause.
  if (sumsText.includes('\r\n')) add('bundle-sums', 'SHA256SUMS', 'uses CRLF line endings - the digests still agree, but `sha256sum -c` reads every line as malformed; the bundle is written with \\n')
  for (const raw of sumsText.split('\n')) {
    const line = raw.replace(/\r$/, '')
    if (!line.trim()) continue
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line)
    if (!m) { add('bundle-sums', 'SHA256SUMS', `line ${JSON.stringify(line.slice(0, 80))} is not "<sha256>  <file>"`); continue }
    if (listed.has(m[2])) add('bundle-sums', 'SHA256SUMS', `${m[2]} is listed twice - a file with two digests is not evidence`)
    listed.set(m[2], m[1])
  }
  // The listing cannot be `walk`: it skips symlinks, so a bundle carrying one
  // reported REPRODUCED while `extra.txt -> /etc/hostname` sat in it, and a
  // bundle whose `back.json` was a link to the live tree verified as a copy of
  // that tree. A bundle is bytes, not pointers.
  const present = []
  const collect = (d) => {
    let ents
    try { ents = readdirSync(d, { withFileTypes: true }) } catch { return }
    for (const e of ents) {
      const full = join(d, e.name)
      const name = relative(dir, full).split(sep).join('/')
      if (e.isSymbolicLink()) present.push({ name, link: true })
      else if (e.isDirectory()) collect(full)
      else present.push({ name, link: false })
    }
  }
  collect(dir)
  for (const { name, link } of present) {
    if (link) { add('bundle-stray', name, 'is a symlink - a bundle carries the bytes, not a pointer to them'); continue }
    // SHA256SUMS cannot carry its own digest, which is why the manifest cannot
    // either: the list is the bundle's root of trust, not one of its rows.
    if (name === 'SHA256SUMS' || listed.has(name)) continue
    add('bundle-stray', name, 'the bundle holds a file SHA256SUMS does not list')
  }
  const actual = new Map()
  for (const [name, digest] of listed) {
    const p = join(dir, name)
    if (!existsSync(p) || !isRegularFile(p)) { add('bundle-missing', name, 'SHA256SUMS lists a file the bundle does not carry'); continue }
    const got = sha(readFileSync(p))
    actual.set(name, got)
    if (got !== digest) add('bundle-digest', name, `SHA256SUMS says ${digest.slice(0, 12)}..., the bytes hash to ${got.slice(0, 12)}...`)
  }

  let report = null
  let manifest = null
  // A missing file is already a `bundle-missing` finding: reading it anyway threw
  // "Cannot read properties of undefined (reading 'toString')" and reported the
  // tool's own internals as the reason the bundle could not be judged.
  const parseJson = (name, why = '') => {
    if (!bodies[name]) return null
    try { return JSON.parse(bodies[name].toString('utf8')) } catch (e) { add('bundle-json', name, `is not JSON (${e.message})${why}`); return null }
  }
  report = parseJson('report.json', " - the report is the bundle's verdict and it must parse")
  manifest = parseJson('manifest.json', '')

  if (manifest) {
    for (const f of Array.isArray(manifest.files) ? manifest.files : []) {
      const name = String(f?.name ?? '')
      if (!name) { add('bundle-manifest', 'manifest.json', 'a files[] row names no file'); continue }
      if (!listed.has(name)) add('bundle-manifest', 'manifest.json', `${name} is in files[] but not in SHA256SUMS`)
      else if (actual.has(name) && f.sha256 !== actual.get(name)) add('bundle-manifest', 'manifest.json', `${name} is recorded as ${String(f.sha256).slice(0, 12)}..., the bytes hash to ${actual.get(name).slice(0, 12)}...`)
    }
    if (!listed.has('manifest.json')) add('bundle-manifest', 'manifest.json', 'SHA256SUMS does not carry the manifest itself - the one document an auditor cannot otherwise check')
  }

  // 2. The report's own arithmetic, and the manifest/report agreement.
  if (report) {
    const findingsInReport = Array.isArray(report.findings) ? report.findings : null
    if (!findingsInReport) add('bundle-report', 'report.json', 'carries no findings[] - a verdict with no list cannot be reproduced')
    else {
      if (report.ok !== (findingsInReport.length === 0)) add('bundle-report', 'report.json', `says ok=${JSON.stringify(report.ok)} with ${findingsInReport.length} finding(s) - the verdict and the list disagree`)
      findingsInReport.forEach((f, i) => {
        if (!f || typeof f.gate !== 'string' || typeof f.where !== 'string' || typeof f.msg !== 'string') add('bundle-report', `report.json findings[${i}]`, 'is not {gate, where, msg} - a finding a reader cannot render is not evidence')
      })
    }
    if (manifest) {
      for (const key of ['project', 'spec', 'version']) {
        if (JSON.stringify(manifest[key]) !== JSON.stringify(report[key])) add('bundle-agree', key, `manifest says ${JSON.stringify(manifest[key])}, the report says ${JSON.stringify(report[key])}`)
      }
      if (manifest.generatedAt !== report.at) add('bundle-agree', 'generatedAt', `manifest says ${JSON.stringify(manifest.generatedAt)}, the report is dated ${JSON.stringify(report.at)}`)
    }
  }

  // A report with no readable date cannot be re-judged on its own day, and
  // re-judging it on today's would produce a difference that is not a defect.
  const dated = typeof report?.at === 'string' && isDate(report.at)
  if (report && !dated) add('bundle-report', 'report.json', `carries no readable date (${JSON.stringify(report.at)}) - a report that cannot be re-judged on its own day cannot be reproduced`)

  // 3. Does the bundle describe THIS tree, and does a second run agree?
  if (report && manifest && dated) {
    const regNow = join(ROOT, flag('--registry', typeof report.registry === 'string' && report.registry ? report.registry : 'back.json'))
    const bundled = join(dir, 'back.json')
    if (!existsSync(regNow) || !isRegularFile(regNow)) {
      add('bundle-drift', relOf(regNow), `the tree at ${ROOT} has no registry - this bundle audits a tree that is not here, so the report cannot be re-judged`)
    } else if (!bodies['back.json']) {
      // The copy is missing, and `readFileSync` threw ENOENT through the top-level
      // handler: an incomplete bundle was reported as a bug in the tool.
      add('bundle-drift', 'back.json', 'the bundle carries no registry to compare - the report names one, so there is nothing to judge this tree against')
    } else {
      const nowDigest = sha(readFileSync(regNow))
      const bundleDigest = sha(readFileSync(bundled))
      if (nowDigest !== bundleDigest) {
        // Two causes, one digest: the tree moved, or `verify` is reading a
        // different tree because it was run from somewhere else. The report
        // names its project, so the tree's registry can say which it is -
        // blaming the tree for a wrong working directory sent the reader to
        // cut a fresh bundle over a registry that had not moved.
        const here = (() => { try { return JSON.parse(readFileSync(regNow, 'utf8')).project ?? null } catch { return null } })()
        const elsewhere = typeof report.project === 'string' && here !== report.project
          ? ` - the tree at ${ROOT} is project ${JSON.stringify(here)}, this bundle audits ${JSON.stringify(report.project)}: verify is reading another tree, so pass --root <the tree the bundle audited>`
          : ' - the tree moved since the bundle was cut, so the report is about a different registry; cut a fresh bundle to judge this tree'
        add('bundle-drift', relOf(regNow), `is not the registry the bundle copied (${nowDigest.slice(0, 12)}... vs ${bundleDigest.slice(0, 12)}...)${elsewhere}`)
      } else {
        const receiptBundled = join(dir, 'receipts', 'fixtures.json')
        const receiptNow = join(FIXTURE_DIR(), 'receipt.json')
        if (isPipe(receiptNow)) {
          add('bundle-drift', relOf(receiptNow), 'is not a regular file - the tree receipt the bundle copied cannot be read, so the bundle cannot be judged against it')
        } else if (existsSync(receiptBundled) && existsSync(receiptNow) && sha(readFileSync(receiptNow)) !== sha(readFileSync(receiptBundled))) {
          add('bundle-drift', relOf(receiptNow), 'is not the receipt the bundle copied - the fixture cache moved since the bundle was cut')
        }
        // A second run, in a fresh process, dated to the bundle's own day.
        const args = [fileURLToPath(import.meta.url), 'check', '--root', ROOT, '--json', '--today', report.at]
        // The bundle was judged at the version it records. Re-running at whatever
        // package.json says today compares two different questions, and the
        // difference lands on the bundle as if it had lied.
        if (typeof report.version === 'string' && report.version) args.push('--version', report.version)
        if (has('--dir')) args.push('--dir', flag('--dir'))
        if (typeof report.registry === 'string' && report.registry) args.push('--registry', report.registry)
        const second = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' })
        let rerun = null
        try { rerun = JSON.parse(second.stdout) } catch { add('bundle-rerun', 'check', `the second run printed no JSON (exit ${second.status})${second.stderr ? `: ${String(second.stderr).trim().split('\n')[0].slice(0, 160)}` : ''} - nothing to compare`) }
        if (rerun) {
          const recorded = JSON.stringify(report.findings ?? [])
          const fresh = JSON.stringify(rerun.findings ?? [])
          if (recorded !== fresh) {
            const a = report.findings ?? []
            const b = rerun.findings ?? []
            const first = a.find((f, i) => JSON.stringify(f) !== JSON.stringify(b[i]))
            const cutBy = manifest?.tool?.version && manifest.tool.version !== TOOL_VERSION ? ` (the bundle was cut by backstruct ${manifest.tool.version}, this is ${TOOL_VERSION} - a grammar that moved is a difference that is not the bundle's fault)` : ''
            add('bundle-rerun', 'report.json', `the second run found ${b.length} finding(s), the bundle records ${a.length}${first ? `; first divergence: ${first.gate} ${first.where} ${first.msg}` : ''}${cutBy}`)
          }
          if (rerun.ok !== report.ok) add('bundle-rerun', 'report.json', `the second run says ok=${JSON.stringify(rerun.ok)}, the bundle says ok=${JSON.stringify(report.ok)}`)
        }
      }
    }
  }

  if (JSON_OUT) {
    // The human line says how many findings the bundle records, which day it was
    // cut on, and which version judged it. A consumer reading only the object
    // could not tell a bundle reproduced by its own grammar from one re-judged by
    // another, so the object carries the same facts - SPEC 1 says `--json` is the
    // same data the human output renders, no less.
    console.log(JSON.stringify({
      ok: findings.length === 0,
      bundle: relOf(dir),
      files: [...listed.keys()],
      date: report?.at ?? null,
      reproduced: report?.findings?.length ?? 0,
      registry: report?.registry ?? null,
      cutBy: manifest?.tool?.version ?? null,
      judgedBy: TOOL_VERSION,
      findings,
    }, null, 2))
    process.exit(findings.length ? 1 : 0)
  }
  if (!findings.length) {
    const counts = report?.findings?.length ?? 0
    const cutBy = manifest?.tool?.version && manifest.tool.version !== TOOL_VERSION ? `; cut by backstruct ${manifest.tool.version}, re-judged by ${TOOL_VERSION}` : ''
    console.log(`backstruct verify: ${relOf(dir)} - ${listed.size} file(s), digests agree, report reproduced (${counts} finding(s), dated ${report.at}${cutBy})`)
    process.exit(0)
  }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct verify: ${findings.length} finding(s)`)
  process.exit(1)
}

// A release is a claim (the version) with a receipt (the notes and the post).
// Same shape as a stamp receipt: the claim and the receipt cannot disagree.
function release() {
  const pkgRel = flag('--pkg', 'package.json')
  const clRel = flag('--changelog', 'CHANGELOG.md')
  const discRel = flag('--discussions', 'docs/discussions')
  const findings = []
  const add = (gate, where, msg) => findings.push({ gate, where, msg })
  // The version is the manifest's, unless the caller names it: `--version` is
  // documented for release, and CI knows the version it is releasing even when
  // the manifest it reads is not this tree's.
  const fromFlag = typeof flag('--version') === 'string' && flag('--version').trim() ? flag('--version').trim() : null
  if (fromFlag && !new RegExp(`^${SEMVER_SRC}$`).test(fromFlag)) usage(`--version ${JSON.stringify(fromFlag)} is not a version - release compares a version with its notes, so the flag has to be one`)
  let manifest = null
  let pkgErr = null
  try {
    const said = JSON.parse(readText(resolve(ROOT, pkgRel), 'the version is read from a file')).version
    manifest = typeof said === 'string' && said.trim() ? said.trim() : null
  } catch (e) { pkgErr = e.message }
  // A manifest with no version leaves nothing to compare the notes against, and
  // an undefined version compares equal to nothing while reporting a pass.
  if (pkgErr) add('release-pkg', pkgRel, `cannot read a version from ${pkgRel} (${pkgErr}) - a release is a version with notes`)
  else if (!manifest) add('release-pkg', pkgRel, `${pkgRel} names no version - a release is a version with notes, and there is nothing to check`)
  if (fromFlag && manifest && fromFlag !== manifest) add('release-pkg', pkgRel, `--version says ${fromFlag}, ${pkgRel} says ${manifest} - a release is one version, and the flag and the manifest disagree`)
  const version = fromFlag ?? manifest
  const which = manifest === version ? `the package is ${version}` : `the version is ${version}`
  let cl = ''
  const clPath = join(ROOT, clRel)
  if (isPipe(clPath)) add('release-changelog', clRel, 'is not a regular file - a release is a version with notes, and a pipe carries none')
  else try { cl = readFileSync(clPath, 'utf8') } catch (e) {
    // A directory named CHANGELOG.md is not "no changelog": saying so sends the
    // reader to write notes that are already there.
    add('release-changelog', clRel, e.code === 'ENOENT'
      ? 'no changelog - a published version with no notes is a version nobody can trust or find'
      : `cannot read the changelog (${e.code ?? e.message}) - a release is a version with notes`)
  }
  if (cl) {
    const top = cl.match(new RegExp(`^##\\s*\\[?${SEMVER_SRC}\\]?\\s*-\\s*(\\d{4}-\\d{2}-\\d{2})`, 'm'))
    if (!top) add('release-changelog', clRel, 'no dated version heading (## [x.y.z] - YYYY-MM-DD)')
    else if (version && top[1] !== version) add('release-changelog', clRel, `top heading is ${top[1]}, ${which}`)
    // A heading is "dated" when the date exists: `2026-13-01` matched the shape
    // and the verb reported a dated entry for a day that never happened.
    else if (!isDate(top[2])) add('release-changelog', clRel, `the heading for ${top[1]} is dated ${top[2]}, which is not a date on the calendar - the date is what makes the entry dated`)
    // A dated heading with nothing under it is the post's "frontmatter only" in
    // the other document: the version was called released with no notes to read.
    const after = cl.slice(top.index + top[0].length)
    const stop = after.search(/^##\s/m)
    const section = stop < 0 ? after : after.slice(0, stop)
    if (!section.split('\n').some((l) => l.trim() && !/^#{1,6}\s/.test(l.trim()))) {
      add('release-changelog', clRel, `the section for ${top[1]} is dated ${top[2]} but carries no entries - a dated heading with no notes announces nothing`)
    }
    const un = cl.match(/^##\s*\[?Unreleased\]?\s*$/m)
    if (un) {
      const rest = cl.slice(un.index + un[0].length)
      const next = rest.search(/^##\s/m)
      const body = (next < 0 ? rest : rest.slice(0, next)).replace(/^###.*$/gm, '').replace(/\s+/g, '')
      if (body.length > 0 && /^##\s*\[?\d/m.test(cl.slice(un.index))) add('release-unreleased', clRel, 'Unreleased still carries entries while a dated version exists - move them or drop them')
    }
  }
  if (version) {
    // `includes('v0.2.1')` would also match a post for v0.2.10, so the version
    // is matched as a whole token - and v0.9.0 must not be satisfied by a post
    // named for v0.9.0-rc.1, which is a different version.
    // Every metacharacter is escaped, not just the dots: a build-metadata
    // version is `1.0.0+build.7`, and `+` as a quantifier made the post for it
    // unfindable - "no post" for a post that was there.
    const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // The boundary has to close a dotted suffix too: `(?![0-9])` let a post named
    // `v1.0.0.1.md` satisfy the release of 1.0.0, because the character after the
    // version was a dot, not a digit - the post for a different version announced
    // this one. The `v` is optional: `1.0.0.md` is the same whole token as
    // `v1.0.0.md`, and refusing it said "no post" about a post sitting right there.
    const token = new RegExp(`(?<![0-9.])v?(?:${escRx(version)}|${escRx(version.replace(/\./g, '-'))})(?![0-9])(?!\\.\\d)(?!-(?=[0-9A-Za-z]))`)
    let hit = null
    try { hit = readdirSync(resolve(ROOT, discRel)).find((f) => token.test(f)) } catch { /* no dir */ }
    if (!hit) add('release-post', discRel, `no post for v${version} - every version gets an announcement`)
    else if (!isRegularFile(join(resolve(ROOT, discRel), hit))) add('release-post', `${discRel}/${hit}`, 'is not a regular file - an announcement is a file with frontmatter, and a directory cannot stand in for one')
    else {
      const body = readFileSync(join(resolve(ROOT, discRel), hit), 'utf8')
      const said = (body.match(new RegExp(`^version:\\s*["'\`]?v?${SEMVER_SRC}["'\`]?\\s*(?:#.*)?$`, 'm')) || [])[1]
      if (!said) add('release-post', `${discRel}/${hit}`, 'the post names no version in its frontmatter - a post that does not claim a version cannot be the announcement for one')
      else if (said !== version) add('release-post', `${discRel}/${hit}`, `the post says ${said}, ${which}`)
      // A post that is frontmatter and nothing else announces nothing: the file
      // existed, so the version was called announced with no text in it.
      else if (!body.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()) add('release-post', `${discRel}/${hit}`, 'the post is frontmatter only - an announcement with no text announces nothing')
    }
  }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2)); return findings }
  if (!findings.length) { console.log(`backstruct release: ${version} has a dated changelog entry and an announcement`); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct release: ${findings.length} finding(s)`)
  return findings
}

function drift() {
  const statePath = flag('--state')
  if (!statePath) usage('drift needs --state <state-doc.md>')
  const rawBehind = flag('--max-behind', '25')
  const maxBehind = Number(rawBehind)
  if (!Number.isInteger(maxBehind) || maxBehind < 0) usage(`--max-behind "${rawBehind}" is not a whole number of commits`)
  const docPath = resolve(ROOT, statePath)
  if (!existsSync(docPath)) die(`no state document at ${statePath} - a stone that is not there cannot be compared`)
  let doc
  try { doc = readText(docPath, 'a state doc is read, not streamed') } catch (e) { die(`cannot read ${statePath} (${e.message})`) }
  const findings = []
  const add = (gate, msg) => findings.push({ gate, where: statePath, msg })
  // The value is the first token on its own line, taken with the rest of that
  // line: `\s` crossed the newline, so a bare `commit:` read the next line's
  // word as its commit and a bare `version:` read the next line as its version -
  // a doc that agreed with the tree by borrowing a value it did not state.
  const lineValue = (key) => {
    const m = doc.match(new RegExp(`^[ \\t]*(?:stone[ \\t]+)?${key}\\b[ \\t]*:?[ \\t]*(.*)$`, 'mi'))
    if (!m) return null
    const token = (m[1].trim().split(/[ \t]+/)[0] || '').replace(/^["'`]|["'`]$/g, '')
    return token || null
  }
  // A `commit:` line that names a ref, not a SHA, is a different defect from a
  // doc with no commit line: `commit: HEAD` always agrees with the tree, and
  // "names no commit" told the reader to look for a line that was there.
  const commitRaw = lineValue('commit')
  const commit = commitRaw && /^[0-9a-f]{7,40}$/i.test(commitRaw) ? commitRaw : null
  // The version is the whole token, not its longest version-shaped prefix:
  // `version: 1.2.0.1` was read as `1.2.0`, so a stone that named a version the
  // tree never had agreed with the tree. A trailing parenthetical is still fine.
  const versionRaw = lineValue('version')
  const versionToken = versionRaw === null ? null : versionRaw.replace(/^v/, '')
  const version = versionToken && semver(versionToken) ? versionToken : null
  if (!commit) add('drift-provenance', commitRaw
    ? `the state doc names ${JSON.stringify(commitRaw)} as its commit - a stone names the commit it describes as 7 to 40 hex characters, and a ref like HEAD names whatever it points at later`
    : 'the state doc names no commit - a stone that cannot be compared cannot be trusted')
  if (!version) add('drift-provenance', versionRaw
    ? `the state doc's version ${JSON.stringify(versionRaw)} is not a version - a stone names one x.y.z, and a longer string would be compared as a shorter one`
    : 'the state doc names no version')
  if (commit) {
    const r = spawnSync('git', ['-C', ROOT, 'rev-list', '--count', `${commit}..HEAD`], { encoding: 'utf8' })
    if (r.error) die('drift needs git on PATH to count the commits since a stone - a stone cannot be compared without a history')
    if (r.status !== 0) {
      if (/not a git repository/i.test(String(r.stderr || ''))) die(`no git repository at ${ROOT} - drift compares a stone with a history`)
      const shallow = spawnSync('git', ['-C', ROOT, 'rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).stdout?.trim() === 'true'
      add('drift-commit', `unknown revision ${commit} - it is not in this tree's history${shallow ? ', and this is a shallow clone: the commits before its depth are not here, so fetch more history to compare' : ''}`)
    } else if (spawnSync('git', ['-C', ROOT, 'merge-base', '--is-ancestor', commit, 'HEAD'], { encoding: 'utf8' }).status === 1) {
      // A commit on a sibling branch is in the repository but not in this
      // line of history: the commits "since" it are not the ones HEAD gained.
      add('drift-commit', `${commit} is not an ancestor of HEAD - the stone describes a different line of history, so nothing here is behind it`)
    } else {
      const behind = Number(r.stdout.trim())
      if (behind > maxBehind) add('drift-commit', `${behind} commit(s) behind HEAD (max ${maxBehind}) - refresh the stone`)
    }
  }
  if (version) {
    const { version: at, known } = projectVersionKnown()
    if (!known) add('drift-version', `state doc says ${version}, and this tree has no version to compare - add package.json, or pass --version`)
    else if (at !== version) add('drift-version', `state doc says ${version}, the tree is at ${at}`)
  }
  // The human line names the commit and the version it agreed with, and the object
  // is the same data: a consumer that only sees `ok` cannot tell which stone was
  // compared, and a passing drift over the wrong commit reads exactly like a pass.
  const facts = { commit: commit ?? null, version: version ?? null }
  if (JSON_OUT) { console.log(JSON.stringify({ ok: findings.length === 0, findings, ...facts }, null, 2)); return findings }
  if (!findings.length) { console.log(`backstruct drift: ${statePath} agrees with ${ROOT} (commit ${commit}, version ${version})`); return findings }
  for (const f of findings) console.log(`${f.gate}: ${f.where}: ${f.msg}`)
  console.log(`backstruct drift: ${findings.length} finding(s)`)
  return findings
}

// drift is about a state doc, not a registry: a repo with no back.json can
// still have a stone that has drifted. Load the registry only where it is used.
function run() {
  // A root that is a file walks to nothing, and nothing is a clean tree.
  if (!existsSync(ROOT)) die(`--root ${ROOT} does not exist - the root is the tree to read`)
  if (!statSync(ROOT).isDirectory()) die(`--root ${ROOT} is a file, not a directory - the root is the tree to read`)
  // The shape of --today is checked where it is read; this is whether the day
  // exists, and 2026-02-30 would move the anti-graveyard boundary by a day.
  const today = flag('--today')
  if (today && !isDate(today)) usage(`--today "${today}" is not a date on the calendar`)
  // A --dir that points out of the tree is refused whether or not the tree has a
  // fixture to put in it: the resolver used to run only on the first receipt, so
  // `check --dir /tmp/out` on a tree with no fixtures accepted a value it would
  // have refused the moment one appeared.
  if (has('--dir')) FIXTURE_DIR()
  switch (verb) {
  case 'check': {
    const reg = loadRegistry()
    const { findings } = gates(reg)
    // The bundle is written before the verdict is printed: a PASS followed by
    // "cannot write the bundle" reads like a clean run that also failed.
    const bundle = has('--evidence') ? evidence(reg, findings) : null
    render(findings, bundle)
    process.exit(findings.length ? 1 : 0)
  }
  case 'plan': plan(loadRegistry()); break
  case 'trace': { const q = positional[1]; if (!q) usage('trace needs a name'); trace(loadRegistry(), q); break }
  case 'retire': { const id = positional[1]; if (!id) usage('retire needs an id'); retire(loadRegistry(), id); break }
  case 'page': page(loadRegistry()); break
  case 'drift': { const f = drift(); process.exit(f.length ? 1 : 0) }
  case 'fixtures': { const f = fixtures(loadRegistry()); process.exit(f.length ? 1 : 0) }
  case 'release': { const f = release(); process.exit(f.length ? 1 : 0) }
  case 'verify': verify(); break
  default: die(`unknown verb "${verb}" - check, plan, trace, retire, page, fixtures, drift, release, verify`)
  }
}

try { run() } catch (err) {
  if (process.env.BACKSTRUCT_DEBUG) throw err
  die(`internal error: ${err.message} - this is a bug in backstruct, not in the tree; set BACKSTRUCT_DEBUG=1 for the stack, or report it at https://github.com/dhaupin/backstruct/issues`)
}
