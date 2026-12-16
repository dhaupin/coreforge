#!/usr/bin/env node
'use strict'

// NAV: every internal link in the site's own vocabulary resolves to a route.
//
// The nav list feeds the header, the burger, and the footer on every page, so a
// nav entry with no route is a 404 repeated site-wide - the most expensive
// broken link a site can ship. route:check proves the route table and the
// client agree; nothing proved the links the site writes into its own nav.
// Found live: monoforge and packstruct carried `{ label: 'Kit', to: '/kit' }`
// after the page was dropped, and every baked page linked to it.
//
// Only the site's vocabulary is checked: `to`/`href`/`url` values that start
// with a single `/`. Absolute URLs, `#anchors`, and `mailto:` are the site's
// business, and a parameter route (`/blog/:slug`) matches by its static prefix.

const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()

const normalize = (p) => {
  const bare = p.split(/[?#]/)[0]
  return bare.length > 1 ? bare.replace(/\/+$/, '') : bare
}

;(async () => {
  const site = await loadSiteConfig(ROOT)
  const routes = (site.routes || []).map((r) => normalize(r.path))
  const staticRoutes = routes.filter((p) => !p.includes(':'))
  const paramPrefixes = routes.filter((p) => p.includes(':')).map((p) => p.split('/:')[0])

  const lists = [
    ['nav', site.nav || []],
    ['footerExtras', site.footerExtras || []],
    ['apps', site.apps || []],
  ]

  const problems = []
  let checked = 0
  for (const [name, list] of lists) {
    for (const item of list) {
      const target = item.to || item.href || item.url
      if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//')) continue
      checked++
      const path = normalize(target)
      const ok = staticRoutes.includes(path) || paramPrefixes.some((pre) => pre && path.startsWith(pre))
      if (!ok) problems.push(`${name}: "${item.label || item.name || item.id}" -> ${target} has no route`)
    }
  }

  if (problems.length) {
    console.error('NAV: FAIL')
    for (const p of problems) console.error('  ' + p)
    console.error('  (add the route, or drop the link - a nav entry renders on every page)')
    process.exit(1)
  }
  console.log(`NAV: PASS (${checked} internal link(s) across nav, footer, and apps)`)
})().catch((e) => {
  console.error(`NAV: FAIL (${e.message})`)
  process.exit(1)
})
