#!/usr/bin/env node
// check-changelog.cjs - the changelog's top heading is the version the tree
// ships, and its notes ship with it.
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
//   - the first dated heading names the version in `package.json`, with a date
//   - `Unreleased` may carry entries: that is what it is for - UNLESS the tree
//     keeps `changelog.d/`, in which case an entry is a file there and
//     `[Unreleased]` stays empty (coreforge#373, `lib/changelog-fragments.cjs`)
//   - a `### Fixed` heading may be bare - the family writes notes that way
//   - `CHANGELOG.md` is in `package.json` `files`, so npm ships it
//   - with `release.packages`, every nested package carries its OWN
//     `CHANGELOG.md`, and its top dated heading names that package's version -
//     the lane's notes job reads that file, so the gate reads it too. One
//     receipt form only: a `## [<name>@<version>]` heading in the root
//     changelog is refused by name, because nothing would read it
//
// Two rules this gate used to carry were retired in 1.9.x (coreforge#334), and
// this list is the law, so they are named here rather than left to be inferred:
// `Unreleased` had to be EMPTY once the packaged version was dated, and every
// `### Fixed` entry had to link an issue (`#NNN`). The first was redundant - a
// version whose notes sit in Unreleased has no dated heading, and the top-release
// finding already fires. The second forced the family's own sites to rewrite
// RELEASED notes (creadev-security, creadev-qos ship textbook Keep a Changelog
// with a bare `### Fixed`), which is the one thing a gate must not ask for.
// Traceability belongs in review, where a human can see the diff. Both behaviours
// are pinned by tests/release-docs.test.cjs, so a future agent cannot quietly
// re-add either rule by editing this file alone.
//
// The `changelog.d/` rule is NOT either of those coming back. They keyed on the
// packaged version being dated and on released prose; this one keys on the tree
// keeping a fragment directory, and it is about where a NEW entry is written -
// because one append point under `[Unreleased]` makes every second PR
// CONFLICTING, and a merge driver cannot fix a merge the server runs. A tree
// without `changelog.d/` keeps the old behaviour and the PASS line says so.
//
// Fails at `CHANGELOG.md:LINE` (house rule 3).

const fs = require('node:fs')
const path = require('node:path')
const { loadSiteConfig } = require('../root.cjs')
const fragments = require('../changelog-fragments.cjs')
const { readJsonOrExit } = require('../read-json.cjs')
const { flag, rejectUnknown } = require('../gate-flags.cjs')

rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? path.resolve(rootFlag) : path.join(__dirname, '..', '..')

const changelog = path.join(ROOT, 'CHANGELOG.md')
if (!fs.existsSync(changelog)) {
  // A fragment with no file to fold it into is an entry nothing will ever ship:
  // `release cut` refuses this tree too, but only at release time, which is the
  // worst moment to learn it.
  const open = fragments.names(ROOT).length
  if (open) {
    console.error(`CHANGELOG: FAIL (changelog.d/ has ${open} fragment${open === 1 ? '' : 's'} but there is no CHANGELOG.md to fold them into)`)
    process.exit(1)
  }
  console.log('CHANGELOG: SKIP (no CHANGELOG.md in this tree)')
  process.exit(0)
}

const pkgPath = path.join(ROOT, 'package.json')
if (!fs.existsSync(pkgPath)) {
  console.error('CHANGELOG: FAIL (CHANGELOG.md present but no package.json)')
  process.exit(1)
}
const pkg = readJsonOrExit(pkgPath, 'package.json', 'CHANGELOG')
const version = pkg.version

