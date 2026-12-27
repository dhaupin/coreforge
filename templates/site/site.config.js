/**
 * site.config.js - THE site identity, authored once, read everywhere.
 *
 * This is the one file an adopter edits for identity. Everything else derives
 * from it: the bundle imports the generated ESM view (`web/src/site.config.js`,
 * or an external app's `identityView`), and
 * `npm run sync` fans the non-JS surfaces out of it (web/ssr.config.js,
 * docs/freestruct.config.yml, docs/_config.yml,
 * web/public/site.webmanifest). The brand census gate refuses an identity
 * literal that lives anywhere else, so "replace every YOUR... value" is
 * mechanical, not a manual hunt across three languages.
 *
 * If the nearest package.json is `"type": "commonjs"` (a tree whose own tool
 * half is CJS), export with `module.exports =` instead of `export default`:
 * Node loads `.js` by the tree's module type, so the wrong shape for the tree
 * is a parse error. The shell reads both (__COREFORGE_CLI__#218).
 *
 * Named site.config.js, not __NAME__.config.js, on purpose: the config is
 * named for the CONCERN (the site), never the tool. prestruct reads
 * web/ssr.config.js and freestruct discovers docs/freestruct.config.yml - both
 * engine-owned, both DERIVED here. Since freestruct's 1.6 release the YAML
 * is optional: that engine reads this file directly when the YAML is
 * absent.
 * prestruct has no such fallback on purpose - its adapter carries the site's
 * own pages/seo.js overrides, which the engine cannot infer from an identity.
 * A product-named config would force those
 * engines to depend on this repo; this shape keeps the dependency pointing
 * from shell to engines, never the reverse (the derivation model, PRD 5.1).
 *
 * The docs identity (docs/_config.yml, freestruct.config.yml) and the landing
 * identity (ssr.config.js, webmanifest) come from ONE block below, so
 * the landing and the docs cannot disagree about who they are.
 */
const npmUrl = '__NPM_URL__'

