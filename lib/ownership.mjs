// ownership.mjs - the contract behind `coreforge update`.
//
// Every file a stamp writes is shell-owned, site-owned, or generated. The
// classifier is the whole safety model: the update may replace a shell-owned
// file only when the site has not modified it, it never overwrites a site-owned
// file, and it regenerates the generated ones through sync. Keeping the sets
// here (not in a prose comment) lets the tests prove the contract.

export const GENERATED = new Set([
  'web/src/themes/active.css',
  'web/src/site.config.js',
  'docs/_config.yml',
  'docs/freestruct.config.yml',
  'web/public/site.webmanifest',
  'web/public/robots.txt', // pre-1.0.1 stamps; prestruct owns dist/robots.txt now
  'package-lock.json',
  'web/package-lock.json',
  'docs/Gemfile.lock',
  '.coreforge/stamp.json',
  // The publish lane is RENDERED from the tree's own release line
  // (`publish declare` writes it, `publish declare --check` compares it, and
  // `doctor` prints a LANE: line when it is stale). Read as a shell file, the
  // npm-only template render disagreed with every tree that declares more than
  // npm, so `update` reported a conflict for a lane that was provably current.
  '.github/workflows/publish.yml',
  // The docs asset projections and the paper token: sync writes all four from
  // the site's own sources (web/src/apps-menu.css, web/src/content.css, and the
  // theme pack), so a tree that edits its own source - or vendors its own pack -
  // collected a `conflicts:` copy on every update for a file the shell never
  // wrote. The template render is only one of the valid contents.
  'web/src/theme-paper.js',
  'docs/assets/apps-menu.css',
  'docs/assets/content.css',
  'docs/assets/docs-theme.css',
  // The docs projection of web/src/shared/<name>.md (sync writes it).
  'docs/why.md',
  'docs/what.md',
  'docs/how.md',
])

// Exact shell-owned files that sit inside a site-owned prefix (the packs slot
// and the hooks directory). A site may add its own hooks; the ones the shell
// ships are framework glue and must follow the shell's fixes.
export const SHELL_EXACT = new Set([
  'packs/README.md',
  'packs/public/.gitkeep',
  'web/src/hooks/usePageMeta.js',
])

// The identity, the content, and the art the site owns. The update never
// overwrites these; it reports a changed template copy and merges only the
// managed JSON keys.
export const SITE_OWNED_EXACT = new Set([
  // A .gitignore is a per-repo fact: every tree lists its own artifacts
  // (labs/.eyes/, .wrangler/, coverage/), and every tree rewrote the shell's
  // copy on day one. Shell-owned meant a staged conflict copy on every update
  // for a file nobody wants merged - noise that trains people to skip the
  // `conflicts:` line. `create` writes the shell's copy once; after that it is
  // the site's.
  '.gitignore',
  'web/.gitignore',
  'packs/.gitignore',
  // Same reasoning, and the same day-one rewrite: a tree lists its own binary
  // art, its own linguist rules, its own eol overrides. Shell-owned meant a
  // staged conflict on the first update after the shell shipped one - which is
  // exactly what mycelium collected (it has had its own .gitattributes for
  // longer than the shell has).
  '.gitattributes',
  'site.config.js',
  'package.json',
  'web/package.json',
  'README.md',
  'CHANGELOG.md',
  'DEPLOY.md',
  'LICENSE',
  'AGENTS.md',
  'docs/index.md',
  'docs/discussions/index.md',
  'docs/_data/nav.yml',
  'web/src/pages/Home.jsx',
  'web/src/pages/Privacy.jsx',
  'web/src/pages/Terms.jsx',
  'web/src/pages/layout.jsx',
  // The island registry is where a site names its own components; the engine
  // (web/src/islands.js) stays shell-owned, but overwriting the registry on an
  // update would silently remove every island the site added.
  'web/src/AppIslands.jsx',
  'web/src/pages.css',
  'web/head.html',
  'web/public/icon.svg',
  'web/public/icon-192.png',
  'web/public/icon-512.png',
  'web/public/apple-touch-icon.png',
  'web/public/favicon-32.png',
  'web/public/og-image.png',
  'web/scripts/brand-mark.json',
  'docs/icon.svg',
  'docs/assets/site.css', // create-if-absent stub; an edit is the site's (issue #182)
  // The stamped battery lane says so itself: "This lane is stamped by
  // `coreforge create` and is yours to edit". Every mature tree does - mycelium
  // runs ten jobs through it - so shell-owned meant a staged conflict copy on
  // every update for a file nobody wants merged, the same noise that moved
  // `.gitignore` here. A gate fix still reaches the tree: the lane calls the
  // installed `coreforge`, not a vendored copy.
  '.github/workflows/test.yml',
])

