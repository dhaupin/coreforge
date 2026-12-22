// release-notes - the GH release creation step's one job: extract the
// CHANGELOG section for the version argument (default: the checkout's
// own) so the release object and the changelog cannot disagree. `node
// scripts/release-notes.cjs [version]`; empty output + exit 1 means the
// changelog has no section for that version, and the release job refuses
// to mint one without notes (a release with a wrong or empty body is
// drift, not content).
//
// Heading form: the family writes Keep-a-Changelog sections
// (`## [1.2.0] - 2026-11-02`). The matcher also accepts the bare
// (`## 1.2.0`) and v-prefixed (`## v1.2.0`) forms the older copies wrote,
// so a changelog mid-migration still extracts honestly. The version token
// must be closed by a non-version character, so `## [1.2.0]` never matches
// a `## [1.2.0-rc.1]` section.

'use strict'
const fs = require('fs')
const path = require('path')
const { parseJson } = require('./read-json.cjs')

// Args: an optional positional version and an optional `--root <dir>` (the
// same flag the gates take). A flag-looking first argument is refused by name:
// read as a version it produced "no \"## [--version]\" section", which blames
// the changelog for a caller's mistake.
const argv = process.argv.slice(2)
const flag = argv.find((a) => a.startsWith('-') && a !== '--root')
if (flag) {
  process.stderr.write(`release-notes: unknown flag ${flag} - usage: release-notes [version] [--root <dir>]\n`)
  process.exit(2)
}
const rootFlag = argv.indexOf('--root')
const repoRoot = path.resolve(rootFlag === -1 ? process.cwd() : argv[rootFlag + 1] || '.')
const versionArg = argv.find((a, i) => !a.startsWith('-') && argv[i - 1] !== '--root')
// Both reads are named: run from the wrong directory this used to be a bare
// ENOENT stack out of node:fs, which names neither the file nor the fix.
const mustRead = (rel) => {
  const p = path.join(repoRoot, rel)
  if (!fs.existsSync(p)) {
    process.stderr.write(`release-notes: ${p} not found - run this in the release checkout (or pass --root <dir>)\n`)
    process.exit(2)
  }
  return fs.readFileSync(p, 'utf8')
}
// `mustRead` keeps the missing-file message (it names the path and the fix);
// `parseJson` turns a malformed one into `package.json:<line>: not valid JSON`.
let pkg
try {
  pkg = parseJson(mustRead('package.json'), 'package.json')
} catch (e) {
  process.stderr.write(`release-notes: FAIL (${e.message})\n`)
  process.exit(2)
}
const version = versionArg || pkg.version
const changelog = mustRead('CHANGELOG.md')

// Anchored to line start; bracketed `## [v]`, bare `## v`, or `## vX` - with
// the version token closed by a non-version char so 1.2.0 cannot match
// 1.2.0-rc.1.
const escaped = String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const headingRe = new RegExp(`^## (?:\\[v?${escaped}\\]|v?${escaped})(?![\\d.\\-])`, 'm')
const match = headingRe.exec(changelog)
if (!match) {
  process.stderr.write(`release-notes: no "## [${version}]" section in CHANGELOG.md - the tag and the changelog disagree\n`)
  process.exit(1)
}
// A release is cut from everything merged before the tag. If `## [Unreleased]`
// still carries sections, the body about to be published omits them - the
// v1.8.4 cut was set up exactly that way (a dated section from an earlier
// attempt plus fifteen fixes under Unreleased). Refuse, and name both fixes.
const unreleasedRe = /^## \[?Unreleased\]?/m
const unrel = unreleasedRe.exec(changelog)
if (unrel && String(version) !== 'Unreleased') {
  const after = changelog.indexOf('\n', unrel.index)
  const tail = changelog.slice(after + 1)
  const stop = tail.search(/^## /m)
  const body = (stop === -1 ? tail : tail.slice(0, stop)).trim()
  if (body) {
    const sections = (body.match(/^### /gm) || []).length
    process.stderr.write(
      `release-notes: "## [Unreleased]" still carries ${sections} section(s) newer than [${version}] - fold them into the [${version}] section (or bump the version and date a new one) before tagging; a release body that omits merged work is drift\n`,
    )
    process.exit(1)
  }
}

// The fragment mode moved the same trap one directory over: an entry living in
// `changelog.d/` is not in the section the body is cut from, so a tag pushed
// before `coreforge release cut` ships notes missing work that IS in the
// tarball (2026-12-19: twelve fragments against a section already dated).
const fragDir = path.join(repoRoot, 'changelog.d')
const open = fs.existsSync(fragDir) ? fs.readdirSync(fragDir).filter((f) => f.endsWith('.md')).sort() : []
if (open.length && String(version) !== 'Unreleased') {
  process.stderr.write(
    `release-notes: changelog.d/ still holds ${open.length} open fragment(s) (${open.join(', ')}) - the [${version}] section does not carry them, so the body would omit work that IS in the tarball. Run \`coreforge release cut ${version}\` (it folds them into the dated section), commit, then re-run\n`,
  )
  process.exit(1)
}

// Slice from the END of the heading line, not from just after the closing
// bracket: a KAC heading is `## [version] - date`, and a slice at the
// heading's own end carries that date into the body (the notes then open
// with a stray `- 2026-11-02` bullet). The section runs to the next `## `
// heading, or to EOF when this is the newest heading - the first cut's own
// case. An absent following heading is not an empty section; the emptiness
// check below is the real judge.
const headingLineEnd = changelog.indexOf('\n', match.index)
const rest = changelog.slice(headingLineEnd + 1)
const next = rest.search(/^## /m)
const section = (next === -1 ? rest : rest.slice(0, next)).trim()
if (!section) {
  process.stderr.write(`release-notes: the "## [${version}]" section is empty\n`)
  process.exit(1)
}
process.stdout.write(section + '\n')
