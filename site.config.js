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
 * is a parse error. The shell reads both (coreforge#218).
 *
 * Named site.config.js, not coreforge.config.js, on purpose: the config is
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
const npmUrl = 'https://www.npmjs.com/package/coreforge'

export default {
  // --- identity -----------------------------------------------------------
  name: 'coreforge',
  wordmark: { accent: 'core', rest: 'forge' },
  badge: 'beta',
  tagline: 'One repo, every site: one brand file, zero drift.',
  description:
    'The shell the struct family ships sites from: a landing rig, a docs rig, and the CI/release plumbing, all driven from one brand file.',
  url: 'https://coreforge.creadev.org',
  docsOnly: false,
  // Which registries this tree publishes to: npm is the default, and the
  // publish lane is rendered from the set.
  // refuseZero: the 0.x publish refusal, opt-in. Off, because most projects
  // start at 0.x and the refusal was a family policy, not a safety property.
  release: { publishers: ['npm'], refuseZero: false },
  repo: 'https://github.com/dhaupin/coreforge',
  npm: npmUrl,
  author: 'dhaupin',
  license: 'MIT',
  keywords:
    'coreforge, boilerplate, shell, docs, jekyll, landing-page, prerender, react, vite, github-pages, cloudflare-pages',

  // AI-crawler policy: prestruct writes dist/robots.txt from this block.
  robots: { aeo: { aiBots: 'allow' } },

  // The maker line + org (footer + the docs layout's provenance row).
  maker: { label: 'Creadev.org', url: 'https://creadev.org' },
  org: { name: 'Creadev.org', url: 'https://creadev.org' },

  // --- docs ---------------------------------------------------------------
  // docsUrl is the full public docs URL; docsHost is the Jekyll `url` (the
  // freestruct layer reads host + path separately).
  profile: 'landing',

  mount: {
    path: '/',
    mode: 'root',
  },

  docs: {
    enabled: true,
    title: 'coreforge docs',
    url: 'https://docs.creadev.org/coreforge',
    host: 'https://docs.creadev.org',
    baseurl: '/coreforge',
  },

  // --- theme --------------------------------------------------------------
  // The two axes as data. themeKey/schemeKey are protocol constants shared by
  // the pre-paint bootstrap, both switches, and the docs layout - they are NOT
  // brand, so they stay stable across rebrands.
  layout: {
    kit: 'default',
  },

  theme: {
    pack: 'default',
    themeKey: 'site-theme',
    schemeKey: 'site-paint-scheme',
    defaultMode: 'light',
    defaultScheme: 'petrol',
  },

  // --- the web half: whose shell is it? ------------------------------------
  // 'shell' (default) is the landing rig this file stamps and `update` keeps.
  // 'external' is an app that brings its own entry, layout, routes, index.html,
  // vite config and ssr.config adapter: coreforge still owns the identity, the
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
    { label: 'Docs', href: 'https://docs.creadev.org/coreforge', group: 'out' },
    ...(npmUrl ? [{ label: 'npm', href: npmUrl, group: 'out' }] : []),
    { label: 'GitHub', href: 'https://github.com/dhaupin/coreforge', group: 'out' },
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
  apps: [
    { order: 10, id: "vant", name: "Vant", url: "https://vant.creadev.org", blurb: "The agent OS that remembers its own work: a git-backed brain served over MCP, governed like any member." },
    { order: 20, id: "coreforge", name: "Coreforge", url: "https://coreforge.creadev.org", blurb: "The site rig: one config file, eight site verbs, two surfaces, zero hand-editing of brand data." },
    { order: 30, id: "monoforge", name: "Monoforge", url: "https://monoforge.creadev.org", blurb: "The stamp: new, cut, doctor, and lock, so a repo is born from proven blocks with its truth slots filled." },
    { order: 40, id: "crashtest", name: "Crashtest", url: "https://crashtest.creadev.org", blurb: "Adversarial in-process QA: seeded campaigns whose verdicts refuse new exploits by name." },
    { order: 50, id: "eyestruct", name: "Eyestruct", url: "https://eyestruct.creadev.org", blurb: "Deterministic look and diff over the rendered surface, with committed visual memory in labs/.eyes/." },
    { order: 60, id: "poststruct", name: "Poststruct", url: "https://poststruct.creadev.org", blurb: "Audit what shipped: baked HTML, links, i18n, and feeds, plus the family voice module." },
    { order: 70, id: "govstruct", name: "Govstruct", url: "https://govstruct.creadev.org", blurb: "The controller layer: one manifest of members, one render surface per shape, one doctor that verifies suite truth." },
    { order: 80, id: "memstruct", name: "Memstruct", url: "https://memstruct.creadev.org", blurb: "The memory interchange: one record format and one merge contract, so any two memory systems exchange memory without a rewrite." },
    { order: 90, id: "gamestruct", name: "Gamestruct", url: "https://gamestruct.creadev.org", blurb: "One semantic tree, two lanes: the same named, role-tagged nodes serve a human on a screen reader and a machine agent, with one event stream." },
    { order: 100, id: "prestruct", name: "Prestruct", url: "https://prestruct.creadev.org", blurb: "Build-time prerendering and structured-data injection: one baked page per route, one sitemap." },
    { order: 110, id: "freestruct", name: "Freestruct", url: "https://freestruct.creadev.org", blurb: "The after-build SEO layer: runs and injects over the baked output, basePath aware." },
    { order: 120, id: "gistory", name: "Gistory", url: "https://gistory.creadev.org", blurb: "The prompt keeper and the prototype factory: staging trees plus the ferry that lands proven blocks." },
    { order: 130, id: "stegoframe", name: "Stegoframe", url: "https://stegoframe.creadev.org", blurb: "A steganography frame for carrying payloads inside images." },
    { order: 140, id: "audithole", name: "Audithole", url: "https://audithole.creadev.org", blurb: "A hole to drop an audit through: inspect what a build shipped." },
    { order: 150, id: "migrare", name: "Migrare", url: "https://migrare.creadev.org", blurb: "A migration tool, parked: the work is on hold and the rebrand is deferred, so it stays a status, not a removal." },
    { order: 160, id: "packstruct", name: "Packstruct", url: "https://packstruct.creadev.org", blurb: "The shared /packs spec and its zero-dependency lint CLI; one manifest, entry, and lifecycle contract." },
    { order: 170, id: "creadev", name: "Creadev.org", url: "https://creadev.org", blurb: "The shop and the home site: the reference deployment every other member is proven against." },
    { order: 180, id: "synmergia", name: "Synmergia", url: "https://synmergia.com", blurb: "The reference deployment: 55 families, 344 edges; the runtime loader, the authoring baseline and the public Codex all read the declaration." },
    { order: 190, id: "tresridge", name: "Tresridge", url: "https://tresridge.creadev.org", blurb: "The .tres relation standard: one edge grammar, one resolution contract, many hosts. Speaks packstruct v1 as both host and producer." },
    { order: 200, id: "railyard", name: "Railyard", url: "https://railyard.creadev.org", blurb: "The composer and the real factory: declares the suite, holds the mount registry, dispatches work across it." },
  ],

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
        title: 'coreforge - the shell the struct family ships sites from',
        description:
          'One repo, every site: the landing rig, the docs rig, and the CI/release plumbing the struct family keeps re-porting, all driven from one brand file.',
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
        title: 'Terms | coreforge',
        description: 'Terms of use for the shell and this site: what you may build with it, and the warranty it does not carry.',
      },
    },
    {
      path: '/privacy',
      priority: '0.3',
      changefreq: 'yearly',
      meta: {
        title: 'Privacy | coreforge',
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
