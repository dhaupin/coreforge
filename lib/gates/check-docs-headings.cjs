#!/usr/bin/env node
'use strict'

// check-docs-headings - one H1 per docs page, counted where the reader sees it.
//
// Every page under an aggregated docs mount served two H1s with the same text
// (appstruct's eighteen packages, creadev's /security/ and /qos/): the
// projection minted `# title` from the front matter in front of a source page
// that already opened with its own H1. It shipped through twelve passing
// docs-packages tests and survived a release, because nothing in the chain
// counted headings - poststruct grades "one h1" on the WEB half's dist, and the
// docs half had no equivalent (coreforge#437).
//
// The gate reads the PROJECTED page, not the source: a package page with no H1
// is a fragment the projection completes from `title:`, which is legitimate.
// A `#` inside a fence is code (a bash comment), not structure - the shell's own
// pages carry several - and a setext underline is a heading too, so a page that
// mixes the two shapes is counted honestly. Raw `<h1>` counts: a page that
// hand-writes one and also opens with `#` ships two.

const fs = require('node:fs')
const path = require('node:path')
const { resolveRoot } = require('../root.cjs')
const { SKIP_DIRS } = require('../skip-dirs.cjs')

const ROOT = resolveRoot()
const DOCS = path.join(ROOT, 'docs')

const ATX = /^ {0,3}#(?=\s|$)/
const SETEXT = /^ {0,3}=+\s*$/
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const RAW_H1 = /<h1[\s>]/i

// Jekyll's private directories (`_layouts`, `_includes`, `_data`, `_site`) hold
// the rig and the build output, not pages: an `_includes` fragment has no H1 by
// design.
function pages(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('_')) continue
      pages(p, acc)
    } else if (e.name.endsWith('.md')) acc.push(p)
  }
  return acc
}

function headings(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.replace(/\r$/, ''))
  const out = []
  let i = 0
  if (lines[0] !== undefined && lines[0].trim() === '---') {
    i = 1
    while (i < lines.length && lines[i].trim() !== '---') i++
    i++
  }
  let fence = null
  for (; i < lines.length; i++) {
    const line = lines[i]
    const f = FENCE.exec(line)
    if (f) {
      if (!fence) fence = { char: f[1][0], len: f[1].length }
      else if (f[1][0] === fence.char && f[1].length >= fence.len && line.trim() === f[1]) fence = null
      continue
    }
    if (fence) continue
    if (ATX.test(line)) out.push(i + 1)
    else if (SETEXT.test(line) && i > 0 && lines[i - 1].trim() && !ATX.test(lines[i - 1])) out.push(i)
    else if (RAW_H1.test(line)) out.push(i + 1)
  }
  return out
}

if (!fs.existsSync(DOCS)) {
  console.log('HEADINGS: SKIP (no docs/ - the docs half is not here)')
  process.exit(0)
}

const problems = []
const files = pages(DOCS)
for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  const found = headings(file)
  if (found.length === 1) continue
  if (found.length === 0) {
    problems.push(`${rel}: no H1 - a docs page opens with one (a package page with none is a fragment the projection completes from title:)`)
  } else {
    problems.push(`${rel}:${found[0]}: ${found.length} H1s (line ${found.join(', ')}) - one H1 per page`)
  }
}

if (problems.length) {
  console.error('HEADINGS: FAIL')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`HEADINGS: PASS (${files.length} page(s), one H1 each)`)
