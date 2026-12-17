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
 *
 * The existence rule is the SHELL's, not an adopter's: the lists describe what
 * `update` may overwrite, and a path the adopter never had is not a promise it
 * broke. Enforced only in the dogfood (the tree that ships templates/site/);
 * elsewhere the gate says so and passes. Found by running `check --all` over
 * the family: every adopter failed on `web/head.html` and `packs/.gitignore`,
 * files a stamp writes only when the site asks for them.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from '../root.mjs'
import { SITE_OWNED_EXACT, SHELL_EXACT } from '../ownership.mjs'

const ROOT = resolveRoot()
// A refusal carries a coreforge_* code and a one-line stack; uncaught at a
// gate's top level it printed `node:internal/modules/run_main` frames instead
// of the named cause.
const loadOrRefuse = async (label) => {
  try {
    return await loadSiteConfig(ROOT)
  } catch (e) {
    if (!e || !e.code) throw e
    console.error(`${label}: FAIL (${e.message})`)
    process.exit(1)
  }
}
const site = await loadOrRefuse('OWNERSHIP')
const docsOnly = site.docsOnly === true || site.profile === 'docs'
const isDogfood = existsSync(join(ROOT, 'templates', 'site'))
const problems = []

for (const [label, list] of [['site-owned', SITE_OWNED_EXACT], ['shell-owned', SHELL_EXACT]]) {
  for (const rel of list) {
    if (docsOnly && rel.startsWith('web/')) continue
    if (!existsSync(join(ROOT, rel))) problems.push(`${label} path does not exist: ${rel}`)
  }
}

if (!isDogfood) {
  console.log(`OWNERSHIP: PASS (adopter tree - the existence rule belongs to the shell's own lists; ${SITE_OWNED_EXACT.size} site-owned + ${SHELL_EXACT.size} shell-owned path(s) classify)`)
  process.exit(0)
}

if (problems.length) {
  console.error('OWNERSHIP: FAIL')
  for (const p of problems) console.error('  ' + p)
  console.error('  (ship the file, or drop the entry - a dead entry reads as a promise)')
  process.exit(1)
}
console.log(`OWNERSHIP: PASS (${SITE_OWNED_EXACT.size} site-owned + ${SHELL_EXACT.size} shell-owned path(s) exist)`)
