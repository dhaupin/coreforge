#!/usr/bin/env node
'use strict'

// route:check - the sitemap truth (site.config.routes) and the client route
// table (web/src/pages/routes.jsx) must agree. A path in one and not the other
// is a page that prerenders but 404s (or a page that ships but never bakes).

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot } = require('../root.cjs')

const ROOT = resolveRoot()

;(async () => {
  const site = (await import(pathToFileURL(path.join(ROOT, 'site.config.js')).href)).default
  const configPaths = (site.routes || []).map((r) => r.path)
  const jsx = fs.readFileSync(path.join(ROOT, 'web', 'src', 'pages', 'routes.jsx'), 'utf8')
  const clientPaths = [...jsx.matchAll(/path:\s*'([^']+)'/g)].map((m) => m[1])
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
