#!/usr/bin/env node
'use strict'

// check-docs-url - the docs link points where the docs actually are.
//
// `docs.host`, `docs.baseurl` and `docs.url` are three fields because the docs
// lane has three legitimate shapes: a subdomain (https://docs.acme.dev + /),
// a path on the same origin (https://acme.dev + /docs), and a separate host
// with a path (https://docs.example.org + /acme - a Pages project site). The
// footer renders `docs.url`, so a `url` that is not `host + baseurl` ships a
// link nobody checked. Found on a real stamp: a site at
// https://mycelium.creadev.org was created without docs flags and got
// https://docs.mycelium.creadev.org/mycelium, while its docs answered at
// https://docs.creadev.org/mycelium.
//
// The check is deliberately narrow: consistency, not policy. A host that is
// neither the site's own nor a docs. subdomain is legitimate (a Pages org
// domain is exactly that), so it is reported as a note, never a failure.

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { loadSiteConfig } = require('../root.cjs')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))

const strip = (v) => String(v || '').replace(/\/+$/, '')

async function main() {
  const cfg = path.join(ROOT, 'site.config.js')
  if (!fs.existsSync(cfg)) {
    console.log('DOCS URL: SKIP (no site.config.js)')
    return
  }
  const site = await loadSiteConfig(cfg)
  const docs = site.docs || {}
  if (docs.enabled === false) {
    console.log('DOCS URL: PASS (docs disabled - no link to check)')
    return
  }
  if (!docs.url) {
    console.error('DOCS URL: FAIL (docs.enabled is not false, but docs.url is empty)')
    process.exit(1)
  }
  const expected = strip(docs.host) + strip(docs.baseurl)
  if (strip(docs.url) !== expected) {
    console.error(`DOCS URL: FAIL (docs.url "${docs.url}" is not docs.host + docs.baseurl "${expected}")`)
    process.exit(1)
  }
  let note = ''
  try {
    const siteHost = new URL(site.url).host
    const docsHost = new URL(docs.url).host
    if (docsHost !== siteHost && docsHost !== `docs.${siteHost}`) {
      note = ` (host "${docsHost}" is neither the site nor a docs. subdomain - fine for a Pages org domain, just make sure it resolves)`
    }
  } catch {
    // a malformed url is caught by the equality check above
  }
  console.log(`DOCS URL: PASS (${docs.url})${note}`)
}

main().catch((e) => {
  console.error(`DOCS URL: FAIL (${e.message})`)
  process.exit(1)
})
