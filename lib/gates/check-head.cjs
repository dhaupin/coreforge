#!/usr/bin/env node
'use strict'

// check-head - the baked <head> must still be a head.
//
// prestruct anchors its injected tags (deploy-id, Open Graph, JSON-LD) at the
// first `</head>` in the document. Anything that spells that tag out earlier -
// a comment in `head.html` did - moves the injection into the comment and
// leaks the comment's tail into the page as text. The SEO audit did not catch
// it because the tags were still there as bytes; they were just commented out.
//
// Four legs, all read from the baked HTML:
//   1. no comment is left open before `</head>` (the split signature);
//   2. no comment tail sits between `</head>` and `<body>`;
//   3. a tag the page claims (og:title, application/ld+json) survives comment
//      stripping - a tag inside a comment is not a tag;
//   4. no FETCHED asset rides http on a page served over https (mixed content -
//      the browser blocks it, so the build is green and the feature is dead).

const fs = require('node:fs')
const path = require('node:path')

const { flag, rejectUnknown } = require('../gate-flags.cjs')
rejectUnknown(['--root', '--dist'])
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
// --dist is relative to --root (absolute works too). A site whose output an
// external generator owns has no web/dist, so the gate reads the dir it is
// given; the default is the shell's.
const DIST_FLAG = flag('--dist')
const DIST = path.resolve(ROOT, DIST_FLAG || path.join('web', 'dist'))
// A path the reader can act on: a relative one only when it stays inside the
// audited tree (path.relative to /tmp reads "../../../tmp/x", which names
// nothing a human can use).
const show = (p) => {
  const rel = path.relative(ROOT, p)
  return rel && !rel.startsWith('..') ? rel : p
}

const problems = []
const pages = []

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.html')) pages.push(p)
  }
}

if (fs.existsSync(DIST) && !fs.statSync(DIST).isDirectory()) {
  console.error(`HEAD: FAIL (--dist ${DIST} is not a directory - name the directory the build wrote)`)
  process.exit(1)
}
if (!fs.existsSync(DIST)) {
  // An explicit --dist is a claim about where the output is. If it is not
  // there, the audit graded nothing - and a typo'd path would otherwise read
  // as a clean PASS. Only the derived default may skip: before a build, no
  // web/dist is the normal state, not a mistake.
  if (DIST_FLAG) {
    console.error(`HEAD: FAIL (--dist ${DIST} does not exist - name the directory the build wrote)`)
    process.exit(1)
  }
  console.log(`HEAD: SKIP (no ${show(DIST)} - the gate runs over a build)`)
  process.exit(0)
}
walk(DIST)
// An existing dist with no HTML is not a pass. A prerender that emitted only
// assets, or a --dist pointed at the wrong dir (the documented a-la-carte call
// is `--root . --dist <dir>`), read as "0 baked page(s)" and PASSED - a false
// green on the one audit that grades the shipped bytes.
if (!pages.length) {
  console.error(`HEAD: FAIL (no .html under ${show(DIST)} - the build emitted nothing, or --dist names the wrong directory)`)
  process.exit(1)
}

for (const file of pages) {
  const rel = path.relative(ROOT, file)
  const text = fs.readFileSync(file, 'utf8')
  const close = text.indexOf('</head>')
  if (close === -1) { problems.push(`${rel}: no </head>`); continue }

  const head = text.slice(0, close)
  const open = (head.match(/<!--/g) || []).length
  const shut = (head.match(/-->/g) || []).length
  if (open !== shut) {
    problems.push(`${rel}: ${open} <!-- and ${shut} --> before </head> - an unclosed comment; something spells the closing head tag out (prestruct injects at the first one)`)
  }

  const body = text.indexOf('<body')
  if (body !== -1 && text.slice(close, body).includes('-->')) {
    problems.push(`${rel}: comment text leaked between </head> and <body>`)
  }

  const stripped = text.replace(/<!--[\s\S]*?-->/g, '')
  for (const tag of ['og:title', 'application/ld+json']) {
    if (text.includes(tag) && !stripped.includes(tag)) {
      problems.push(`${rel}: ${tag} exists only inside a comment - the page does not actually ship it`)
    }
  }

  // Mixed content: a page served over https that FETCHES an asset over http is
  // blocked outright (active: script, stylesheet, iframe) or upgraded/blocked
  // (passive: image, font). The build succeeds, the CSP is graded elsewhere, and
  // the only symptom is a feature that does nothing in production. Navigation
  // (`<a href>`, `<area href>`), metadata (`<link rel=canonical>`, `xmlns`) and
  // comments are not fetches and stay out of scope (coreforge#444).
  const FETCH_ATTR = ['src', 'srcset', 'poster', 'data']
  const FETCH_REL = new Set(['stylesheet', 'icon', 'preload', 'prefetch', 'modulepreload', 'manifest', 'apple-touch-icon', 'apple-touch-startup-image', 'mask-icon', 'prerender', 'preconnect', 'dns-prefetch'])
  const comments = []
  for (const c of text.matchAll(/<!--[\s\S]*?-->/g)) comments.push([c.index, c.index + c[0].length])
  const inComment = (i) => comments.some(([a, b]) => i >= a && i < b)
  const lineOf = (i) => text.slice(0, i).split('\n').length
  for (const m of text.matchAll(/<([a-zA-Z][\w:-]*)([^>]*)>/g)) {
    if (inComment(m.index)) continue
    const tag = m[1].toLowerCase()
    const attrs = m[2]
    const get = (name) => {
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const a = new RegExp(`(?:^|\\s)${esc}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs)
      return a ? (a[2] ?? a[3] ?? a[4] ?? '') : null
    }
    const rels = (get('rel') || '').toLowerCase().split(/\s+/).filter(Boolean)
    const fetching = FETCH_ATTR.filter((a) => get(a) !== null)
    const hrefFetches = (tag === 'link' && rels.some((r) => FETCH_REL.has(r))) || tag === 'image' || tag === 'use'
    if (hrefFetches && get('href') !== null) fetching.push('href')
    if (hrefFetches && get('xlink:href') !== null) fetching.push('xlink:href')
    for (const attr of fetching) {
      const value = get(attr)
      if (/(^|[\s,])http:\/\//i.test(value)) {
        problems.push(`${rel}:${lineOf(m.index)}: <${tag} ${attr}="${value}"> fetches over http - a browser blocks it on an https page (mixed content); use https:// or a root-relative path`)
      }
    }
  }
}

if (problems.length) {
  console.error(`HEAD: FAIL (${problems.length} problem(s) in ${pages.length} baked page(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`HEAD: PASS (${pages.length} baked page(s): comments balanced, no leak, claimed tags are real, no mixed content)`)
