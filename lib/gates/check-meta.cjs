#!/usr/bin/env node
'use strict'

// META: the descriptions the site declares fit the window the shipped gate
// enforces.
//
// poststruct grades the baked `<meta name="description">` at 70-165 chars and
// the shell arms it at max-warnings 0, so a 50-char description is a build
// failure - but the failure lands after the build, naming an HTML file, not the
// line in site.config.js that wrote it. This gate reads the same window at
// config time and names the config path.
//
// A route with no description inherits the site's; if neither declares one,
// the shell's default is used and there is nothing to grade here.

const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const MIN = 70
const MAX = 165
const ROOT = resolveRoot()

;(async () => {
  const site = await loadSiteConfig(ROOT)
  const problems = []
  let checked = 0

  const check = (where, value) => {
    if (typeof value !== 'string' || value.trim() === '') return
    checked++
    const n = value.trim().length
    if (n < MIN || n > MAX) problems.push(`${where}: description ${n} chars (outside ${MIN}-${MAX}, may truncate)`)
  }

  check('site.description', site.description)
  for (const route of site.routes || []) {
    check(`routes ${route.path}.meta.description`, route.meta && route.meta.description)
  }

  if (problems.length) {
    console.error('META: FAIL')
    for (const p of problems) console.error('  ' + p)
    console.error('  (the shipped gate refuses these after the build - fix them in site.config.js)')
    process.exit(1)
  }
  console.log(`META: PASS (${checked} description(s) inside ${MIN}-${MAX} chars)`)
})().catch((e) => {
  console.error(`META: FAIL (${e.message})`)
  process.exit(1)
})
