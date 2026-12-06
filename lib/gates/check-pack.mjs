#!/usr/bin/env node
/**
 * check-pack - the theme pack and layout kit the site NAMES must resolve.
 *
 * The failure this gate catches (theme layer R9): `site.config.theme.pack` is
 * a name, and nothing validated it. A typo, a renamed pack, or a pack that was
 * never shipped made `sync` skip its generated surfaces silently (the target
 * returned null), so the site shipped with no `active.css` and every gate
 * stayed green. A name that resolves to nothing is a hard refusal, and the
 * message names every place the resolver looked.
 *
 * Resolution order (lib/theme-pack.mjs): the site's own file
 * (web/src/themes/<name>.css), then a pack the tree carries
 * (packs/public/themes/<name>/), then an installed npm package
 * (node_modules/<name>/). A pack directory may carry a pack.json; when it does,
 * the manifest is validated (schemaVersion 1, kebab name matching the
 * directory, dotted semver, an entry inside the pack that exists).
 *
 * A `layout.kit` name resolves against packs/public/layouts/<name>/.
 */
import { existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot } from '../root.mjs'
import { resolveThemePack, packSearchPaths } from '../theme-pack.mjs'

const ROOT = resolveRoot()
const site = (await import(pathToFileURL(join(ROOT, 'site.config.js')).href)).default

const findings = []
const fail = (msg) => findings.push(msg)
const show = (p) => relative(ROOT, p) || p

const pack = site.theme?.pack || 'default'
const found = resolveThemePack(ROOT, pack)
if (!found) {
  fail(`theme.pack "${pack}" does not resolve to a pack. Looked in:\n${packSearchPaths(ROOT, pack).map((p) => `    ${show(p)}`).join('\n')}`)
} else {
  for (const problem of found.problems) fail(`theme.pack "${pack}" (${show(found.dir)}) is malformed: ${problem}`)
}

// `default` is the shell's own layout, the way petrol is the base scheme: it
// resolves from the shell itself, so only a NAMED kit has to be found.
const kit = site.layout?.kit
if (kit && kit !== 'default') {
  const dir = join(ROOT, 'packs', 'public', 'layouts', kit)
  if (!existsSync(dir)) {
    fail(`layout.kit "${kit}" does not resolve. Looked in:\n    ${show(dir)}\n    node_modules/${kit}`)
  }
}

if (findings.length) {
  console.error('PACK: FAIL')
  for (const f of findings) console.error(`  ${f}`)
  process.exit(1)
}
const where = found.kind === 'site' ? show(found.file) : `${show(found.dir)} (${found.kind})`
console.log(`PACK: PASS (theme.pack "${pack}" resolves to ${where}${kit ? `, layout.kit "${kit}"` : ''})`)
