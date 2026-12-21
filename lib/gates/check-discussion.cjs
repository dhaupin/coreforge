#!/usr/bin/env node
// check-discussion.cjs - every version ships a post, and the post names the
// version it announces.
//
// The family convention is that a release is announced where a reader can find
// it, not only in a changelog nobody browses: `docs/discussions/` carries one
// post per version. A bump with no post is a version the family cannot find, and
// the docs sidebar links it by name.
//
// The shape is the one the shipped posts already use
// (`docs/discussions/announcing-v1.9.0.md`), so an adopter inherits it rather
// than inventing a second convention:
//
//   ---
//   permalink: discussions/announcing-v1.9.0/
//   layout: default
//   title: Announcing coreforge v1.9.0
//   description: one sentence
//   version: 1.9.0
//   ---
//
// Two filename shapes resolve: `announcing-vX.Y.Z.md` (the shipped one) and
// `YYYY-MM-DD-vX.Y.Z.md` (the dated one). The `version:` field is the receipt
// that pairs with the claim - a post that announces 1.8.0 under the 1.9.0 name
// is exactly the disagreement this gate exists for.
//
// `nav_order:` is NOT required. It was, and the requirement was wrong: the
// docs sidebar is docs/_data/nav.yml-driven, so nothing in the lane read the
// field, and the template's own instructions never told an author to write it -
// an adopter following them got a red gate on its first cut. nav_order's one
// reader is `navPackages` (lib/docs-packages.mjs), which sorts a package's
// projected pages; a post is listed in the index table by hand. A post that
// carries it anyway is still accepted - it is inert, not refused.
//
// Fails at the file it expected, or at `docs/discussions/<file>:LINE`.

const fs = require('node:fs')
const path = require('node:path')

const args = process.argv.slice(2)
const rootAt = args.indexOf('--root')
const ROOT = rootAt === -1 ? path.join(__dirname, '..', '..') : path.resolve(args[rootAt + 1])

const pkgPath = path.join(ROOT, 'package.json')
if (!fs.existsSync(pkgPath)) {
  console.error('DISCUSSION: FAIL (no package.json - cannot tell which version ships)')
  process.exit(1)
}
const version = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version

const dir = path.join(ROOT, 'docs', 'discussions')
if (!fs.existsSync(dir)) {
  console.log('DISCUSSION: SKIP (no docs/discussions - this tree ships no docs lane)')
  process.exit(0)
}

// A version nobody has released has nothing to announce. A stamp ships the
// discussions lane with an index and no posts, and the first release is the
// moment the convention starts - the same line `check-changelog` draws at the
// first dated heading.
const changelogPath = path.join(ROOT, 'CHANGELOG.md')
const dated = fs.existsSync(changelogPath)
  ? fs.readFileSync(changelogPath, 'utf8').split('\n').some((l) => l.startsWith(`## [${version}] - `))
  : false
if (!dated) {
  console.log(`DISCUSSION: SKIP (${version} is unreleased - no post is owed for a version the tree has not cut)`)
  process.exit(0)
}

const datedFiles = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-v[\d.]+\.md$/.test(f) && f.endsWith(`-v${version}.md`))
const names = [`announcing-v${version}.md`, ...datedFiles]
const found = names.map((n) => path.join(dir, n)).filter((p) => fs.existsSync(p))

if (!found.length) {
  console.log('DISCUSSION: FAIL (1 finding)')
  console.log(`  docs/discussions/announcing-v${version}.md: no post for ${version} - every version is announced (the changelog entry and the post are one release)`)
  process.exit(1)
}

const file = found[0]
const rel = path.relative(ROOT, file)
const src = fs.readFileSync(file, 'utf8')
const lines = src.split('\n')
const findings = []

if (lines[0].trim() !== '---') {
  findings.push(`${rel}:1: no frontmatter - the docs lane reads permalink, layout, title, description, and the post's own version`)
} else {
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---')
  if (end === -1) findings.push(`${rel}:1: frontmatter is not closed`)
  const front = end === -1 ? [] : lines.slice(1, end)
  const has = (k) => front.some((l) => new RegExp(`^${k}:`).test(l))
  for (const k of ['permalink', 'layout', 'title', 'description']) {
    if (!has(k)) findings.push(`${rel}:1: frontmatter has no \`${k}:\` - the docs lane needs all four fields`)
  }
  const vline = front.findIndex((l) => /^version:/.test(l))
  if (vline === -1) {
    findings.push(`${rel}:1: frontmatter has no \`version:\` - the post must name the version it announces`)
  } else {
    const declared = front[vline].replace(/^version:\s*/, '').replace(/^["']|["']$/g, '').trim()
    if (declared !== version) {
      findings.push(`${rel}:${vline + 2}: version: ${declared}, but package.json says ${version} - the post and the release cannot disagree`)
    }
  }
  const pline = front.findIndex((l) => /^permalink:/.test(l))
  if (pline !== -1) {
    // Both spellings are in the family's history: the shipped posts use the
    // dotted version in the URL (`announcing-v1.9.0/`), the dated form uses
    // dashes (`2026-12-20-v1-10-0/`). Either names the version; neither may name
    // a different one.
    const link = front[pline].replace(/^permalink:\s*/, '').trim()
    const dotted = `v${version}`
    const dashed = `v${version.replace(/\./g, '-')}`
    if (!link.includes(dotted) && !link.includes(dashed)) {
      findings.push(`${rel}:${pline + 2}: permalink "${link}" does not name ${dotted} - the sidebar link and the version must agree`)
    }
  }
}

if (findings.length) {
  console.log(`DISCUSSION: FAIL (${findings.length} finding(s))`)
  for (const f of findings) console.log('  ' + f)
  process.exit(1)
}
console.log(`DISCUSSION: PASS (${version} is announced in ${rel})`)
