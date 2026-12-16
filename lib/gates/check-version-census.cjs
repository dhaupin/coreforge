#!/usr/bin/env node
'use strict'

// check-version-census - one version across every manifest the tree declares.
//
// A multi-registry lane cannot refuse a mismatched cut while three files each
// carry their own number, so the number is derived from source and compared.
// A tree with one ecosystem has nothing to reconcile and says so (SKIP), which
// keeps npm-only sites from carrying a check that can never fail.
const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const expect = flag('--expect')

const MANIFESTS = ['package.json', 'pyproject.toml', 'Cargo.toml']
const present = MANIFESTS.filter((f) => fs.existsSync(path.join(ROOT, f)))
if (present.length < 2) {
  console.log(`VERSION CENSUS: SKIP (${present.join(', ') || 'no manifest'} - one ecosystem, nothing to reconcile)`)
  process.exit(0)
}

const { problems, read } = require(path.join(__dirname, '..', 'version-census.cjs'))
const out = problems(ROOT, expect)
if (out.length) {
  console.error(`VERSION CENSUS: FAIL (${out.length} problem(s))`)
  for (const p of out) console.error('  ' + p)
  process.exit(1)
}
const stated = Object.values(read(ROOT)).filter((r) => r.version)
console.log(`VERSION CENSUS: PASS (${stated.map((r) => `${r.file} ${r.version}`).join(', ')})`)
