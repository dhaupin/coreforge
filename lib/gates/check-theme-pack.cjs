#!/usr/bin/env node
'use strict'

// theme:check - the theme pack is the site-owned visual layer. It must carry
// every semantic token and every scheme's two halves, or the shell's classes
// silently fall back to nothing.

const path = require('node:path')
const fs = require('node:fs')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const positional = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--root' && all[i - 1] !== '--pack')
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const pack = flag('--pack') || positional[0] || 'default'

// Every stylesheet the shell's layout compiles, minus the theme packs
// themselves: these are the files that READ the scale, so they define what
// the pack must declare.
function layoutCss(root) {
  const out = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'themes') continue
      const p = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(p)
      else if (entry.name.endsWith('.css')) out.push(fs.readFileSync(p, 'utf8'))
    }
  }
  walk(path.join(root, 'web', 'src'))
  return out.join('\n')
}

import('../theme-pack.mjs')
  .then(({ readThemePack, checkThemePack, TOKENS }) => {
    const result = checkThemePack(readThemePack(ROOT, pack), { layoutCss: layoutCss(ROOT) })
    if (!result.ok) {
      console.error(`THEME PACK: FAIL (${pack})`)
      for (const problem of result.problems) console.error('  ' + problem)
      process.exit(1)
    }
    console.log(`THEME PACK: PASS (${pack}: ${result.schemes.length + 1} scheme(s), ${TOKENS.length} color token(s), scale covered)`)
  })
  .catch((e) => {
    console.error(`THEME PACK: FAIL (${e.message})`)
    process.exit(1)
  })
