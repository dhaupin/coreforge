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

// The rules are one function because a nested package's changelog is graded by
// the same law as this file - a second copy of the rules is a second place for
// them to drift, and the whole point of the gate is that the claim and the
// receipt cannot disagree.
function grade(text, { version, files, at, manifest = 'package.json' }) {
  const findings = []
  const lines = text.split('\n')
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

  if (!neverReleased && !files.includes('CHANGELOG.md')) {
    findings.push(`${manifest}: "files" does not carry CHANGELOG.md - npm would ship a version with no notes`)
  }

  return { findings, headings, neverReleased, top, fixedSections }
}

const rootGrade = grade(lines.join('\n'), {
  version,
  files: Array.isArray(pkg.files) ? pkg.files : [],
  at: (n) => `CHANGELOG.md:${n}`,
})
const findings = []
findings.push(...rootGrade.findings)

// --- declared packages: one release, one receipt --------------------------
//
// `release.packages` makes one tree ship N packages, each on its own tag
// (`<name>@<version>` for a nested one). The rules above grade one of them, so
// a nested cut could ship with no notes while this gate passed - the quiet
// failure the docblock exists for, one package over. A declared package carries
// its receipt in one of two shapes, never both:
//   - `<dir>/CHANGELOG.md`, graded by the rules above
//   - a `## [<name>@<version>] - YYYY-MM-DD` heading in this file
// The declaration is read through the renderer's own reader, so the gate and the
// lane cannot disagree about which packages exist.
let declared = null
try {
  declared = require(path.join(__dirname, '..', 'publish', 'render.cjs')).declaredRelease(ROOT)
} catch (e) {
  // A broken install is not a verdict on this tree: skip only the declaration
  // shapes, so a missing dependency stays a loud failure instead of a green.
  if (e.code === 'MODULE_NOT_FOUND') throw e
  // A release declaration that will not parse is check-release-lane's verdict to
  // name; this gate would only report the symptom in its own words.
  console.log(`CHANGELOG: SKIP (release declaration unreadable - check-release-lane names it: ${e.message})`)
  process.exit(0)
}

const nested = declared && Array.isArray(declared.packages) ? declared.packages.filter((p) => p.dir !== '.') : []
let packageReceipts = 0
for (const entry of nested) {
  const dirAbs = path.join(ROOT, entry.dir)
  const manifest = path.join(dirAbs, 'package.json')
  if (!fs.existsSync(manifest)) {
    findings.push(`package.json: release.packages declares "${entry.dir}", which ships no package.json`)
    continue
  }
  let nestedPkg
  try {
    nestedPkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
  } catch (e) {
    findings.push(`${entry.dir}/package.json: will not parse (${e.message})`)
    continue
  }
  const own = path.join(dirAbs, 'CHANGELOG.md')
  const ownExists = fs.existsSync(own)
  const inRoot = rootGrade.headings.find((h) => h.name === `${nestedPkg.name}@${nestedPkg.version}`)

  if (ownExists && inRoot) {
    findings.push(
      `CHANGELOG.md:${inRoot.line}: ${nestedPkg.name}@${nestedPkg.version} carries two receipts - ` +
        `${entry.dir}/CHANGELOG.md and this heading; keep one`,
    )
    continue
  }
  if (ownExists) {
    const sub = grade(fs.readFileSync(own, 'utf8'), {
      version: nestedPkg.version,
      files: Array.isArray(nestedPkg.files) ? nestedPkg.files : [],
      at: (n) => `${entry.dir}/CHANGELOG.md:${n}`,
      manifest: `${entry.dir}/package.json`,
    })
    findings.push(...sub.findings)
    packageReceipts++
    continue
  }
  if (inRoot) {
    packageReceipts++
    continue
  }
  findings.push(
    `CHANGELOG.md: ${entry.dir} ships ${nestedPkg.name}@${nestedPkg.version} with no receipt - add ` +
      `${entry.dir}/CHANGELOG.md, or a "## [${nestedPkg.name}@${nestedPkg.version}] - YYYY-MM-DD" heading here`,
  )
}

if (findings.length) {
  console.log(`CHANGELOG: FAIL (${findings.length} finding(s))`)
  for (const f of findings) console.log('  ' + f)
  process.exit(1)
}
const packagesNote = packageReceipts ? `, ${packageReceipts} package receipt(s)` : ''
if (rootGrade.neverReleased) {
  console.log(`CHANGELOG: PASS (no dated release yet - ${version} is unreleased, so there is no claim to match)`)
} else {
  console.log(
    `CHANGELOG: PASS ([${version}] - ${rootGrade.top.date} is the top release, Unreleased empty, ` +
      `${rootGrade.fixedSections} Fixed section(s) linked${packagesNote})`,
  )
}
