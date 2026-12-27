#!/usr/bin/env node
/**
 * coreforge-sync.mjs - fan site.config.js out to the surfaces that cannot
 * import it.
 *
 * The web bundle reads a generated ESM view, not the root file: Vite inlines
 * the module into the SSR/client graph, where a CommonJS site.config.js cannot
 * be evaluated. The surfaces that CANNOT import it at all - the two
 * engine-owned config files (prestruct's web/ssr.config.js is an adapter, but
 * freestruct's YAML is not JS; Jekyll's _config.yml and site.webmanifest are
 * data) - are GENERATED here too. A generated file is never edited by hand;
 * `--check` fails when one has drifted, so the drift class the brand census
 * gate names is caught at its source.
 *
 *   node scripts/coreforge-sync.mjs           write every derived file
 *   node scripts/coreforge-sync.mjs --check   refuse if any has drifted
 *
 * Every write is deterministic: same config -> same bytes, no wall clock.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync, rmdirSync, statSync } from 'node:fs'
import { renderDocsTheme } from './docs-theme.mjs'
import { renderThemePaper, renderThemeBoot, paperMap, prePaintPaper } from './theme-paper.mjs'
import renderPublish from './publish/render.cjs'
import { resolveThemePack, packSearchPaths } from './theme-pack.mjs'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import * as yaml from 'js-yaml'
import { sharedPages, docsProjection, yamlStr } from './shared-pages.mjs'
import { resolveRoot, loadSiteConfig } from './root.mjs'
import { GENERATED, isExternalWeb, identityView, themeView, webProjections, webRoot, webApps } from './ownership.mjs'
import { validateIdentity, validateRenderable, docPackages } from './identity.mjs'
import { packagePages, packageProjection, projectionPath, navPackages, packageName } from './docs-packages.mjs'
import { readThemePack, themePackPath } from './theme-pack.mjs'

// A YAML scalar is unsafe unquoted when it contains a colon+space (the value
// would read as a nested mapping - this exact class broke the Jekyll build:
// the description's "from: landing" made docs/_config.yml unparseable), a
// leading indicator, or a trailing space. Quote whenever in doubt: a quoted
// string is always valid, and JSON.stringify gives the right escapes.
// The docs "Edit this page" link: the repo URL plus the branch the docs deploy
// from. Derived, never hand-written; an empty repo yields no link and the
// layout renders nothing (a docs-only tree with no repo stays quiet).
const editBase = (repo) => {
  if (!repo) return ''
  const raw = String(repo).replace(/\.git$/, '').replace(/\/+$/, '')
  // The docs lane's source is `docs/`, and Jekyll's page.path is relative to
  // it - so the edit URL needs the prefix, or GitHub opens a 404.
  if (/^https?:\/\//.test(raw)) return `${raw}/edit/main/docs`
  // `create --repo owner/name` takes a slug as happily as a URL; a relative
  // edit link is worse than none, so the slug is completed with the forge.
  if (/^[\w.-]+\/[\w.-]+$/.test(raw)) return `https://github.com/${raw}/edit/main/docs`
  return ''
}

// The site's own token overrides, appended after the pack so they win by
// source order. This is the customization seam: a re-stamp replaces the shell,
// the pack stays the pack, and the site's palette lives in its own config.
// The paper the boot paints first (the site's default scheme AND mode, not just
// the dark half - a light site was getting a near-black manifest). The shell's
// built-in pack is the fallback, so a tree whose pack does not resolve still
// gets a manifest instead of a crash (check-pack names the broken pack).
const manifestPaper = (site) => {
  try {
    return prePaintPaper(site, readThemePack(ROOT, site.theme?.pack || 'default'))
  } catch {
    return '#0a1113'
  }
}

const themeOverrides = (site) => {
  const map = site.theme?.overrides
  if (!map || typeof map !== 'object' || Array.isArray(map) || !Object.keys(map).length) return ''
  const decls = Object.entries(map)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')
  return `\n/* site overrides (site.config.js theme.overrides) - these win over the pack */\n:root {\n${decls}\n}\n`
}

const ROOT = resolveRoot()
// The tool's own directory: the fallback assets are the ones the package ships,
// and in an installed adopter that is nowhere near the site root.
const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// A docs asset is generated only for a shell that ASKS for it. The consumer is
// the include or the layout, and it asks by linking the file. A tree whose
// shell inlines its styles (the nine-tree layout carries a <style> block and
// no <link>) would otherwise be handed a generated file nothing loads - and
// the pack it was rendered from, which the tree has no reason to declare.
const DOCS_CONSUMERS = ['docs/_includes/apps-menu.html', 'docs/_layouts/default.html']
// Quoted on purpose: a comment may name the path, but only a link quotes it.
const asksForAsset = (asset) =>
  DOCS_CONSUMERS.some((rel) => {
    const file = join(ROOT, rel)
    if (!existsSync(file)) return false
    const body = readFileSync(file, 'utf8')
    return [`'${asset}'`, `"${asset}"`, `'/${asset}'`, `"/${asset}"`].some((needle) => body.includes(needle))
  })
let site
try {
  site = await loadSiteConfig(ROOT)
} catch (e) {
  // A refusal carries a coreforge_* code and a one-line stack; anything else is
  // a real bug and keeps its trace.
  if (!e || !e.code) throw e
  console.error(`sync: FAIL (${e.message})`)
  process.exit(1)
}

// Refuse a malformed identity before it fans out: a bad docs.host would bake a
// scheme-less URL into every derived surface and only fail at deploy. Fail at
// cause, naming the field.
const identityErrors = [...validateIdentity(site), ...validateRenderable(site)]
if (identityErrors.length) {
  console.error(`sync: site.config.js is invalid (${identityErrors.length} error(s)):`)
  for (const e of identityErrors) console.error('  ' + e)
  process.exit(1)
}

const BANNER = (src) =>
  `# GENERATED by coreforge sync from ${src} - edit that file, then run \`npm run sync\`.\n# Hand edits here are drift and fail \`npm run sync:check\`.\n`
