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

const fs = require('fs')
const path = require('path')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()

const normalize = (p) => {
  const bare = p.split(/[?#]/)[0]
  return bare.length > 1 ? bare.replace(/\/+$/, '') : bare
}

// The docs menu is the same link repeated on every docs page
// (docs/_layouts/default.html renders site.data.nav), and nothing read it: a
// dead entry passed every gate, and an unparseable nav.yml passed too - the
// docs build then died in Jekyll on a Psych error while the battery said PASS
// (coreforge#351). Permalinks are baseurl-relative WITHOUT a leading slash and
// nav urls are baseurl-relative WITH one, so both normalize to a bare path.
const NAV_FILE = path.join(ROOT, 'docs', '_data', 'nav.yml')
const bare = (p) => p.replace(/^\/+/, '').replace(/\/+$/, '')

function docsPermalinks() {
  const found = new Set()
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!e.name.startsWith('_')) walk(path.join(d, e.name))
        continue
      }
      if (!e.name.endsWith('.md')) continue
      const m = fs.readFileSync(path.join(d, e.name), 'utf8').match(/^permalink: (\S+)/m)
      if (m) found.add(bare(m[1]))
    }
  }
  if (fs.existsSync(path.join(ROOT, 'docs'))) walk(path.join(ROOT, 'docs'))
  return found
}

function docsNavItems(node, out = []) {
  if (Array.isArray(node)) {
    for (const n of node) docsNavItems(n, out)
  } else if (node && typeof node === 'object') {
    if (typeof node.url === 'string') out.push(node)
    for (const v of Object.values(node)) if (v && typeof v === 'object') docsNavItems(v, out)
  }
  return out
}

;(async () => {
  const site = await loadSiteConfig(ROOT)
  const routes = (site.routes || []).map((r) => normalize(r.path))
  const staticRoutes = routes.filter((p) => !p.includes(':'))
  const paramPrefixes = routes.filter((p) => p.includes(':')).map((p) => p.split('/:')[0])

  // An external app owns its route table (web.ssr.config), and coreforge never
  // sees that table. `site.routes` may be empty because the app never copied
  // the shell's list, or stale because a conversion left it behind; either way
  // it is not the app's truth. Do not turn that into a nav failure - the app's
  // own router decides where its vocabulary points.
  const appOwnsRoutes = site.web?.mode === 'external'
  const lists = appOwnsRoutes
    ? []
    : [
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

  // docs.enabled: false means the docs half is the app's own rig (or absent);
  // its nav must not be graded against coreforge's permalink contract.
  if (site.docs?.enabled !== false && fs.existsSync(NAV_FILE)) {
    let menu
    try {
      menu = require('js-yaml').load(fs.readFileSync(NAV_FILE, 'utf8'))
    } catch (e) {
      problems.push(`docs nav: docs/_data/nav.yml does not parse (${e.message.split('\n')[0]}) - Jekyll fails the docs build on it`)
      menu = null
    }
    if (menu) {
      const perms = docsPermalinks()
      for (const item of docsNavItems(menu)) {
        if (!item.url.startsWith('/') || item.url.startsWith('//')) continue
        checked++
        if (!perms.has(bare(item.url))) {
          problems.push(`docs nav: "${item.title || item.url}" -> ${item.url} has no page in docs/ (docs/_data/nav.yml)`)
        }
      }
    }
  }

  if (problems.length) {
    console.error('NAV: FAIL')
    for (const p of problems) console.error('  ' + p)
    console.error('  (add the route, or drop the link - a nav entry renders on every page)')
    process.exit(1)
  }
  console.log(`NAV: PASS (${checked} internal link(s) across nav, footer, apps, and the docs menu${appOwnsRoutes ? '; the app owns its route table' : ''})`)
})().catch((e) => {
  console.error(`NAV: FAIL (${e.message})`)
  process.exit(1)
})
