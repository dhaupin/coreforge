#!/usr/bin/env node
'use strict'

// shared:check - a page that lives on both halves must be Liquid-free.
//
// `web/src/shared/<name>.md` is the only copy of a page the landing and the
// docs lane both render (AGENTS.md rule 11). The landing projects it through
// `web/src/components/Markdown.jsx`, which has no template engine; `sync`
// writes `docs/<name>.md` from the same body, and Jekyll runs Liquid on the raw
// file BEFORE markdown. So a token is printed by one half and evaluated by the
// other, and the drift is silent in both directions.
//
// A fence is not an escape hatch: Liquid runs before the fence is parsed, so
// `{{ site.title }}` inside a code block is evaluated too. That is why the leg
// refuses a token anywhere in the file, and why the message says so - the
// obvious "fix" (wrap it in a fence) is the one that does not work
// (coreforge#445).
//
// A page that needs Liquid belongs in `docs/` alone (one home, one renderer); a
// page that needs to SHOW a token writes the braces as HTML entities.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const DIR = path.join(ROOT, 'web', 'src', 'shared')

if (!fs.existsSync(DIR)) {
  console.log('SHARED: SKIP (no web/src/shared - the tree has no page on both halves)')
  process.exit(0)
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).sort()
if (!files.length) {
  console.log('SHARED: SKIP (web/src/shared holds no .md page)')
  process.exit(0)
}

const problems = []
for (const file of files) {
  const rel = path.join('web', 'src', 'shared', file)
  const lines = fs.readFileSync(path.join(DIR, file), 'utf8').split('\n')
  lines.forEach((line, i) => {
    const token = line.match(/\{\{|\{%/)
    if (!token) return
    problems.push(
      `${rel}:${i + 1}: Liquid token "${token[0]}" in a page both halves render - the landing prints it literally and the docs lane evaluates it (a fence does not help: Liquid runs before markdown). Move the page to docs/ if it needs Liquid, or write the braces as &#123;&#123; to show them`,
    )
  })
}

if (problems.length) {
  console.error(`SHARED: FAIL (${problems.length} Liquid token(s) in ${files.length} shared page(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`SHARED: PASS (${files.length} shared page(s), Liquid-free)`)