const JS_BANNER = (src) =>
  `/* GENERATED by coreforge sync from ${src} - edit that file, then run \`npm run sync\`. */\n`

// The shell's built-in pack is a scaffold artifact and carries `__NAME__` where
// the site's name belongs (a tree that vendors its own pack has it filled
// already). `sync` is the only writer of the generated surfaces, so it is the
// one place that fills the placeholder - otherwise every adopter that falls
// back to the built-in pack ships the token in `active.css` (issue #204).
const packForSite = (s, pack) => readThemePack(ROOT, pack).split('__NAME__').join(s.name)

// The docs layout validates a stored scheme against this list; the pack is the
// source, so a custom pack does not need a shell edit.
const schemesOf = (s) => {
  try { return Object.keys(paperMap(readThemePack(ROOT, s.theme?.pack || 'default'))) }
  catch { return ['petrol'] }
}


function pkgName() {
  try {
    return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name
  } catch {
    return null
  }
}

const check = process.argv.includes('--check')

// The app's web root (issue #477): the shell's layout is `web`, a root-level app
// is `.` and the identity/token views follow it. A fleet (`web.apps`, #816) has
// one root/view pair per entry, and every one of them is written.
const APPS = webApps(site)
const WEB_ROOT = webRoot(site)
const WEB_PREFIX = WEB_ROOT ? `${WEB_ROOT}/` : ''
const WEB_SRC = join(ROOT, WEB_ROOT, 'src')
const uniq = (list) => [...new Set(list)]
const IDENTITY_VIEWS = uniq(APPS.length ? APPS.map((app) => app.identityView).filter(Boolean) : [identityView(site)].filter(Boolean))
const THEME_VIEWS = uniq(APPS.length ? APPS.map((app) => app.tokens).filter(Boolean) : [themeView(site)].filter(Boolean))
const WEB_PROJECTIONS = webProjections(site)
if (isExternalWeb(site)) {
  const roots = APPS.length ? APPS : [{ root: WEB_ROOT }]
  for (const app of roots) {
    if (!app.root) continue
    const appRoot = join(ROOT, app.root)
    if (!existsSync(appRoot) || !statSync(appRoot).isDirectory()) {
      const kind = Array.isArray(site.web?.apps) ? 'web.apps root' : 'web.root'
      console.error(`sync: FAIL (${kind} ${JSON.stringify(app.root)} does not exist as a directory - name the app's root)`)
      process.exit(1)
    }
  }
}
// A configured identity/token view is a user-chosen path, so sync refuses to
// write over a file it did not generate: pointing it at an app's own config
// (`src/site.config.ts`) would otherwise replace the app's file with the
// projection on the first run.
// An external app's default view path can coincide with the shell's generated
// path (`web/src/...` for an app rooted at `web`). If that file is the app's own
// config, the banner guard must still protect it; for the shell itself the
// default path is ours and a generated file is the normal case.
const CUSTOM_VIEWS = new Set([...IDENTITY_VIEWS, ...THEME_VIEWS].filter((rel) => rel && (isExternalWeb(site) || !GENERATED.has(rel))))

