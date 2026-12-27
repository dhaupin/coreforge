#!/usr/bin/env node
'use strict'

// static-profile:check - a static-profile site ships no client runtime.
//
// `profile: 'static'` is a promise about the OUTPUT, not the source: prestruct
// prerenders every route and strips the client entry (#166, `hydrate: false`),
// and the shell's adapter derives that flag from the profile. The promise is
// easy to break from the other side - a build run with the wrong config, an
// island left in a page nothing can mount - and the failure is silent: the page
// looks right and ships a bundle nobody runs. So the gate reads what shipped.
//
// A tree that is not static, or has no build yet, is out of scope and says so.

const { readFileSync, readdirSync, existsSync, statSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { resolveRoot } = require('../root.cjs')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

rejectUnknown(['--root', '--dist'])
flag('--root')
const DIST_FLAG = flag('--dist')
const ROOT = resolveRoot()
const cfg = join(ROOT, 'site.config.js')
const isStatic = existsSync(cfg) && /profile:\s*['"]static['"]/.test(readFileSync(cfg, 'utf8'))
let DIST = DIST_FLAG ? resolve(ROOT, DIST_FLAG) : null

if (!isStatic) {
  console.log('STATIC-PROFILE: PASS (not a static-profile site - the gate is asleep)')
  process.exit(0)
}

;(async () => {
if (!DIST) {
  const { webDist } = await import('../ownership.mjs')
  const { loadSiteConfig } = require('../root.cjs')
  DIST = join(ROOT, webDist(await loadSiteConfig(ROOT)))
}
if (existsSync(DIST) && !statSync(DIST).isDirectory()) {
  console.error(`STATIC-PROFILE: FAIL (--dist ${DIST} is not a directory - name the directory the build wrote)`)
  process.exit(1)
}
if (!existsSync(DIST)) {
  if (DIST_FLAG) {
    console.error(`STATIC-PROFILE: FAIL (--dist ${DIST} does not exist - name the directory the build wrote)`)
    process.exit(1)
  }
  console.log('STATIC-PROFILE: PASS (static profile, no build yet - nothing shipped to check)')
  return
}

const htmlFiles = []
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (e.name.endsWith('.html')) htmlFiles.push(p)
  }
}
walk(DIST)

const problems = []
for (const file of htmlFiles) {
  const rel = file.slice(DIST.length + 1)
  const html = readFileSync(file, 'utf8')
  const entry = html.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/)
  if (entry) problems.push(`${rel} loads a client entry (${entry[1]}) - a static build strips it`)
  if (/<pre-island\b/.test(html)) problems.push(`${rel} carries a <pre-island> placeholder - nothing hydrates it in a static build`)
}

const assets = join(DIST, 'assets')
const bundles = existsSync(assets)
  ? readdirSync(assets).filter((n) => /^(index|vendor)-[\w-]+\.js$/.test(n))
  : []
for (const b of bundles) problems.push(`dist/assets/${b} is a client bundle - a static build deletes it`)

if (problems.length) {
  console.error('STATIC-PROFILE: FAIL (a static-profile site must ship no client runtime)')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`STATIC-PROFILE: PASS (static profile: ${htmlFiles.length} page(s) with no client entry, no island placeholder, no bundle)`)
})().catch((e) => {
  console.error(`STATIC-PROFILE: FAIL (${e.message})`)
  process.exit(1)
})
