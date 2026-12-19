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
 * A `layout.kit` name resolves against packs/public/<name>/ (a kit is a pack).
 */
import { existsSync, readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from '../root.mjs'
import { resolveThemePack, packSearchPaths, readPackManifest, renamedTo } from '../theme-pack.mjs'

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
const site = await loadOrRefuse('PACK')

const findings = []
const fail = (msg) => findings.push(msg)
const show = (p) => relative(ROOT, p) || p

const pack = site.theme?.pack || 'default'
const found = resolveThemePack(ROOT, pack)
if (!found) {
  const moved = renamedTo(ROOT, pack)
  fail(`theme.pack "${pack}" does not resolve to a pack. Looked in:\n${packSearchPaths(ROOT, pack).map((p) => `    ${show(p)}`).join('\n')}${moved ? `\n  it was renamed "${moved}" - update theme.pack` : ''}`)
} else {
  for (const problem of found.problems) fail(`theme.pack "${pack}" (${show(found.dir)}) is malformed: ${problem}`)
}

// `default` is the shell's own layout, the way petrol is the base scheme: it
// resolves from the shell itself, so only a NAMED kit has to be found.
const kit = site.layout?.kit
if (kit && kit !== 'default') {
  const dir = join(ROOT, 'packs', 'public', kit)
  if (!existsSync(dir)) {
    fail(`layout.kit "${kit}" does not resolve. Looked in:\n    ${show(dir)}\n    node_modules/${kit}`)
  }
}

if (findings.length) {
  console.error('PACK: FAIL')
  for (const f of findings) console.error(`  ${f}`)
  process.exit(1)
}
// Every pack the tree SHIPS is part of the registry, so the battery validates
// every manifest, not only the one the site picked. `check-theme-pack` owns the
// token and scale law, but only a theme pack carries that law: a pack with a
// CSS entry, or a bare pack with theme.css. A check-profile pack has a JS entry
// and belongs to its own profile's gate.
// Flat is canonical (packs/public/<name>/); the nested themes/ shape is a
// fallback for stamps made before the layout was flattened.
const registry = join(ROOT, 'packs', 'public')
const nested = join(registry, 'themes')
const shippedPacks = [
  ...(existsSync(registry) ? readdirSync(registry, { withFileTypes: true }) : [])
    .filter((e) => e.isDirectory() && e.name !== 'themes' && existsSync(join(registry, e.name, 'pack.json')))
    .map((e) => e.name),
  ...(existsSync(nested) ? readdirSync(nested, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []),
].sort()
const broken = []
for (const name of shippedPacks) {
  if (name === pack) continue
  const dir = existsSync(join(registry, name, 'pack.json')) ? join(registry, name) : join(nested, name)
  const { manifest, problems } = readPackManifest(dir)
  if (problems.length) {
    broken.push(`${name}: ${problems.join('; ')}`)
    continue
  }
  const isTheme = manifest
    ? typeof manifest.entry === 'string' && manifest.entry.endsWith('.css')
    : existsSync(join(dir, 'theme.css'))
  if (!isTheme) continue
  const r = spawnSync(process.execPath, [join(ROOT, 'lib', 'gates', 'check-theme-pack.cjs'), '--pack', name], { encoding: 'utf8' })
  if (r.status !== 0) broken.push(`${name}: ${(r.stderr || r.stdout || '').trim().split('\n').pop()}`)
}
if (broken.length) {
  console.error('PACK: FAIL (shipped packs)')
  for (const b of broken) console.error(`  ${b}`)
  process.exit(1)
}

const where = found.dir ? `${show(found.dir)} (${found.kind})` : show(found.file)
console.log(`PACK: PASS (theme.pack "${pack}" resolves to ${where}${kit ? `, layout.kit "${kit}"` : ''}; ${shippedPacks.length} shipped pack(s) valid)`)