// A target the tree's half does not own is not written, compared, or shape-
// checked. The same predicate feeds the writer, the planner and the directory
// guard, so a skipped surface cannot fail a tree for a shape sync would ignore.
const targetActive = (path) => !(site.docsOnly && path.startsWith('web/'))
  && !(isExternalWeb(site) && WEB_PROJECTIONS.has(path))
  && !(site.docs && site.docs.enabled === false && path.startsWith('docs/'))

// Each target: a path, and a render(site) -> string. Deterministic, no clock.
const TARGETS = [
  ...IDENTITY_VIEWS.map((view) => ({
    // The web bundle cannot import a CommonJS root config: Vite inlines the
    // module into the SSR/client graph, where `module` is not defined. Generate
    // the ESM view the bundle reads, the same way the docs lane reads the
    // generated _config.yml. The root config stays the one source.
    path: view,
    render: (s) => {
      let json
      try {
        json = JSON.stringify(s, null, 2)
      } catch (e) {
        console.error(`sync: site.config.js is not JSON-serializable for the web view (${e.message})`)
        return null
      }
      return `${JS_BANNER('site.config.js')}const site = ${json}\n\nexport default site\n`
    },
  })),
  {
    path: 'docs/_config.yml',
    render: (s) => `${BANNER('site.config.js')}
title: ${yamlStr(s.name)}
baseurl: ${yamlStr(s.docs.baseurl)} # the docs deploy path (GitHub Pages project path)
url: ${yamlStr(s.docs.host)}
description: ${yamlStr(s.description)}

# Identity the layout renders (docs/_layouts/default.html reads these; the
# brand census gate keeps the layout from hardcoding any of them).
repo: ${yamlStr(s.repo)}
edit_url: ${yamlStr(editBase(s.repo))}
${s.npm ? `npm_url: ${yamlStr(s.npm)}\n` : ''}brand_accent: ${yamlStr(s.wordmark.accent)}
brand_rest: ${yamlStr(s.wordmark.rest)}
maker_label: ${yamlStr(s.maker.label)}
maker_url: ${yamlStr(s.maker.url)}
org_name: ${yamlStr(s.org.name)}
org_url: ${yamlStr(s.org.url)}
site_url: ${yamlStr(s.url)}
# The suite launcher: docs/_includes/apps-menu.html reads this list; the web
# header reads the same list straight from site.config.js.
apps:${s.apps && s.apps.length ? '\n' + s.apps.map((a) => `  - name: ${yamlStr(a.name)}\n    url: ${yamlStr(a.url)}\n    blurb: ${yamlStr(a.blurb)}`).join('\n') : ' []'}
docs_url: ${yamlStr(s.docs.url)}
theme_key: ${yamlStr(s.theme.themeKey)}
scheme_key: ${yamlStr(s.theme.schemeKey)}
default_mode: ${yamlStr(s.theme.defaultMode || 'light')}
default_scheme: ${yamlStr(s.theme.defaultScheme || 'petrol')}
schemes: [${schemesOf(s).map(yamlStr).join(', ')}]

markdown: kramdown
highlighter: rouge
permalink: :title

# pretty = /path/ (with trailing slug); individual frontmatter overrides.
exclude: ['README.md', 'Gemfile', 'Gemfile.lock', 'tmp', 'pagefind*']

kramdown:
  syntax_highlighter: rouge
  syntax_highlighter_opts:
    default_lang: plaintext
    css_class: 'highlight'
  toc_levels: [1, 2, 3, 4, 5, 6]
  auto_ids: true
  auto_id_prefix: ''

plugins:
  - jekyll-redirect-from
`,
  },
  {
    path: 'docs/freestruct.config.yml',
    render: (s) => `${BANNER('site.config.js')}
site:
  name: ${yamlStr(s.name)}
  # ORIGIN ONLY - no path. Page paths carry ${yamlStr(s.docs.baseurl)} via basePath
  # (below); putting the path here too makes the engine join host+path+slug and
  # the strict link check resolve the prefix as a directory (freestruct#32).
  url: ${yamlStr(s.docs.host)}
  description: ${yamlStr(s.description)}

# The deploy path the output tree is served under (Jekyll's baseurl). freestruct
# strips it from root-absolute hrefs so the strict link check resolves a
# ${yamlStr(s.docs.baseurl)} href against the tree, not the prefix as a directory.
basePath: ${yamlStr(s.docs.baseurl)}

# The baked output tree (discovered by freestruct from docs/).
outputDir: _site

# Fail the build on broken internal links (the truth pass). Requires the pinned
# freestruct to carry the basePath-aware strip (>= 1.2.0, freestruct#32).
linkCheck: true

# Auto BreadcrumbList per page: a trail from the URL tree (site root -> path
# segments -> the page title). The home page ships none. Carried since
# freestruct 1.1.0, so every pinned version in the family has it.
breadcrumb: true

# Author identity - ships as a schema.org Person under "founder" on the
# injected Organization JSON-LD block (the engine edition template carries the
# {{authorJson}} seam).
author:
  name: ${yamlStr(s.org.name)}
  url: ${yamlStr(s.org.url)}

# Maintainer identity - custom JSON-LD appended after the built-in
# Organization + WebSite pair (the legacy list form).
jsonLd:
  - '@type': Person
    name: ${yamlStr(s.author)}
    url: ${yamlStr(s.repo)}
    jobTitle: ${yamlStr(`${s.name} maintainer`)}

twitter:
  card: summary_large_image
`,
  },
  ...THEME_VIEWS.map((view) => ({
    path: view,
    render: (s) => {
      const pack = s.theme?.pack || 'default'
      if (!resolveThemePack(ROOT, pack)) {
        console.error(`sync: WARN theme.pack "${pack}" does not resolve - check-pack refuses this; looked in ${packSearchPaths(ROOT, pack).join(', ')}`)
        return null
      }
      return `/* GENERATED by coreforge sync from site.config.js theme.pack - edit the pack, not this file. */\n${packForSite(s, pack)}${themeOverrides(s)}`
    },
  })),
  {
    // The lane is rendered only where the shell is the tree and a lane file
    // already exists: the shell dogfoods the renderer, and a stamped site's
    // lane is written by create/stamp from the adopter template. A fixture
    // tree that copies this config must not be forced into a lane.
    path: '.github/workflows/publish.yml',
    render: (s) => {
      if (!s.release?.publishers) return null
      if (pkgName() !== 'coreforge') return null
      if (!existsSync(join(ROOT, '.github', 'workflows', 'publish.yml'))) return null
      return renderPublish.renderPublishLane({
        flavor: 'shell',
        publishers: s.release.publishers,
        refuseZero: s.release.refuseZero === true,
        cratesPackage: s.release.cratesPackage || null,
        root: ROOT,
      })
    },
  },
  {
    path: `${WEB_PREFIX}src/theme-paper.js`,
    render: (s) => {
      const pack = s.theme?.pack || 'default'
      if (!resolveThemePack(ROOT, pack)) {
        console.error(`sync: WARN theme.pack "${pack}" does not resolve - check-pack refuses this`)
        return null
      }
      return renderThemePaper(packForSite(s, pack))
    },
  },
  {
    path: `${WEB_PREFIX}public/theme-boot.js`,
    render: (s) => {
      const pack = s.theme?.pack || 'default'
      if (!resolveThemePack(ROOT, pack)) {
        console.error(`sync: WARN theme.pack "${pack}" does not resolve - check-pack refuses this`)
        return null
      }
      return renderThemeBoot(s, packForSite(s, pack))
    },
  },
  {
    path: 'docs/assets/apps-menu.css',
    render: () => {
      if (!asksForAsset('assets/apps-menu.css')) return null
      const src = join(WEB_SRC, 'apps-menu.css')
      if (existsSync(src)) {
        return `/* GENERATED by coreforge sync from web/src/apps-menu.css - edit the source, not this file. */\n${readFileSync(src, 'utf8')}`
      }
      // #166: nine trees carry the launcher's include but adopted the docs
      // shell before the stylesheet existed, so the menu rendered as a bare
      // list. The shell's own copy is the default - the include is the thing
      // that asks for the asset, so a tree without one still gets nothing.
      const fallback = join(PKG_ROOT, 'templates', 'site', 'web', 'src', 'apps-menu.css')
      if (!existsSync(fallback)) return null
      return `/* GENERATED by coreforge sync from the shell default - this tree has no web/src/apps-menu.css; add it to own these styles. */\n${readFileSync(fallback, 'utf8')}`
    },
  },
  {
    path: 'docs/assets/content.css',
    render: () => {
      if (!asksForAsset('assets/content.css')) return null
      const src = join(WEB_SRC, 'content.css')
      if (existsSync(src)) {
        return `/* GENERATED by coreforge sync from web/src/content.css - edit the source, not this file. */\n${readFileSync(src, 'utf8')}`
      }
      // #181: a docs-only tree has no web/src at all, but the shell's layout
      // still links this file. The shell's own copy is the default, the same
      // fallback the launcher's stylesheet uses.
      const fallback = join(PKG_ROOT, 'templates', 'site', 'web', 'src', 'content.css')
      if (!existsSync(fallback)) return null
      return `/* GENERATED by coreforge sync from the shell default - this tree has no web/src/content.css; add it to own these styles. */\n${readFileSync(fallback, 'utf8')}`
    },
  },
  {
    path: 'docs/assets/site.css',
    // The site's own stylesheet, loaded last. Create-if-absent: sync writes the
    // stub once and never touches it again, so an edit is not drift and a
    // --check run never asks for it (the guard treats a target as satisfiable).
    render: () => {
      if (!asksForAsset('assets/site.css')) return null
      if (check || existsSync(join(ROOT, 'docs', 'assets', 'site.css'))) return null
      return `/* site.css - this tree's own styles. coreforge sync wrote this stub once and never touches it again; the shell loads it after its own stylesheets. */\n`
    },
  },
  {
    path: 'docs/assets/docs-theme.css',
    render: (s) => {
      if (!asksForAsset('assets/docs-theme.css')) return null
      const pack = s.theme?.pack || 'default'
      if (!resolveThemePack(ROOT, pack)) {
        console.error(`sync: WARN theme.pack "${pack}" does not resolve - check-pack refuses this; looked in ${packSearchPaths(ROOT, pack).join(', ')}`)
        return null
      }
      return renderDocsTheme(readThemePack(ROOT, pack), pack) + themeOverrides(s)
    },
  },
  {
    path: `${WEB_PREFIX}public/site.webmanifest`,
    // The manifest paints the browser chrome before any CSS has parsed, so its
    // colour is the PRE-PAINT paper: the same value theme-boot.js applies on
    // first paint. A literal here is a colour the pack cannot reach, and the
    // one this target used to carry was the light paper - a pale status bar on
    // every dark site until the reader switched scheme.
    render: (s) => {
      const paper = manifestPaper(s)
      return JSON.stringify(
        {
          name: s.name,
          short_name: s.name,
          description: s.description,
          start_url: s.mount?.path || '/',
          display: 'standalone',
          background_color: paper,
          theme_color: paper,
          lang: 'en',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          ],
        },
        null,
        2
      ) + '\n'
    },
  },
]

