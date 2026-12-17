#!/usr/bin/env node
/**
 * check-docs-theme - the docs lane paints the pack, and does not re-copy it.
 *
 * `docs/assets/docs-theme.css` is generated from the site's pack (R8), and the
 * layout links it. The failure this gate exists for is the one R8 removed: a
 * hand-copied palette creeping back into the layout as inline CSS, or a
 * generated docs theme left behind by a pack swap. `sync --check` catches a
 * drifted generated file; this catches the second copy.
 */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from '../root.mjs'
import { readThemePack, resolveThemePack } from '../theme-pack.mjs'
import { renderDocsTheme } from '../docs-theme.mjs'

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
const site = await loadOrRefuse('DOCS THEME')
if (site.docs?.enabled === false) {
  console.log('DOCS THEME: PASS (docs disabled - nothing to paint)')
  process.exit(0)
}
const packName = site.theme?.pack || 'default'
const found = resolveThemePack(ROOT, packName)
const problems = []
if (!found) {
  console.error(`DOCS THEME: FAIL (theme.pack "${packName}" does not resolve)`)
  process.exit(1)
}
const css = readThemePack(ROOT, packName)
const asset = join(ROOT, 'docs/assets/docs-theme.css')
if (!existsSync(asset)) problems.push('docs/assets/docs-theme.css is missing (run coreforge sync)')
else if (readFileSync(asset, 'utf8').replace(/\r\n/g, '\n') !== renderDocsTheme(css, packName)) {
  problems.push(`docs/assets/docs-theme.css has DRIFTED from theme.pack "${packName}" - run coreforge sync`)
}

const layout = readFileSync(join(ROOT, 'docs/_layouts/default.html'), 'utf8')
if (!layout.includes('/assets/docs-theme.css')) problems.push('docs/_layouts/default.html does not link /assets/docs-theme.css')
const hexes = [...layout.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0])
if (hexes.length) problems.push(`docs/_layouts/default.html hand-copies a palette (${[...new Set(hexes)].join(', ')}); use the generated tokens`)

if (problems.length) {
  console.error('DOCS THEME: FAIL')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`DOCS THEME: PASS (docs lane paints theme.pack "${packName}" from the generated asset, no hand-copied palette)`)
