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
    if (/^\s*version\s*=\s*\{[^}]*workspace\s*=\s*true/.test(line)) return 'workspace'
    const m = line.match(/^\s*version\s*=\s*"([^"]+)"/)
    if (m) return m[1]
  }
  return null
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
  const pypiFile = path.join(tree, 'pyproject.toml')
  if (fs.existsSync(pypiFile)) {
    out.pypi = { file: 'pyproject.toml', version: tomlVersion(fs.readFileSync(pypiFile, 'utf8'), 'project') }
  }
  const cargoFile = path.join(tree, 'Cargo.toml')
  if (fs.existsSync(cargoFile)) {
    out.cargo = { file: 'Cargo.toml', version: tomlVersion(fs.readFileSync(cargoFile, 'utf8'), 'package') }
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
