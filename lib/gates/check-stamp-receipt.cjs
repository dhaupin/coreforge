#!/usr/bin/env node
// check-stamp-receipt.cjs - the dogfood's own stamp must name the version the
// tree is at.
//
// `.coreforge/stamp.json` is the receipt that makes `coreforge update` safe: it
// records the version and a sha256 of every file the shell wrote, so an update
// replaces a file only when the site never touched it. The dogfood carries one
// too, and nothing refreshed it between 1.1.8 and 1.3.2 - so `coreforge doctor`
// on the shell's own tree advised an update on every run, and that update
// reported 24 "conflicts" (the shell's own evolution, indistinguishable from
// site edits) and wrote nothing. A receipt that lies is worse than no receipt:
// it teaches the reader to skip the line.
//
// The cut protocol refreshes it in the version-bump commit (`coreforge update
// --adopt`, after `npm run template`, because --adopt hashes the template bytes
// filled with this site's identity). This gate is the memory: bump the version
// and forget the receipt, and it says so.
//
// Scope: only a tree with MANIFEST.md - that is the shell. A stamped site has
// no MANIFEST.md and its own receipt is between it and its own update, not a
// law this shell can hold.

const fs = require('node:fs')
const path = require('node:path')
const { flag, rejectUnknown } = require('../gate-flags.cjs')
const { readJsonOrExit } = require('../read-json.cjs')

rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? path.resolve(rootFlag) : path.join(__dirname, '..', '..')

const manifest = path.join(ROOT, 'MANIFEST.md')
if (!fs.existsSync(manifest)) {
  console.log('STAMP RECEIPT: SKIP (no MANIFEST.md - this tree is not the shell)')
  process.exit(0)
}

const pkgPath = path.join(ROOT, 'package.json')
if (!fs.existsSync(pkgPath)) {
  console.error('STAMP RECEIPT: FAIL (MANIFEST.md present but no package.json)')
  process.exit(1)
}
const pkg = readJsonOrExit(pkgPath, 'package.json', 'STAMP RECEIPT')
// MANIFEST.md is not proof this tree IS the shell: a factory that adopts the
// shell keeps a MANIFEST of its own and its receipt names the coreforge it
// installed, not its own package version. The gate is the shell's own memory.
if (pkg.name !== 'coreforge') {
  console.log(`STAMP RECEIPT: SKIP (package ${pkg.name || '(unnamed)'} is not coreforge - this is an adopter, not the shell)`)
  process.exit(0)
}
const version = pkg.version

const stampPath = path.join(ROOT, '.coreforge', 'stamp.json')
if (!fs.existsSync(stampPath)) {
  console.error(`STAMP RECEIPT: FAIL (.coreforge/stamp.json is missing - run \`coreforge update --adopt\` once)`)
  process.exit(1)
}

const stamp = readJsonOrExit(stampPath, '.coreforge/stamp.json', 'STAMP RECEIPT')
if (stamp.coreforge !== version) {
  console.error(`STAMP RECEIPT: FAIL (.coreforge/stamp.json:2 says ${stamp.coreforge} but package.json is ${version})`)
  console.error(`  the receipt must name the version the tree is at: run \`coreforge update --adopt\` after \`npm run template\``)
  process.exit(1)
}

console.log(`STAMP RECEIPT: PASS (the dogfood receipt is at ${version}, ${Object.keys(stamp.files || {}).length} file(s))`)