export const SITE_OWNED_PREFIXES = [
  // The entries are the site's words, one file each, and the shell never writes
  // them: an `update` that overwrote a fragment would delete an unreleased note.
  'changelog.d/',
  'web/src/shared/',
  'web/src/themes/',
  'docs/discussions/',
  'labs/',
  'packs/public/',
  'web/public/',
  'web/src/pages/',
  'web/src/data/',
  'web/src/hooks/',
  'web/scripts/',
  'web/functions/',
  // The app adopter's edge half (issue #466): product code, not shell code. The
  // shell stamps neither and audits neither - `check` and `build` read the
  // shipped output, never the functions tree - so an update must classify them
  // as the site's and leave them alone.
  'functions/',
  'migrations/',
]

/** @param {string} rel repo-relative path with forward slashes */
export function ownership(rel) {
  if (GENERATED.has(rel)) return 'generated'
  if (SHELL_EXACT.has(rel)) return 'shell'
  if (SITE_OWNED_EXACT.has(rel)) return 'site'
  if (SITE_OWNED_PREFIXES.some((p) => rel.startsWith(p))) return 'site'
  return 'shell'
}

// `web: { mode: 'external' }` (issue #464): the site brings its own web half -
// its entry, layout, routes, index.html, vite config and ssr.config adapter -
// and the shell owns the identity, the docs lane, the publish/release lanes and
// the output audits. Every web/ path is then the site's except the generated
// identity view and token projection that `sync` must keep writing (the app
// imports them), so `update` cannot report a conflict for a file it did not
// stamp and must not replace the entry graph it cannot see.
export const isExternalWeb = (site) => site?.web?.mode === 'external'

// The app names where its web half lives (issue #477). The defaults are the
// shell's own layout, so a tree that sets none of these is byte-identical to a
// pre-477 stamp. `root: '.'` is the root-level app shape: the entry, src/ and
// vite/ssr config sit at the repo root, and dist is a sibling of the identity.
const relPath = (p) => String(p)
  .replace(/\\/g, '/')
  .split('/')
  .filter((seg) => seg && seg !== '.')
  .join('/')

// Explicit paths are relative to the app's root, the same frame their defaults
// are described in: root 'app' + dist 'out' is app/out, not a repo-root out/.
const underRoot = (root, rel) => [root, rel].filter(Boolean).join('/')

const appName = (root, raw) => {
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  return root ? root.split('/').filter(Boolean).pop() : 'root'
}

// One normalized app descriptor. The single-root form has one of these; the
// multi-app form (`web.apps`) has one per entry. `root` is '' for a repo-root
// app, matching the `root: '.'` spelling.
const appFor = (app, fallback = {}) => {
  const root = app.root === undefined
    ? (fallback.root === undefined ? 'web' : relPath(fallback.root))
    : relPath(app.root)
  const rawDist = app.dist === undefined ? fallback.dist : app.dist
  const rawView = app.identityView === undefined ? fallback.identityView : app.identityView
  const rawTokens = app.tokens === undefined ? fallback.tokens : app.tokens
  return {
    name: appName(root, app.name),
    root,
    dist: underRoot(root, rawDist === undefined ? 'dist' : relPath(rawDist)),
    build: app.build === undefined ? fallback.build : app.build,
    identityView: rawView === false
      ? null
      : underRoot(root, rawView === undefined ? 'src/site.config.js' : relPath(rawView)),
    tokens: rawTokens === false
      ? null
      : underRoot(root, rawTokens === undefined ? 'src/themes/active.css' : relPath(rawTokens)),
  }
}

