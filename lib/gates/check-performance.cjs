#!/usr/bin/env node
'use strict'

// perf:check - the built site must fit its gzip budget (site.config.performance).
// No dist means the check is skipped (the pre-build `check` runs it too); the
// build's --verify runs it after the assets exist.

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

rejectUnknown(['--root', '--dist'])
flag('--root')
const DIST_FLAG = flag('--dist')
const ROOT = resolveRoot()

;(async () => {
  const site = await loadSiteConfig(ROOT)
  const { webDist } = await import('../ownership.mjs')
  const budget = site?.performance || {}
  const dist = DIST_FLAG || webDist(site)
  const out = path.resolve(ROOT, dist)
  const dir = path.join(out, 'assets')
  if (fs.existsSync(out) && !fs.statSync(out).isDirectory()) {
    console.error(`PERF: FAIL (--dist ${out} is not a directory - name the directory the build wrote)`)
    process.exit(1)
  }
  if (DIST_FLAG && !fs.existsSync(out)) {
    console.error(`PERF: FAIL (--dist ${out} does not exist - name the directory the build wrote)`)
    process.exit(1)
  }
  if (!fs.existsSync(dir)) {
    console.log(`PERF: SKIP (no ${path.relative(ROOT, out) || '.'}/assets; run the build)`)
    return
  }
  const files = fs.readdirSync(dir)
  const kb = (ext) => Math.round(
    files
      .filter((f) => f.endsWith(ext))
      .reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024,
  )
  const jsKb = kb('.js')
  const cssKb = kb('.css')
  const problems = []
  if (budget.jsKb && jsKb > budget.jsKb) problems.push(`JS gzip ${jsKb}KB > ${budget.jsKb}KB`)
  if (budget.cssKb && cssKb > budget.cssKb) problems.push(`CSS gzip ${cssKb}KB > ${budget.cssKb}KB`)
  if (problems.length) {
    console.error('PERF: FAIL')
    for (const p of problems) console.error('  ' + p)
    process.exit(1)
  }
  console.log(`PERF: PASS (JS gzip ${jsKb}KB / ${budget.jsKb || '∞'}KB, CSS gzip ${cssKb}KB / ${budget.cssKb || '∞'}KB)`)
})().catch((e) => {
  console.error(`PERF: FAIL (${e.message})`)
  process.exit(1)
})
