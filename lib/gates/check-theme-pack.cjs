#!/usr/bin/env node
'use strict'

// theme:check - the theme pack is the site-owned visual layer. It must carry
// every semantic token and every scheme's two halves, or the shell's classes
// silently fall back to nothing.

const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const pack = process.argv[2] || 'default'

import('../theme-pack.mjs')
  .then(({ readThemePack, checkThemePack, TOKENS }) => {
    const result = checkThemePack(readThemePack(ROOT, pack))
    if (!result.ok) {
      console.error(`THEME PACK: FAIL (${pack})`)
      for (const problem of result.problems) console.error('  ' + problem)
      process.exit(1)
    }
    console.log(`THEME PACK: PASS (${pack}: ${result.schemes.length + 1} scheme(s), ${TOKENS.length} token(s))`)
  })
  .catch((e) => {
    console.error(`THEME PACK: FAIL (${e.message})`)
    process.exit(1)
  })
