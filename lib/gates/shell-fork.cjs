#!/usr/bin/env node
'use strict'

// shell-fork - a read-only census of a tree's docs shell (issue #182).
//
// Re-stamping is the fleet plan's migration path, so the question for every
// tree is not "does it build" but "is its docs shell the shell, a fork, or
// absent". The answer is derived, never hand-listed: the template's layout is
// filled with the tree's own identity (the same fill `create` writes) and
// compared to the file on disk. Exit 0 in every state - this is a report, not
// a refusal. A fork is a fact to migrate, not a gate to fail.
//
//   node lib/gates/shell-fork.cjs [--root <tree>] [--json]

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { loadSiteConfig } = require('../root.cjs')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const PKG = path.join(__dirname, '..', '..')
const ROOT = path.resolve(flag('--root') || PKG)
const AS_JSON = process.argv.includes('--json')
const LAYOUT = 'docs/_layouts/default.html'

async function main() {
  const siteFile = path.join(ROOT, 'site.config.js')
  if (!fs.existsSync(siteFile)) {
    console.error(`shell-fork: no site.config.js at ${ROOT} - not a shell tree`)
    process.exit(2)
  }
  const cfg = await loadSiteConfig(siteFile)
  const { fill, siteFromConfig } = await import('../scaffold.mjs')
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'))
  const want = fill(fs.readFileSync(path.join(PKG, 'templates', 'site', LAYOUT), 'utf8'), siteFromConfig(cfg, pkg.version))

  const abs = path.join(ROOT, LAYOUT)
  let state
  const lines = []
  if (!fs.existsSync(abs)) state = 'absent'
  else {
    const have = fs.readFileSync(abs, 'utf8')
    if (have === want) state = 'template'
    else {
      state = 'forked'
      const a = want.split('\n')
      const b = have.split('\n')
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push(i + 1)
    }
  }

  if (AS_JSON) console.log(JSON.stringify({ root: ROOT, layout: LAYOUT, state, lines }))
  else if (state === 'template') console.log(`SHELL FORK: template (${LAYOUT} matches the shell)`)
  else if (state === 'absent') console.log(`SHELL FORK: absent (no ${LAYOUT})`)
  else console.log(`SHELL FORK: forked (${LAYOUT} differs from the shell at ${lines.length} line(s): ${lines.slice(0, 12).join(', ')}${lines.length > 12 ? ', ...' : ''})`)
}

main()