// The external app roots, in declaration order. A shell tree has none; a
// single-root external app is still one descriptor so callers can iterate
// without a second branch. `web.apps` is the fleet form: one identity, one
// docs lane, one release lane, several built surfaces (Vant's dashboard, home
// and relay).
export const webApps = (site) => {
  if (!isExternalWeb(site)) return []
  const declared = site.web?.apps
  if (Array.isArray(declared)) return declared.map((app) => appFor(app))
  return [appFor(site.web || {})]
}

export const webRoot = (site) => {
  const apps = webApps(site)
  if (apps.length) return apps[0].root
  return site?.web?.root === undefined ? 'web' : relPath(site.web.root)
}

export const webDist = (site) => {
  const apps = webApps(site)
  if (apps.length) return apps[0].dist
  const root = webRoot(site)
  if (site?.web?.dist !== undefined) return underRoot(root, relPath(site.web.dist))
  return underRoot(root, 'dist')
}

export const identityView = (site) => {
  const apps = webApps(site)
  if (apps.length) return apps[0].identityView
  if (site?.web?.identityView === false) return null
  const root = webRoot(site)
  if (site?.web?.identityView !== undefined) return underRoot(root, relPath(site.web.identityView))
  return underRoot(root, 'src/site.config.js')
}

export const themeView = (site) => {
  const apps = webApps(site)
  if (apps.length) return apps[0].tokens
  if (site?.web?.tokens === false) return null
  const root = webRoot(site)
  if (site?.web?.tokens !== undefined) return underRoot(root, relPath(site.web.tokens))
  return underRoot(root, 'src/themes/active.css')
}

const under = (rel, root) => (root ? rel.startsWith(`${root}/`) : false)

// The surfaces `sync` renders INTO the shell's web half. An external app owns
// these files, so sync must not write them: its paper token, its no-flash boot
// and its manifest are its own. The identity view and the token projection stay
// shell-written - the app imports both, and neither is a design decision.
export const webProjections = (site) => {
  const roots = webApps(site).map((app) => app.root)
  if (!roots.length) roots.push(webRoot(site))
  const out = new Set()
  for (const root of roots) {
    const prefix = root ? `${root}/` : ''
    out.add(`${prefix}src/theme-paper.js`)
    out.add(`${prefix}public/theme-boot.js`)
    out.add(`${prefix}public/site.webmanifest`)
  }
  return out
}

// A root-level app carries its entry and source at the repo root, beside the
// shell's identity and docs lane. Only these names are the app's; everything
// else keeps the shell's classification.
const ROOT_APP_EXACT = new Set(['index.html'])
const ROOT_APP_PREFIXES = ['src/', 'public/', 'functions/', 'migrations/']
const ROOT_APP_CONFIG = /^(?:vite|ssr)\.config\.[cm]?[jt]sx?$/

const generatedFor = (rel, site) => {
  if (GENERATED.has(rel)) return true
  const apps = webApps(site)
  if (apps.length) return apps.some((app) => rel === app.identityView || rel === app.tokens)
  return rel === identityView(site) || rel === themeView(site)
}

export const isExternalWebOwned = (rel, site) => {
  if (!isExternalWeb(site)) return false
  if (generatedFor(rel, site)) return false
  const apps = webApps(site)
  if (apps.length) {
    return apps.some((app) => (app.root
      ? under(rel, app.root)
      : ROOT_APP_EXACT.has(rel) || ROOT_APP_PREFIXES.some((p) => rel.startsWith(p)) || ROOT_APP_CONFIG.test(rel)))
  }
  const root = webRoot(site)
  if (root) return under(rel, root)
  return ROOT_APP_EXACT.has(rel) || ROOT_APP_PREFIXES.some((p) => rel.startsWith(p)) || ROOT_APP_CONFIG.test(rel)
}

/** @param {string} rel @param {object} [site] the loaded site.config.js */
export function classify(rel, site) {
  if (isExternalWeb(site)) {
    if (generatedFor(rel, site)) return 'generated'
    if (isExternalWebOwned(rel, site)) return 'site'
  }
  return ownership(rel)
}

export const isShell = (rel) => ownership(rel) === 'shell'
export const isSite = (rel) => ownership(rel) === 'site'
export const isGenerated = (rel) => ownership(rel) === 'generated'
