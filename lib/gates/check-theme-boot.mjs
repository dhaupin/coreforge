#!/usr/bin/env node
/**
 * check-theme-boot - the paper a pack paints is derived, never retyped.
 *
 * The boot has one source (the pack) and two generated surfaces: the module
 * the switches import and the pre-paint script that owns the theme-color meta.
 * This gate re-derives both and refuses a drifted copy, and it refuses the two
 * shapes the derivation replaced: a static <meta name="theme-color"> in
 * index.html and an inline `var paper = {` map. (A hand-written jade entry had
 * the golden paper for months; only a derivation can catch that class of bug.)
 */
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot } from '../root.mjs'
import { readThemePack, resolveThemePack } from '../theme-pack.mjs'
import { renderThemePaper, renderThemeBoot } from '../theme-paper.mjs'

const ROOT = resolveRoot()
const site = (await import(pathToFileURL(join(ROOT, 'site.config.js')).href)).default
const packName = site.theme?.pack || 'default'
const found = resolveThemePack(ROOT, packName)
const problems = []

if (!found) {
  console.error(`THEME BOOT: FAIL (theme.pack "${packName}" does not resolve)`)
  process.exit(1)
}

const css = readThemePack(ROOT, packName)
const wantPaper = renderThemePaper(css)
const wantBoot = renderThemeBoot(site, css)

const compare = (rel, want) => {
  const p = join(ROOT, rel)
  if (!existsSync(p)) return problems.push(`${rel} is missing (run coreforge sync)`)
  if (readFileSync(p, 'utf8') !== want) problems.push(`${rel} has DRIFTED from theme.pack "${packName}" - run coreforge sync`)
}
compare('web/src/theme-paper.js', wantPaper)
compare('web/public/theme-boot.js', wantBoot)

const html = readFileSync(join(ROOT, 'web', 'index.html'), 'utf8')
if (/<meta\s+name="theme-color"/.test(html)) problems.push('web/index.html carries a static theme-color meta; the boot owns it now (a static one cannot follow a pack swap)')
if (/var\s+paper\s*=\s*\{/.test(html)) problems.push('web/index.html carries an inline paper map; web/public/theme-boot.js is the one source')
if (!/theme-boot\.js/.test(html)) problems.push('web/index.html does not load theme-boot.js')

if (problems.length) {
  console.error('THEME BOOT: FAIL')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
const schemes = (wantPaper.match(/^\s+[a-z0-9-]+: \{/gm) || []).length
console.log(`THEME BOOT: PASS (paper derived from "${packName}": ${schemes} scheme(s); boot + meta single-sourced)`)
