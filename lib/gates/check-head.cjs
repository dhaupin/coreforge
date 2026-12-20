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
// Three legs, all read from the baked HTML:
//   1. no comment is left open before `</head>` (the split signature);
//   2. no comment tail sits between `</head>` and `<body>`;
//   3. a tag the page claims (og:title, application/ld+json) survives comment
//      stripping - a tag inside a comment is not a tag.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
// --dist is relative to --root (absolute works too). A site whose output an
// external generator owns has no web/dist, so the gate reads the dir it is
// given; the default is the shell's.
const DIST = path.resolve(ROOT, flag('--dist') || path.join('web', 'dist'))

const problems = []
const pages = []

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.html')) pages.push(p)
  }
}

if (!fs.existsSync(DIST)) {
  console.log(`HEAD: SKIP (no ${path.relative(ROOT, DIST) || DIST} - the gate runs over a build)`)
  process.exit(0)
}
walk(DIST)
// An existing dist with no HTML is not a pass. A prerender that emitted only
// assets, or a --dist pointed at the wrong dir (the documented a-la-carte call
// is `--root . --dist <dir>`), read as "0 baked page(s)" and PASSED - a false
// green on the one audit that grades the shipped bytes.
if (!pages.length) {
  console.error(`HEAD: FAIL (no .html under ${path.relative(ROOT, DIST) || DIST} - the build emitted nothing, or --dist names the wrong directory)`)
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
}

if (problems.length) {
  console.error(`HEAD: FAIL (${problems.length} problem(s) in ${pages.length} baked page(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`HEAD: PASS (${pages.length} baked page(s): comments balanced, no leak, claimed tags are real)`)
