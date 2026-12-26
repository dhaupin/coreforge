#!/usr/bin/env node
'use strict'

// profile:check - the declared site profile exists and the config agrees with
// its contract (required routes, docs on/off, docsOnly).

const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()

;(async () => {
  const { checkProfile } = await import('../profiles.mjs')
  const site = await loadSiteConfig(ROOT)
  const external = site.web?.mode === 'external'
  const result = checkProfile(site, { skipRoutes: external })
  if (!result.ok) {
    console.error(`PROFILE: FAIL (${result.name})`)
    for (const p of result.problems) console.error('  ' + p)
    process.exit(1)
  }
  console.log(`PROFILE: PASS (${result.name}: ${result.profile.label}${external ? '; routes owned by the app' : ''})`)
})().catch((e) => {
  console.error(`PROFILE: FAIL (${e.message})`)
  process.exit(1)
})