export default {
  // --- identity -----------------------------------------------------------
  name: '__NAME__',
  wordmark: __WORDMARK__,
  badge: '__BADGE__',
  tagline: '__TAGLINE__',
  description:
    '__DESCRIPTION__',
  url: '__SITE_URL__',
  docsOnly: __DOCS_ONLY__,
  // Which registries this tree publishes to: npm is the default, and the
  // publish lane is rendered from the set.
  // refuseZero: the 0.x publish refusal, opt-in. Off, because most projects
  // start at 0.x and the refusal was a family policy, not a safety property.
  release: { publishers: [__PUBLISHERS__], refuseZero: false },
  repo: '__REPO_URL__',
  npm: npmUrl,
  author: '__AUTHOR__',
  license: 'MIT',
  keywords:
    '__KEYWORDS__',

  // AI-crawler policy: prestruct writes dist/robots.txt from this block.
  robots: { aeo: { aiBots: 'allow' } },

  // The maker line + org (footer + the docs layout's provenance row).
  maker: { label: '__MAKER_LABEL__', url: '__ORG_URL__' },
  org: { name: '__MAKER_LABEL__', url: '__ORG_URL__' },

  // --- docs ---------------------------------------------------------------
  // docsUrl is the full public docs URL; docsHost is the Jekyll `url` (the
  // freestruct layer reads host + path separately).
  profile: '__PROFILE__',

  mount: {
    path: '/',
    mode: 'root',
  },

  docs: {
    enabled: true,
    title: '__NAME__ docs',
    url: '__DOCS_URL__',
    host: '__DOCS_HOST__',
    baseurl: '__DOCS_BASEURL__',
  },

  // --- theme --------------------------------------------------------------
  // The two axes as data. themeKey/schemeKey are protocol constants shared by
  // the pre-paint bootstrap, both switches, and the docs layout - they are NOT
  // brand, so they stay stable across rebrands.
  layout: {
    kit: '__LAYOUT_KIT__',
  },

  theme: {
    pack: '__THEME_PACK__',
    themeKey: '__THEME_KEY__',
    schemeKey: '__SCHEME_KEY__',
    defaultMode: '__DEFAULT_MODE__',
    defaultScheme: '__DEFAULT_SCHEME__',
  },

  // --- the web half: whose shell is it? ------------------------------------
  // 'shell' (default) is the landing rig this file stamps and `update` keeps.
  // 'external' is an app that brings its own entry, layout, routes, index.html,
  // vite config and ssr.config adapter: __NAME__ still owns the identity, the
  // docs lane, the publish/release lanes and the output audits, but it never
  // writes or judges the web source - and `update` reports no conflict for it.
  // An external web adopts an existing app (`update --adopt`); `create` stamps
  // the shell's web, so it always writes mode 'shell'. An app outside `web/`
  // names `root` ('.' for the repo root), `dist`, `build`, and optionally
  // `identityView`/`tokens`; those paths are relative to `root`. Several built
  // surfaces use `web.apps` instead. See DEPLOY.md.
  web: {
    mode: 'shell',
  },

  // --- build lifecycle (the site's engine runs inside the shell) ----------
  build: {
    prebuild: [],
    // After the web build, before the head/shipped audits: an asset generated
    // from the built tree (a service worker, an asset manifest) cannot run in
    // prebuild - the build that produces what it reads has not run yet.
    postbuild: [],
    check: [],
    verify: [],
  },

  // --- performance budget (gzip KB) ----------------------------------------
  performance: {
    jsKb: 200,
    cssKb: 30,
  },

  // --- nav vocabulary -----------------------------------------------------
  // ONE list the header, the burger sidebar, and the footer all render from.
  // 'site' = internal route (NavLink-active); 'out' = external surface (the
  // header GitHub icon replaces this entry's label there; the footer still
  // renders the text link).
  nav: [
    { label: 'Home', to: '/', end: true, group: 'site' },
    { label: 'Why', to: '/why', group: 'site' },
    { label: 'What', to: '/what', group: 'site' },
    { label: 'How', to: '/how', group: 'site' },
    { label: 'Kit', to: '/kit', group: 'site' },
    { label: 'Docs', href: '__DOCS_URL__', group: 'out' },
    ...(npmUrl ? [{ label: 'npm', href: npmUrl, group: 'out' }] : []),
    { label: 'GitHub', href: '__REPO_URL__', group: 'out' },
  ],
  // Footer-only extras (legal + provenance). Keep legal labels smaller than
  // the nav; provenance links belong in the footer, not the header.
  footerExtras: [
    { label: 'Terms', href: '/terms' },
    { label: 'Privacy', href: '/privacy' },
  ],

  // --- suite launcher -----------------------------------------------------
  // One list feeds both headers; the launcher sits LEFT of the burger.
  // A site with no suite ships an empty list and renders nothing.
  apps: [],

  // --- routes -------------------------------------------------------------
  // One entry per Route in web/src/AppLayout.jsx; drives the sitemap, the
  // prerender list, and the per-page meta. `title`/`description` are the
  // canonical per-route meta; the page component may override via usePageMeta.
  routes: [
    {
      path: '/',
      priority: '1.0',
      changefreq: 'monthly',
      meta: {
        title: '__HOME_TITLE__',
        description:
          '__HOME_DESCRIPTION__',
      },
    },
    {
      path: '/why',
      priority: '0.8',
      changefreq: 'monthly',
      meta: {
        title: 'Why a shell - one identity, not three copies',
        description:
          'A site is built by three tools and the identity is copied into each. What that costs a team, and the four things the shell does about it.',
      },
    },
    {
      path: '/what',
      priority: '0.8',
      changefreq: 'monthly',
      meta: {
        title: 'What the shell is - identity, pack, generated set, gates',
        description:
          'The parts: one identity file, one theme pack, the surfaces sync generates from them, the gates that refuse drift, and the six hooks a site owns.',
      },
    },
    {
      path: '/how',
      priority: '0.8',
      changefreq: 'monthly',
      meta: {
        title: 'How a site joins the shell - five steps to a green check',
        description:
          'Stamp, rebrand, write, gate, ship: one command per step, and the receipt each one should print.',
      },
    },
    {
      path: '/kit',
      priority: '0.6',
      changefreq: 'monthly',
      meta: {
        title: 'Style guide - every primitive the shell ships',
        description:
          'Color, type, forms, feedback, overlays, media, tooltips, and icons on one page: the theme as a contract you can look at.',
      },
    },
    {
      path: '/terms',
      priority: '0.3',
      changefreq: 'yearly',
      meta: {
        title: 'Terms | __NAME__',
        description: 'Terms of use for the shell and this site: what you may build with it, and the warranty it does not carry.',
      },
    },
    {
      path: '/privacy',
      priority: '0.3',
      changefreq: 'yearly',
      meta: {
        title: 'Privacy | __NAME__',
        description: 'What this site collects: nothing hidden, no tracking states to find, and no third-party script reading your page.',
      },
    },
  ],

  // The static 404 the host serves every miss; the shape + copy match
  // pages/NotFound.jsx so the host-not-found and the hydrate-not-found read
  // as one page, not two.
  notFound: {
    heading: '404',
    body: 'That page does not exist here.',
    primaryCta: { label: 'Back home', href: '/' },
  },
}