let drifted = 0

// A generated YAML file that does not parse is worse than drift: Jekyll
// refuses the WHOLE config and the docs lane goes dark (the exact failure the
// "from: landing" description caused). Parse every YAML target before it can
// be written or compared, and fail at cause with the file named.
function assertParseable(rel, text) {
  if (!rel.endsWith('.yml') && !rel.endsWith('.yaml')) return
  try {
    if (rel.endsWith('.yml')) yaml.load(text)
  } catch (e) {
    console.error(`sync: ${rel} would not parse as YAML - fix site.config.js or the render (${e.message})`)
    process.exit(1)
  }
}

// Shared pages: one source per page on both halves. The docs copy is derived,
// so a page added under web/src/shared/ needs no sync edit - only a site.config
// route for its title and description.
for (const page of sharedPages(ROOT)) {
  TARGETS.push({ path: `docs/${page.name}.md`, render: (s) => docsProjection(page, s) })
}

// A package's docs are projected under its mount (issue #325): the site half of
// the monorepo, derived from the same declaration the release half reads. The
// package keeps its own `docs/*.md`; the projected copy is GENERATED, so a hand
// edit is drift and `sync --check` refuses it.
const docPkgs = docPackages(site).packages
for (const pkg of docPkgs) {
  const pages = packagePages(ROOT, pkg)
  for (const page of pages) {
    TARGETS.push({ path: projectionPath(pkg, page), render: () => packageProjection(pkg, page, packageName(ROOT, pkg), pages) })
  }
}
// No packages, no nav file: a single-package tree keeps exactly the surfaces it
// had, and the layout's second loop simply has nothing to read.
if (navPackages(ROOT, docPkgs)) {
  TARGETS.push({ path: 'docs/_data/nav_packages.yml', render: () => navPackages(ROOT, docPkgs) })
}

