import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const DEFAULT_PACK = 'default'

export const TOKENS = [
  'paper', 'surface', 'raised', 'ink', 'ink-soft', 'accent', 'accent-deep',
  'accent-contrast', 'moss', 'err', 'line', 'code-bg', 'nav-bg',
]

export function themePackPath(root, pack = DEFAULT_PACK) {
  return join(root, 'web', 'src', 'themes', `${pack}.css`)
}

// The shell ships its default palette in the template, so a docs-only tree
// (no web/src of its own) still resolves theme.pack "default" instead of
// shipping unstyled docs (issue #181). Only the default has a shell copy: a
// custom pack is the site's to ship.
export const shellPackFile = (name = DEFAULT_PACK) =>
  name === DEFAULT_PACK ? join(PKG_ROOT, 'templates', 'site', 'web', 'src', 'themes', `${name}.css`) : null

// Where a pack can live, in the order the resolver looks (theme layer R9). The
// site's own file wins, then a pack the tree carries under packs/public, then
// an installed npm package, then the shell's own default. The list is exported
// because the refusal message has to name every place it looked: a typo in
// `theme.pack` used to skip the generated surface silently, and the site
// shipped unstyled with a green battery.
// The family's pack root is flat: packs/public/<name>/ is a pack (packstruct
// reads every child of packs/public as one, so a `themes/` wrapper breaks
// `lint:packs`). The nested path stays as a fallback for stamps made before
// the layout was flattened.
export const packSearchEntries = (root, name = DEFAULT_PACK) => {
  const entries = [
    { kind: 'pack', dir: join(root, 'packs', 'public', name) },
    { kind: 'pack', dir: join(root, 'packs', 'public', 'themes', name) },
    { kind: 'npm', dir: join(root, 'node_modules', name) },
  ]
  const shell = shellPackFile(name)
  if (shell) entries.push({ kind: 'shell', file: shell })
  return entries
}

export const packSearchPaths = (root, name = DEFAULT_PACK) => [
  join(root, 'web', 'src', 'themes', `${name}.css`),
  ...packSearchEntries(root, name).map((e) => e.file || e.dir),
]

const KEBAB = /^[a-z0-9][a-z0-9-]*$/
const SEMVER = /^\d+\.\d+\.\d+(?:[-+][\w.]+)?$/

// A pack directory declares itself. Returns { manifest, problems }; a missing
// manifest is not a problem here (a bare npm package may just ship CSS), but a
// malformed one is, because the pack's identity is what `create --theme` and
// the rollback story pin.
export function readPackManifest(dir) {
  const p = join(dir, 'pack.json')
  if (!existsSync(p)) return { manifest: null, problems: [] }
  let spec
  try {
    spec = JSON.parse(readFileSync(p, 'utf8'))
  } catch (e) {
    return { manifest: null, problems: [`pack.json is not JSON (${e.message})`] }
  }
  const problems = []
  if (spec.schemaVersion !== 1) problems.push(`schemaVersion must be 1 (got ${JSON.stringify(spec.schemaVersion)})`)
  if (typeof spec.name !== 'string' || !KEBAB.test(spec.name)) problems.push('name must be a kebab-case string')
  else if (spec.name !== basename(dir)) problems.push(`name "${spec.name}" must match its directory "${basename(dir)}"`)
  if (typeof spec.version !== 'string' || !SEMVER.test(spec.version)) problems.push(`version must be dotted semver (got ${JSON.stringify(spec.version)})`)
  if (typeof spec.entry !== 'string' || !spec.entry || spec.entry.startsWith('/') || spec.entry.split('/').includes('..')) {
    problems.push('entry must be a relative path inside the pack')
  } else if (!existsSync(join(dir, spec.entry))) {
    problems.push(`entry "${spec.entry}" does not exist in the pack`)
  }
  return { manifest: spec, problems }
}

