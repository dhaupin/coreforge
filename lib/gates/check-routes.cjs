#!/usr/bin/env node
'use strict'

// route:check - the sitemap truth (site.config.routes) and the client route
// table (web/src/pages/routes.jsx) must agree. A path in one and not the other
// is a page that prerenders but 404s (or a page that ships but never bakes).

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()

;(async () => {
  const site = await loadSiteConfig(ROOT)
  const configPaths = (site.routes || []).map((r) => r.path)
  const jsx = fs.readFileSync(path.join(ROOT, 'web', 'src', 'pages', 'routes.jsx'), 'utf8')
  const clientPaths = [...jsx.matchAll(/path:\s*'([^']+)'/g)].map((m) => m[1])
  // The shape first, because a path that is not root-absolute never matches:
  // prestruct bakes `/kit` from `kit` and the router only ever serves `/kit`, so
  // comparing the two tables reported "missing from routes.jsx: kit" - a message
  // that sends the reader to add a route that cannot work. A path listed twice is
  // one page and two sitemap entries, which no comparison catches either.
  const shape = (p) =>
    typeof p === 'string' && /^\/\S*$/.test(p) && !p.includes('//')
  const badShape = [
    ...configPaths.filter((p) => !shape(p)).map((p) => ['site.config.js', p]),
    ...clientPaths.filter((p) => !p.includes(':') && !shape(p)).map((p) => ['web/src/pages/routes.jsx', p]),
  ]
  const dupes = configPaths.filter((p, i) => configPaths.indexOf(p) !== i)
  if (badShape.length || dupes.length) {
    console.error('ROUTE TABLE: FAIL')
    for (const [where, p] of badShape) {
      console.error(`  ${where}: route path ${JSON.stringify(p)} must be root-absolute (a page lives at /kit, so "kit" is a path no request reaches)`)
    }
    for (const p of [...new Set(dupes)]) console.error(`  site.config.js: ${p} is listed twice (one page, two sitemap entries)`)
    process.exit(1)
  }

  const missing = configPaths.filter((p) => !clientPaths.includes(p))
  const extra = clientPaths.filter((p) => !configPaths.includes(p) && !p.includes(':'))
  if (missing.length || extra.length) {
    console.error('ROUTE TABLE: FAIL')
    for (const p of missing) console.error(`  missing from routes.jsx: ${p}`)
    for (const p of extra) console.error(`  missing from site.config.routes: ${p}`)
    process.exit(1)
  }
  console.log(`ROUTE TABLE: PASS (${configPaths.length} route(s) agree)`)
})().catch((e) => {
  console.error(`ROUTE TABLE: FAIL (${e.message})`)
  process.exit(1)
})
