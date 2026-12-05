#!/usr/bin/env node
'use strict'

// layout:check - the site's layout slots must be real components, and a
// custom Nav must keep the theme axis (or declare replacesShell). The shell
// frame stays the shell's; the site only replaces named slots.

const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot } = require('../root.cjs')

const ROOT = resolveRoot()

;(async () => {
  const { readLayoutKit, checkLayout } = await import('../layout-kit.mjs')
  const site = (await import(pathToFileURL(path.join(ROOT, 'site.config.js')).href)).default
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