// A renamed pack is NOT an alias. The family's rule (packstruct#150) is that a
// rename is recorded in the manifest (`renamedFrom`) and the old name FAILS,
// naming the new one - an alias that outlives its rename is a permanent second
// name for a pack that no longer has that name, and it rots both ends: the old
// name keeps being written, and the map keeps being maintained.
//
// This is the lookup behind the refusal, never a resolution: nothing here makes
// `ledger` work, it only lets the error say what happened.
// BACKSTRUCT: ledger-rename - the old flat pack name still fails by name, and
// this lookup is what makes the refusal say `coreforge-ledger` instead of nothing.
export function renamedTo(root, name) {
  const dir = join(root, 'packs', 'public')
  if (!existsSync(dir)) return null
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const { manifest } = readPackManifest(join(dir, entry.name))
    const from = manifest?.renamedFrom
    if (Array.isArray(from) && from.includes(name)) return manifest.name || entry.name
  }
  return null
}

// Resolve a pack name to the file that carries its tokens. Returns
// { kind, file, dir, manifest, problems } or null when nothing claims the name.
export function resolveThemePack(root, name = DEFAULT_PACK) {
  const site = themePackPath(root, name)
  if (existsSync(site)) return { kind: 'site', file: site, dir: null, manifest: null, problems: [] }
  // Driven by packSearchEntries so the resolver and the refusal message can
  // never disagree about where a pack may live (they did: this list was a
  // second copy).
  for (const { kind, dir, file: packFile } of packSearchEntries(root, name)) {
    if (packFile) {
      if (existsSync(packFile)) return { kind, file: packFile, dir: null, manifest: null, problems: [] }
      continue
    }
    if (!existsSync(dir)) continue
    const { manifest, problems } = readPackManifest(dir)
    const file = manifest?.entry ? join(dir, manifest.entry) : join(dir, 'theme.css')
    if (!existsSync(file)) {
      problems.push(`no theme CSS at ${file} (name it theme.css or set "entry" in pack.json)`)
      return { kind, file: null, dir, manifest, problems }
    }
    return { kind, file, dir, manifest, problems }
  }
  return null
}

export function readThemePack(root, pack = DEFAULT_PACK) {
  const found = resolveThemePack(root, pack)
  if (!found) {
    const moved = renamedTo(root, pack)
    throw new Error(`theme pack "${pack}" does not resolve. Looked in:\n  ${packSearchPaths(root, pack).join('\n  ')}${moved ? `\n  it was renamed "${moved}" - update theme.pack` : ''}`)
  }
  if (found.problems.length) throw new Error(`theme pack "${pack}" is malformed: ${found.problems.join('; ')}`)
  return readFileSync(found.file, 'utf8')
}

export function schemesOf(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...new Set([...bare.matchAll(/html\[data-scheme="([a-z0-9-]+)"\]/g)].map((m) => m[1]))]
}

// The scale references the layout makes: the shell's stylesheets read these
// names, so the pack must declare every one of them. A color token is checked
// by name; a scale token is checked by USE, so adding `var(--space-28)` to the
// layout without teaching the pack about it fails instead of rendering a
// broken declaration.
// The scale the layout reads. `font-*` belongs here for the same reason
// `space-*` does: a layout class that names a face must get it from the pack,
// or the shell ships one brand's typography to every adopter.
const SCALE_REF = /var\(--((?:space|radius|text)-\d+|(?:leading|z|dur|ease|font)-[a-z]+|measure)\)/g

export function scaleRefs(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...new Set([...bare.matchAll(SCALE_REF)].map((m) => m[1]))]
}

export function checkThemePack(css, { layoutCss = '' } = {}) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const problems = []
  for (const token of TOKENS) {
    if (!new RegExp(`--${token}:`).test(bare)) problems.push(`missing token --${token}`)
  }
  const declared = new Set([...bare.matchAll(/--([a-z0-9-]+)\s*:/g)].map((m) => m[1]))
  for (const token of scaleRefs(layoutCss)) {
    if (!declared.has(token)) problems.push(`missing scale token --${token} (the layout reads it)`)
  }
  const schemes = schemesOf(bare)
  if (!schemes.length) problems.push('no [data-scheme] preset')
  for (const scheme of schemes) {
    const dark = new RegExp(`html\\[data-scheme="${scheme}"\\][^{]*\\{`).test(bare)
    const light = new RegExp(`html\\[data-scheme="${scheme}"\\]\\[data-theme="light"\\]`).test(bare)
    if (!dark || !light) problems.push(`scheme "${scheme}" must ship both halves`)
  }
  return { ok: problems.length === 0, problems, schemes }
}
