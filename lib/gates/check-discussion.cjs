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
// The index is part of the contract, and nothing read it before #395: every
// post on disk has a row in `docs/discussions/index.md`, every row links a post
// that exists, a row's version column agrees with the file it links, the live
// cell is one of the two forms the conventions page defines (`staged - not on
// npm yet` while a version is prepared, `<date> on npm` once it is served), and
// the table runs newest first by version. v1.8.3 shipped with no post and no
// row, and the table's own tail had 1.0.0 above 1.0.2.
//
// Fails at the file it expected, or at `docs/discussions/<file>:LINE`.

const fs = require('node:fs')
const path = require('node:path')
const { readJsonOrExit } = require('../read-json.cjs')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? path.resolve(rootFlag) : path.join(__dirname, '..', '..')

const pkgPath = path.join(ROOT, 'package.json')
if (!fs.existsSync(pkgPath)) {
  console.error('DISCUSSION: FAIL (no package.json - cannot tell which version ships)')
  process.exit(1)
}
const version = readJsonOrExit(pkgPath, 'package.json', 'DISCUSSION').version

const dir = path.join(ROOT, 'docs', 'discussions')
if (!fs.existsSync(dir)) {
  console.log('DISCUSSION: SKIP (no docs/discussions - this tree ships no docs lane)')
  process.exit(0)
}

const findings = []
const report = () => {
  if (!findings.length) return
  console.log(`DISCUSSION: FAIL (${findings.length} finding(s))`)
  for (const f of findings) console.log('  ' + f)
  process.exit(1)
}

// The index is the way in. Every post on disk is listed there, every row there
// points at a post, the row's version column agrees with the file it links, the
// live cell carries one of the two forms the conventions page defines, and the
// table runs newest first. Nothing read the index before: v1.8.3 shipped with
// no post and no row, the table jumped 1.8.2 -> 1.9.0, two rows said "this cut"
// after the two-form rule landed, and the 1.0.x tail was out of order - every
// one of those is a reader-visible gap that no gate could see (issue #395).
const posts = fs.readdirSync(dir)
  .filter((f) => /^announcing-v[\d.]+\.md$/.test(f) || /^\d{4}-\d{2}-\d{2}-v[\d.]+\.md$/.test(f))
  .sort()

if (posts.length) {
  const indexPath = path.join(dir, 'index.md')
  const relIndex = path.relative(ROOT, indexPath)
  const indexSrc = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : null
  if (indexSrc === null) {
    findings.push(`${relIndex}: no index - ${posts.length} post(s) on disk and no page that lists them`)
  } else {
    const rows = []
    indexSrc.split('\n').forEach((l, i) => {
      const m = /^\|\s*\[[^\]]*\]\(([^)]*)\)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|\s*$/.exec(l)
      if (m) rows.push({ line: i + 1, link: m[1], version: m[2], live: m[3] })
    })
    const linked = new Set()
    const versions = []
    for (const row of rows) {
      const slug = (/discussions\/([^/)#?]+)\/?/.exec(row.link) || [])[1]
      if (!slug) {
        findings.push(`${relIndex}:${row.line}: row links "${row.link}", which is not a post under discussions/ - every row is one release`)
        continue
      }
      linked.add(slug)
      if (!posts.includes(`${slug}.md`)) {
        findings.push(`${relIndex}:${row.line}: row links discussions/${slug}/ but docs/discussions/${slug}.md does not exist - the index names a post nobody wrote`)
      }
      const fromSlug = slug.replace(/^announcing-v/, '').replace(/^\d{4}-\d{2}-\d{2}-v/, '').replace(/-/g, '.')
      if (row.version !== fromSlug) {
        findings.push(`${relIndex}:${row.line}: version column says ${row.version} but the row links ${fromSlug} - the two halves of one row cannot disagree`)
      }
      if (!/^staged - not on npm yet$/.test(row.live) && !/^\d{4}-\d{2}-\d{2} on npm$/.test(row.live)) {
        findings.push(`${relIndex}:${row.line}: live cell "${row.live}" is neither \`staged - not on npm yet\` nor \`<date> on npm\` - a staged row that keeps a date is a release the registry never made`)
      }
      versions.push(fromSlug)
    }
    for (const f of posts) {
      const slug = f.replace(/\.md$/, '')
      if (!linked.has(slug)) {
        findings.push(`docs/discussions/${f}: no row in ${relIndex} - the index is how a reader finds the post, and a release nobody can browse is not announced`)
      }
    }
    // Positive when `a` sorts after `b` (so `a` belongs above `b`).
    const cmp = (a, b) => {
      const pa = a.split('.').map(Number)
      const pb = b.split('.').map(Number)
      for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
        const d = (pa[i] || 0) - (pb[i] || 0)
        if (d !== 0) return d
      }
      return 0
    }
    for (let i = 1; i < versions.length; i += 1) {
      if (cmp(versions[i - 1], versions[i]) <= 0) {
        findings.push(`${relIndex}: ${versions[i - 1]} sits above ${versions[i]} - the table runs newest first, by version`)
      }
    }
  }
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
  report()
  console.log(`DISCUSSION: SKIP (${version} is unreleased - no post is owed for a version the tree has not cut)`)
  process.exit(0)
}

const datedFiles = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}-v[\d.]+\.md$/.test(f) && f.endsWith(`-v${version}.md`))
const names = [`announcing-v${version}.md`, ...datedFiles]
const found = names.map((n) => path.join(dir, n)).filter((p) => fs.existsSync(p))

if (!found.length) {
  findings.push(`docs/discussions/announcing-v${version}.md: no post for ${version} - every version is announced (the changelog entry and the post are one release)`)
  report()
}

const file = found[0]
const rel = path.relative(ROOT, file)
const src = fs.readFileSync(file, 'utf8')
const lines = src.split('\n')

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

report()
console.log(`DISCUSSION: PASS (${version} is announced in ${rel}, and ${posts.length} post(s) are listed in docs/discussions/index.md)`)
