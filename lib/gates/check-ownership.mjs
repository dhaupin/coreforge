#!/usr/bin/env node
/**
 * check-ownership - the ownership lists name files that exist.
 *
 * The contract behind `update` is a list of paths, and a list drifts: the
 * dogfood listed `web/src/fonts.css`, `web/src/consent.js`, `web/src/lexicon.js`
 * and four components that the shell had stopped shipping, so `update` carried
 * rules for files nobody had. A dead entry is not harmless - it reads as a
 * promise ("the site owns this hook") that the tree does not keep.
 *
 * The rule: every explicit site-owned or shell-owned path must exist in the
 * tree. Prefixes are exempt (they name a slot, not a file). A docs-only site
 * owns no `web/` surface, so those paths are skipped there.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot } from '../root.mjs'
import { SITE_OWNED_EXACT, SHELL_EXACT } from '../ownership.mjs'

const ROOT = resolveRoot()
const site = (await import(pathToFileURL(join(ROOT, 'site.config.js')).href)).default
const docsOnly = site.docsOnly === true || site.profile === 'docs'
const problems = []

for (const [label, list] of [['site-owned', SITE_OWNED_EXACT], ['shell-owned', SHELL_EXACT]]) {
  for (const rel of list) {
    if (docsOnly && rel.startsWith('web/')) continue
    if (!existsSync(join(ROOT, rel))) problems.push(`${label} path does not exist: ${rel}`)
  }
}

if (problems.length) {
  console.error('OWNERSHIP: FAIL')
  for (const p of problems) console.error('  ' + p)
  console.error('  (ship the file, or drop the entry - a dead entry reads as a promise)')
  process.exit(1)
}
console.log(`OWNERSHIP: PASS (${SITE_OWNED_EXACT.size} site-owned + ${SHELL_EXACT.size} shell-owned path(s) exist)`)
