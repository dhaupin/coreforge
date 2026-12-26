#!/usr/bin/env node
'use strict'

// layout:check - the site's layout slots must be real components, and a
// custom Nav must keep the theme axis (or declare replacesShell). The shell
// frame stays the shell's; the site only replaces named slots.

const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()

;(async () => {
  const { readLayoutKit, checkLayout } = await import('../layout-kit.mjs')
  const site = await loadSiteConfig(ROOT)
  // A docs-only site keeps one file from web/ (the apps-menu sheet), so there is
  // no page shell to slot: the kit file is absent by design and the gate used to
  // fail a tree `create --docs-only` had just stamped. Same rule as
  // check-ownership: the site says which half it ships.
  if (site.docsOnly === true || site.profile === 'docs') {
    console.log('LAYOUT: PASS (docs-only site - no web half to slot)')
    return
  }
  // An external app owns its entry and layout (issue #464/#477): the shell's
  // slot names are not in a tree it cannot see, so there is nothing to grade.
  if (site.web?.mode === 'external') {
    console.log('LAYOUT: PASS (web.mode is external - the app owns its layout)')
    return
  }
  const kit = site.layout?.kit || 'default'
  const result = checkLayout(readLayoutKit(ROOT, kit))
  if (!result.ok) {
    console.error(`LAYOUT: FAIL (${kit})`)
    for (const p of result.problems) console.error('  ' + p)
    process.exit(1)
  }
  console.log(`LAYOUT: PASS (${kit}; ${result.slots.length ? result.slots.join(', ') : 'shell defaults'})`)
})().catch((e) => {
  console.error(`LAYOUT: FAIL (${e.message})`)
  process.exit(1)
})
