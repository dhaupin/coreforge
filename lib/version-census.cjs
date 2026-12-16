'use strict'

// lib/version-census.cjs - one derived version across every manifest the tree
// declares. A multi-registry lane cannot honestly refuse a mismatched cut
// while three files each carry their own number, so the number is read from
// source and compared, never copied between them.

const fs = require('node:fs')
const path = require('node:path')

// A tiny TOML read: the census needs one scalar from one table, and a full
// parser would be a dependency the family does not take.
function tomlVersion(text, table) {
  const lines = text.split('\n')
  let inside = false
  for (const line of lines) {
    const head = line.match(/^\s*\[([^\]]+)\]\s*$/)
    if (head) {
      inside = head[1].trim() === table
      continue
    }
    if (!inside) continue
    // Cargo accepts two spellings of an inherited field, and a member that
    // writes the dotted one was read as stating no version at all.
    if (/^\s*version\s*\.\s*workspace\s*=\s*true/.test(line)) return 'workspace'
    if (/^\s*version\s*=\s*\{[^}]*workspace\s*=\s*true/.test(line)) return 'workspace'
    const m = line.match(/^\s*version\s*=\s*"([^"]+)"/)
    if (m) return m[1]
  }
  return null
}

// A manifest inside one of these is a sample, a fixture, or a build output -
// it may carry its own number without claiming to be this tree's version. Any
// other manifest that STATES a version is a shipped surface, so a second
// distribution (a native wheel beside the npm package, a workspace member)
// cannot drift from the rest of the cut.
const UNSHIPPED = new Set([
  'node_modules', 'target', '.venv', 'venv', 'vendor', 'dist', 'build', 'coverage',
  'examples', 'example', 'experiments', 'fixtures', 'samples', 'tests', 'test',
  'docs', 'labs',
])
const MAX_DEPTH = 3

function manifestFiles(tree) {
  const found = []
  const walk = (dir, depth) => {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    // sorted, so the census reports the same order on every filesystem
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (depth + 1 <= MAX_DEPTH && !UNSHIPPED.has(entry.name)) walk(full, depth + 1)
      } else if (entry.name === 'pyproject.toml' || entry.name === 'Cargo.toml') {
        found.push(full)
      }
    }
  }
  walk(tree, 0)
  return found
}

function read(tree) {
  const out = {}
  const npmFile = path.join(tree, 'package.json')
  if (fs.existsSync(npmFile)) {
    try {
      out.npm = { file: 'package.json', version: JSON.parse(fs.readFileSync(npmFile, 'utf8')).version }
    } catch (e) {
      out.npm = { file: 'package.json', version: null, error: e.message }
    }
  }
  // A workspace root states the version its members inherit. Reading it is what
  // makes `version.workspace = true` derivable instead of a guess - and a
  // workspace root with no `[package]` table used to be read as stating nothing
  // at all, which is how mycelium's crate version left the census unnoticed.
  const rootCargo = path.join(tree, 'Cargo.toml')
  const workspaceVersion = fs.existsSync(rootCargo)
    ? tomlVersion(fs.readFileSync(rootCargo, 'utf8'), 'workspace.package')
    : null
  for (const file of manifestFiles(tree)) {
    const rel = path.relative(tree, file).split(path.sep).join('/')
    const text = fs.readFileSync(file, 'utf8')
    if (path.basename(file) === 'Cargo.toml') {
      const pkg = tomlVersion(text, 'package')
      const own = tomlVersion(text, 'workspace.package')
      const version = pkg === 'workspace' ? own || workspaceVersion || 'workspace' : pkg || own
      out[rel] = { file: rel, version: version || null }
    } else {
      out[rel] = { file: rel, version: tomlVersion(text, 'project') }
    }
  }
  return out
}

function problems(tree, expected) {
  const found = read(tree)
  const out = []
  for (const [key, row] of Object.entries(found)) {
    if (row.error) out.push(`${row.file}: ${row.error}`)
    if (row.version === 'workspace') {
      out.push(`${row.file}: version inherits the workspace; the census cannot derive it - state it in the member manifest`)
    }
  }
  const stated = Object.values(found).filter((r) => r.version && r.version !== 'workspace')
  if (expected && stated.some((r) => r.version !== expected)) {
    const wrong = stated.filter((r) => r.version !== expected)
    out.push(`expected ${expected}, found ${wrong.map((r) => `${r.file} ${r.version}`).join(', ')}`)
  }
  const distinct = [...new Set(stated.map((r) => r.version))]
  if (distinct.length > 1) {
    out.push(`manifests disagree: ${stated.map((r) => `${r.file} ${r.version}`).join(' != ')}`)
  }
  return out
}

if (require.main === module) {
  const tree = path.resolve(process.argv[2] || '.')
  const i = process.argv.indexOf('--expect')
  const expect = i !== -1 ? process.argv[i + 1] : null
  const out = problems(tree, expect)
  if (out.length) {
    console.error(`VERSION CENSUS: FAIL (${out.length} problem(s))`)
    for (const p of out) console.error('  ' + p)
    process.exit(1)
  }
  const found = read(tree)
  const stated = Object.values(found).filter((r) => r.version)
  console.log(`VERSION CENSUS: PASS (${stated.map((r) => `${r.file} ${r.version}`).join(', ') || 'no manifest states a version'})`)
}

module.exports = { read, problems, tomlVersion }