// The rules are one function because a nested package's changelog is graded by
// the same law as this file - a second, narrower copy is how a nested package
// ends up shipping without its notes in `files`, or with an Unreleased pile, and
// nothing notices. `manifest` names the package.json the version came from, so a
// nested finding points at the nested manifest rather than the root's.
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
  // but is not the top one means the file has moved on past what ships. A
  // `name@version` heading is never this file's own release - for the root it is
  // a nested package's receipt written in the wrong file (refused by name below),
  // so it cannot also be the root's top release.
  const top = dated.filter((h) => !h.name.includes('@'))[0]
  if (top && top.name !== version) {
    findings.push(`${at(top.line)}: top release heading is [${top.name}], but ${manifest} says ${version}`)
  }
  if (top && !/^\d+\.\d+\.\d+/.test(top.name)) {
    findings.push(`${at(top.line)}: "${top.name}" is not a semver release version`)
  }

  // Unreleased may carry entries: that is what it is for. The harm this rule
  // used to name - a version shipping while its notes sit in Unreleased - is
  // already caught above, because the dated heading for that version would not
  // exist and the top-release finding fires. Refusing a mid-cycle Unreleased
  // block reddened two of the family's own sites (creadev-security, creadev-qos)
  // whose changelogs are textbook Keep a Changelog.

  // No "name the issue you fixed" rule. It was tried and it does not hold: two
  // of the family's own sites (creadev-security, creadev-qos) keep textbook Keep
  // a Changelog notes with a bare `### Fixed` and no issue link, and qos's
  // SHIPPED 0.3.4 section has none either - so the only way to satisfy the rule
  // was to rewrite released notes, which is the one thing a gate must not force.
  // Naming the issue belongs in review, where a human can see the diff.

  // `files: null` means the manifest declares no `files` field, so npm ships the
  // whole tree and the notes go with it. Only a declared list can omit them.
  if (!neverReleased && files !== null && !files.includes('CHANGELOG.md')) {
    findings.push(`${manifest}: "files" does not carry CHANGELOG.md - npm would ship a version with no notes`)
  }

  return { findings, headings, neverReleased, top }
}

const at = (n) => `CHANGELOG.md:${n}`
const findings = []
const rootGrade = grade(fs.readFileSync(changelog, 'utf8'), {
  version,
  files: Array.isArray(pkg.files) ? pkg.files : [],
  at: (n) => `CHANGELOG.md:${n}`,
})
findings.push(...rootGrade.findings)

// A `name@version` heading in THIS file is a receipt nothing reads: the lane's
// notes job runs `release-notes --root <pkg dir>`, which reads that package's
// own CHANGELOG.md. Refused by name rather than counted, so a tree cannot pass
// here and then fail the release with an empty notes section.
for (const h of rootGrade.headings) {
  if (h.name.includes('@')) {
    findings.push(`${at(h.line)}: "${h.name}" is not a receipt - a release.packages entry carries its notes in its own CHANGELOG.md (the lane reads that file)`)
  }
}

// A tree with `release.packages` publishes N packages, and the lane's notes job
// runs `release-notes --root <pkg dir>` - so each nested package carries its OWN
// CHANGELOG.md, and the gate reads the same file the lane does, held to the same
// rules. Without this, a nested cut shipped no notes while this gate graded the
// root's version (coreforge#326).
//
// The declaration is read through the renderer's own reader, which knows both
// shapes a tree may use: `site.config.js`'s `release:` block and the a-la-carte
// `release.config.json` beside package.json. Reading only the site shape left
// every product repo's packages ungraded.
let declared = null
try {
  declared = require(path.join(__dirname, '..', 'publish', 'render.cjs')).declaredRelease(ROOT)
} catch (e) {
  // A broken install is not a verdict on this tree: skip only the declaration
  // shapes, so a missing dependency stays a loud failure instead of a green.
  if (e.code === 'MODULE_NOT_FOUND') throw e
  // A fresh stamp declares `publishers: []` until the site picks a registry, and
  // the notes do not depend on which registry ships them. Skipping there left the
  // file every new site is given ungraded, and pointed at a lane gate that a
  // publisher-less tree never runs. Grade the root package's notes instead; every
  // other unreadable shape stays release-lane's verdict to name.
  if (e.code === 'coreforge_release_empty') {
    declared = null
  } else {
    console.log(`CHANGELOG: SKIP (release declaration unreadable - check-release-lane names it: ${e.message})`)
    process.exit(0)
  }
}