// A directory where a derived surface belongs is a shape a tree lands in after
// a bad merge (`mkdir docs/what.md`), and reading it to compare threw EISDIR
// out of the writer. Refuse before anything is written, naming every path.
function assertSurfaceShapes() {
  const wrong = TARGETS.map((t) => t.path).filter((rel) => {
    if (!targetActive(rel)) return false
    const abs = join(ROOT, rel)
    return existsSync(abs) && statSync(abs).isDirectory()
  })
  if (wrong.length) {
    console.error(`sync: FAIL (a derived surface is a directory, not a file - move it aside):\n  ${wrong.join('\n  ')}`)
    process.exit(2)
  }
  // A parent that is a file (`docs` replaced by a file, a custom view under
  // `src` while `src` is a file) fails inside mkdir/write after earlier targets
  // were already written. Refuse the shape before planning starts.
  const badParents = new Set()
  for (const t of TARGETS) {
    if (!targetActive(t.path)) continue
    for (let dir = dirname(t.path); dir && dir !== '.'; dir = dirname(dir)) {
      const abs = join(ROOT, dir)
      if (existsSync(abs) && !statSync(abs).isDirectory()) badParents.add(dir)
    }
  }
  if (badParents.size) {
    console.error(`sync: FAIL (a parent of a derived surface is not a directory - move it aside):\n  ${[...badParents].join('\n  ')}`)
    process.exit(2)
  }
}
assertSurfaceShapes()

