// needs.mjs - the site-owned seams the shell imports but may never write.
//
// A shell-owned entry point imports site-owned modules: AppLayout reads
// pages/routes.jsx and pages/layout.jsx, main.jsx imports pages.css, the nav
// reads pages/nav.js, ssr.config.js reads pages/seo.js. `update` refuses to
// write any of them (they are the site's), so a tree stamped before a seam
// existed converges cleanly and then fails to build - vite reports one
// unresolved import per seam, and routes.jsx cannot be seeded empty because
// AppLayout renders exactly what it exports (an empty registry serves NotFound
// for every path).
//
// The list is derived from the template's own imports, not from a hand-kept
// constant, so a seam the shell adds is reported the day it lands.

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { ownership } from './ownership.mjs'

const SCANNABLE = /\.(?:m?js|jsx|css|html)$/
const RESOLVE_SUFFIXES = ['', '.js', '.jsx', '.mjs', '.cjs', '.css']
// Relative specifiers only: `import.meta.env` is not an import of a file.
const SPECIFIER = /(?:\bfrom\s+|\bimport\s*\(?\s*|@import\s+(?:url\()?\s*|\burl\(\s*)['"]?(\.\.?\/[^'")\s]+)['"]?/g

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const toRel = (root, file) => file.slice(root.length + 1).split('\\').join('/')

function resolveSpecifier(importerRel, spec) {
  const base = posix.normalize(posix.join(posix.dirname(importerRel), spec))
  if (base.startsWith('..')) return null
  for (const suffix of RESOLVE_SUFFIXES) {
    if (suffix && posix.extname(base)) break
    const candidate = base + suffix
    if (ownership(candidate) === 'site') return candidate
  }
  return null
}

// Every site-owned file a shell-owned template file imports, with the shell
// files that import it.
export function shellSeams(templateSiteRoot) {
  const seams = new Map()
  for (const file of walk(templateSiteRoot)) {
    const rel = toRel(templateSiteRoot, file)
    if (!SCANNABLE.test(rel) || ownership(rel) === 'site') continue
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(SPECIFIER)) {
      const target = resolveSpecifier(rel, m[1])
      if (!target) continue
      if (!seams.has(target)) seams.set(target, new Set())
      seams.get(target).add(rel)
    }
  }
  return [...seams]
    .map(([rel, importers]) => ({ rel, importedBy: [...importers].sort() }))
    .sort((a, b) => a.rel.localeCompare(b.rel))
}

// The seams this tree does not have yet. A tree that already carries them (any
// tree stamped at 1.5 or later) reports nothing.
export function missingSeams(root, templateSiteRoot, { skipPrefix } = {}) {
  return shellSeams(templateSiteRoot).filter(({ rel }) => {
    if (skipPrefix && rel.startsWith(skipPrefix)) return false
    return !existsSync(join(root, rel))
  })
}

// The shell's shared pages: prose that lives once in web/src/shared/<name>.md
// and appears on both halves. They are site-owned (the words are the site's),
// so `update` never rewrites them - but a tree stamped before they existed gets
// them seeded, and the route entry is reported for the site to add.
export const SHELL_CONTENT = [
  'web/src/shared/why.md',
  'web/src/shared/what.md',
  'web/src/shared/how.md',
  'web/src/pages/Why.jsx',
  'web/src/pages/What.jsx',
  'web/src/pages/How.jsx',
]

export function missingContent(root, templateSiteRoot) {
  return SHELL_CONTENT.filter((rel) => existsSync(join(templateSiteRoot, rel)) && !existsSync(join(root, rel)))
}

const ROUTES = 'web/src/pages/routes.jsx'

const componentKey = (path) => {
  if (path === '/') return 'home'
  return path
    .replace(/^\//, '')
    .split('/')
    .pop()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

// Draft routes.jsx from site.config.routes and the components the site already
// has. The path list is the site's own; only the component name is a guess, and
// an unmapped path is reported instead of silently dropped.
export function draftRoutes(root, siteCfg) {
  const dir = join(root, 'web', 'src', 'pages')
  const components = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith('.jsx')).map((f) => f.slice(0, -4))
    : []
  const byKey = new Map(components.map((c) => [c.toLowerCase(), c]))
  const routes = Array.isArray(siteCfg.routes) ? siteCfg.routes : []
  const entries = []
  const unmapped = []
  const seen = new Set()
  for (const r of routes) {
    const path = typeof r === 'string' ? r : r?.path
    if (!path || path === '*') continue
    const component = byKey.get(componentKey(path))
    if (!component) {
      unmapped.push(path)
      continue
    }
    if (seen.has(component)) continue
    seen.add(component)
    entries.push({ path, component })
  }
  const lines = [
    '/**',
    ' * routes.jsx - the site\'s routes, one { path, element } per page.',
    ' *',
    ' * AppLayout renders exactly this list, then NotFound. Drafted by',
    ' * `coreforge update --write-needs` from site.config.js `routes`; the paths',
    ' * are the site\'s, the component names were matched from pages/. Review it,',
    ' * and keep it in sync when a page is added.',
    ' *',
    ' * Site-owned: `update` never overwrites this file.',
    ' */',
  ]
  if (entries.length) {
    for (const { component } of entries) lines.push(`import ${component} from './${component}.jsx'`)
    lines.push('', 'export const routes = [')
    for (const { path, component } of entries) lines.push(`  { path: '${path}', element: <${component} /> },`)
    lines.push(']', '')
  } else {
    lines.push('export const routes = []', '')
  }
  return { path: ROUTES, source: lines.join('\n'), entries, unmapped }
}