const nested = declared && Array.isArray(declared.packages) ? declared.packages.filter((p) => p.dir !== '.') : []
let packageReceipts = 0
for (const entry of nested) {
  const dir = entry.dir
  const pkgFile = path.join(ROOT, dir, 'package.json')
  if (!fs.existsSync(pkgFile)) {
    findings.push(`${dir}/package.json: a release.packages entry with no package.json - the lane resolves its name and version from it`)
    continue
  }
  let nestedPkg
  try {
    nestedPkg = readJsonOrExit(pkgFile, `${dir}/package.json`, 'CHANGELOG')
  } catch (e) {
    findings.push(`${dir}/package.json: not valid JSON (${e.message})`)
    continue
  }
  const label = nestedPkg.name || dir
  const nestedVersion = nestedPkg.version || ''
  const nestedLog = path.join(ROOT, dir, 'CHANGELOG.md')
  if (!fs.existsSync(nestedLog)) {
    findings.push(`${dir}/CHANGELOG.md: no changelog for ${label}@${nestedVersion} - the notes job reads this file, so this cut would ship no notes`)
    continue
  }
  const text = fs.readFileSync(nestedLog, 'utf8')
  const nestedDated = text.split('\n').some((l) => /^## \[[^\]]+\] - \d{4}-\d{2}-\d{2}/.test(l))
  if (!nestedDated) {
    findings.push(`${dir}/CHANGELOG.md:1: no dated release heading - the lane's notes job refuses an empty section`)
    continue
  }
  const sub = grade(text, {
    version: nestedVersion,
    files: Array.isArray(nestedPkg.files) ? nestedPkg.files : null,
    at: (n) => `${dir}/CHANGELOG.md:${n}`,
    manifest: `${dir}/package.json`,
  })
  findings.push(...sub.findings)
  packageReceipts++
}

// An entry is a file when the tree says so by keeping `changelog.d/`. The law
// wakes on the directory rather than on the tree's age: a stamped site ships it,
// an adopter that has not opted in keeps the rule it had, and a cut leaves the
// directory in place (its `.gitkeep` is not a `.md`, so it is not a fragment).
const fragmentsOn = fs.existsSync(path.join(ROOT, 'changelog.d'))
let openFragments = 0
if (fragmentsOn) {
  const open = fragments.read(ROOT)
  findings.push(...open.problems)
  openFragments = open.fragments.length
  const unreleased = rootGrade.headings.find((h) => h.name === 'Unreleased')
  if (unreleased) {
    const body = fs.readFileSync(changelog, 'utf8').split('\n')
    const next = rootGrade.headings.find((h) => h.line > unreleased.line)
    const stop = next ? next.line - 1 : body.length
    for (let n = unreleased.line + 1; n <= stop; n++) {
      const m = (body[n - 1] || '').match(/^### (.+?)\s*$/)
      if (m) {
        findings.push(
          `${at(n)}: [Unreleased] carries "### ${m[1]}" - an entry is a file in changelog.d/ (coreforge release cut folds them into the section it dates)`,
        )
        break
      }
    }
  }
}

function report() {
  if (findings.length) {
    console.log(`CHANGELOG: FAIL (${findings.length} finding(s))`)
    for (const f of findings) console.log('  ' + f)
    process.exit(1)
  }
  const receipts = packageReceipts ? `, ${packageReceipts} package receipt(s)` : ''
  // A tree that has not opted in prints exactly what it printed before: the
  // absence of `changelog.d/` is the default, and the PASS line is what CI logs
  // are read from.
  const mode = fragmentsOn ? `, ${openFragments} fragment${openFragments === 1 ? '' : 's'} open` : ''
  if (rootGrade.neverReleased) {
    console.log(`CHANGELOG: PASS (no dated release yet - ${version} is unreleased, so there is no claim to match${receipts}${mode})`)
  } else {
    console.log(`CHANGELOG: PASS ([${rootGrade.top.name}] - ${rootGrade.top.date} is the top release${receipts}${mode})`)
  }
}

report()