const PLANNED = []
const collisions = []
for (const t of TARGETS) {
  if (!targetActive(t.path)) continue
  const abs = join(ROOT, t.path)
  // Both sides are compared (and written) as LF: a render that reads a CRLF
  // source (web/src/apps-menu.css on a Windows checkout) would otherwise never
  // match its own output.
  const rendered = t.render(site)
  const next = rendered == null ? null : rendered.replace(/\r\n/g, '\n')
  if (next == null) continue
  assertParseable(t.path, next)
  // A Windows checkout writes CRLF; the surface is the same surface, and
  // comparing bytes reported every generated file as drifted.
  const prev = existsSync(abs) ? readFileSync(abs, 'utf8').replace(/\r\n/g, '\n') : null
  const collision = prev !== null && prev !== next && CUSTOM_VIEWS.has(t.path) && !prev.includes('GENERATED by coreforge sync')
  if (collision) collisions.push(t.path)
  PLANNED.push({ t, abs, next, prev, collision })
}

// A custom view is the user's file; a collision is refused before a single
// generated target is written, so a late theme collision cannot leave the
// identity half rewritten (the loop used to write in target order and exit at
// the first collision it met). In --check mode every other target is still
// graded first, so a build can see a stale theme even when the identity path is
// the app's own file.
if (collisions.length && !check) {
  for (const path of collisions) {
    console.error(`sync: FAIL (${path} already exists and was not generated by coreforge sync - move it aside, or point web.identityView/web.tokens at another path)`)
  }
  process.exit(1)
}

