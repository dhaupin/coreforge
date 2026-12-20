#!/usr/bin/env node
// check-changelog.cjs - the changelog's top heading is the version the tree
// ships, and a Fixed entry names the issue it fixed.
//
// A release is a claim, and the changelog is its receipt: the version in
// `package.json` has to appear as a dated heading, and the work under it has to
// be written down in the family shape (Keep a Changelog). The failure this gate
// exists for is the quiet one - a bump that ships no notes, so the release page
// links to a heading nobody wrote. That is the same shape as
// `check-stamp-receipt`: the claim and the receipt cannot disagree.
//
// The rules:
//   - the file opens with `## [Unreleased]` (Keep a Changelog)
//   - `Unreleased` is EMPTY when the packaged version is dated - the entries
//     belong under the release they shipped in, not in a growing pile
//   - the first dated heading names the version in `package.json`, with a date
//   - every entry under a `### Fixed` heading (in Unreleased and in the shipped
//     version) links an issue (`#NNN`): a fix nobody can look up is a fix
//     nobody can check
//   - `CHANGELOG.md` is in `package.json` `files`, so npm ships it
//
// Fails at `CHANGELOG.md:LINE` (house rule 3).

const fs = require('node:fs')
const path = require('node:path')

const args = process.argv.slice(2)
const rootAt = args.indexOf('--root')
const ROOT = rootAt === -1 ? path.join(__dirname, '..', '..') : path.resolve(args[rootAt + 1])

const changelog = path.join(ROOT, 'CHANGELOG.md')
if (!fs.existsSync(changelog)) {
  console.log('CHANGELOG: SKIP (no CHANGELOG.md in this tree)')
  process.exit(0)
}

const pkgPath = path.join(ROOT, 'package.json')
if (!fs.existsSync(pkgPath)) {
  console.error('CHANGELOG: FAIL (CHANGELOG.md present but no package.json)')
  process.exit(1)
}
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const version = pkg.version

const lines = fs.readFileSync(changelog, 'utf8').split('\n')
const findings = []
const at = (n) => `CHANGELOG.md:${n}`

// Every `## [x]` heading, with its line number and its date if it has one.
const headings = []
lines.forEach((l, i) => {
  const m = l.match(/^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?/)
  if (m) headings.push({ line: i + 1, name: m[1], date: m[2] || null })
})

const unreleased = headings.find((h) => h.name === 'Unreleased')
const dated = headings.filter((h) => h.date)

if (!unreleased) {
  findings.push(`${at(1)}: no ## [Unreleased] heading - the file opens with it (Keep a Changelog)`)
}
// A tree that has never cut a release has no claim to receipt: a stamp ships a
// starter changelog (`## [Unreleased]` and nothing else), and demanding a dated
// heading from it would make every fresh site red on its first push. The law
// starts at the first release - which is the moment the version stops being
// whatever `create` wrote.
const neverReleased = dated.length === 0

// The packaged version must be the FIRST dated heading: a release that exists
// but is not the top one means the file has moved on past what ships.
const top = dated[0]
if (top && top.name !== version) {
  findings.push(`${at(top.line)}: top release heading is [${top.name}], but package.json says ${version}`)
}
if (top && !/^\d+\.\d+\.\d+/.test(top.name)) {
  findings.push(`${at(top.line)}: "${top.name}" is not a semver release version`)
}

// Unreleased must be empty once the packaged version is dated: entries belong
// under the release they shipped in.
if (unreleased && !neverReleased) {
  const end = headings.filter((h) => h.line > unreleased.line)[0]?.line ?? lines.length + 1
  for (let i = unreleased.line; i < end - 1; i++) {
    if (/^###/.test(lines[i]) || /^\s*[-*]\s/.test(lines[i])) {
      findings.push(`${at(i + 1)}: Unreleased carries an entry, but ${version} is dated - move it under [${version}]`)
    }
  }
}

// Every Fixed SECTION names the issue it fixed - in its heading or in one of
// its bullets. Per-bullet would be noise: a section is one fix with one issue,
// and the file already says so in the heading (`### Fixed: ... (#298, leg 2)`).
// A task key counts as a receipt too (the family protocol: work carries a key,
// and the TASKS.md row carries the same one). Scoped to Unreleased and the
// shipped version: the history is frozen, and a gate that rewrites old prose is
// a gate that gets bent.
const sectionEnd = (start) => headings.filter((h) => h.line > start)[0]?.line ?? lines.length + 1
const scoped = []
if (unreleased) scoped.push([unreleased.line, sectionEnd(unreleased.line)])
if (top) scoped.push([top.line, sectionEnd(top.line)])

const RECEIPT = /(#\d+|T\d{3,}-[A-Z]+-[A-Z0-9]{5})/
let fixedSections = 0
for (const [start, end] of scoped) {
  let heading = null
  let body = ''
  const flush = () => {
    if (heading === null) return
    fixedSections++
    if (!RECEIPT.test(heading.text + '\n' + body)) {
      findings.push(`${at(heading.line)}: a Fixed section with no issue link - name the issue it fixed (#NNN)`)
    }
  }
  for (let i = start; i < end - 1; i++) {
    if (/^###\s/.test(lines[i])) {
      flush()
      heading = /^###\s+Fixed\b/i.test(lines[i]) ? { line: i + 1, text: lines[i] } : null
      body = ''
      continue
    }
    if (heading !== null) body += lines[i] + '\n'
  }
  flush()
}

const shipped = Array.isArray(pkg.files) ? pkg.files : []
if (!neverReleased && !shipped.includes('CHANGELOG.md')) {
  findings.push('package.json: "files" does not carry CHANGELOG.md - npm would ship a version with no notes')
}

if (findings.length) {
  console.log(`CHANGELOG: FAIL (${findings.length} finding(s))`)
  for (const f of findings) console.log('  ' + f)
  process.exit(1)
}
if (neverReleased) {
  console.log(`CHANGELOG: PASS (no dated release yet - ${version} is unreleased, so there is no claim to match)`)
} else {
  console.log(`CHANGELOG: PASS ([${version}] - ${top.date} is the top release, Unreleased empty, ${fixedSections} Fixed section(s) linked)`)
}