for (const { t, abs, next, prev, collision } of PLANNED) {
  if (!collision && prev === next) {
    console.log(`sync: ${t.path} up to date`)
    continue
  }
  if (collision) continue
  if (check) {
    console.error(`sync: ${t.path} has DRIFTED from site.config.js - run \`npm run sync\``)
    drifted++
  } else {
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, next)
    console.log(`sync: wrote ${t.path}`)
  }
}

if (collisions.length) {
  for (const path of collisions) {
    console.error(`sync: FAIL (${path} already exists and was not generated by coreforge sync - move it aside, or point web.identityView/web.tokens at another path)`)
  }
  process.exit(1)
}

// A projection whose source is gone is a page the site keeps serving with
// nothing behind it: delete a package page (or rename a mount, or drop a shared
// page) and the old `docs/<name>.md` stays - linked from nothing, found by
// search, stale forever. `sync` is the only writer of these files and its
// banner says so, so the rule is exact: a docs page carrying the banner that
// sync would not write today is stale by construction, and it goes. `--check`
// reports it instead of writing, like every other drift.
const wanted = new Set(TARGETS.map((t) => t.path))
const BANNER_MARK = /^<!-- GENERATED by coreforge sync from ([^\s]+) -/
function pruneOrphans() {
  const walk = (dir, base) => {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = base ? `${base}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('_') && !entry.name.startsWith('.')) walk(join(dir, entry.name), rel)
        continue
      }
      if (!entry.name.endsWith('.md')) continue
      const relPath = `docs/${rel}`
      if (wanted.has(relPath)) continue
      const head = readFileSync(join(dir, entry.name), 'utf8').split('\n').find((l) => BANNER_MARK.test(l))
      if (!head) continue
      const from = head.match(BANNER_MARK)[1]
      if (check) {
        console.error(`sync: ${relPath} is ORPHANED (generated from ${from}, which sync no longer projects) - run \`npm run sync\``)
        drifted++
        continue
      }
      rmSync(join(dir, entry.name))
      console.log(`sync: removed ${relPath} (generated from ${from}, which sync no longer projects)`)
      try {
        if (!readdirSync(dir).length) rmdirSync(dir)
      } catch {}
    }
  }
  walk(join(ROOT, 'docs'), '')
}
pruneOrphans()

// The consumer is the test (issue #181): an asset the docs shell links and
// nothing writes is a 404 no gate could see - the docs ship unstyled and sync
// says PASS. Every /assets/*.css a consumer quotes must exist once the writes
// are done.
function assertLinkedAssetsExist() {
  const missing = []
  const targets = new Set(TARGETS.map((t) => t.path))
  for (const rel of DOCS_CONSUMERS) {
    const file = join(ROOT, rel)
    if (!existsSync(file)) continue
    for (const m of readFileSync(file, 'utf8').matchAll(/['"]\/?assets\/([\w.-]+\.css)['"]/g)) {
      if (targets.has(`docs/assets/${m[1]}`)) continue
      if (!existsSync(join(ROOT, 'docs', 'assets', m[1]))) missing.push(`${rel} links assets/${m[1]}`)
    }
  }
  if (!missing.length) return
  console.error(`sync: FAIL stylesheets the docs shell links but nothing writes:\n  ${missing.join('\n  ')}`)
  process.exit(1)
}

assertLinkedAssetsExist()

if (check && drifted) {
  console.error(`sync:check: FAIL (${drifted} drifted file(s))`)
  process.exit(1)
}
console.log(check ? 'sync:check: PASS (all derived surfaces current)' : 'sync: PASS (derived surfaces written)')
