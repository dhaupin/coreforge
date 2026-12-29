'use strict'

// lib/changelog-fragments.cjs - an entry is a file, so two PRs stop fighting
// over the same lines of CHANGELOG.md (coreforge#373).
//
// Why: `[Unreleased]` is one append point. Two branches that both add an entry
// there edit the same lines, and the second PR comes back CONFLICTING as soon as
// the first merges. `.gitattributes` with `merge=union` does not fix it - the
// merge a PR runs happens server-side and ignores merge drivers (probed on
// pipestruct: two branches adding one line each, still CONFLICTING). The only
// fix that survives a merge queue is for a change to add a file nobody else is
// touching.
//
// An entry is `changelog.d/<name>.md`: one or more `### <type>` headings, each
// with at least one bullet. `[Unreleased]` stays empty, and `coreforge release
// cut <version>` renders the fragments into the section it dates and consumes
// them, so a cut cannot fold the same entry twice.
//
// Transcribed from pipestruct #60 (`scripts/changelog-fragments.cjs` there),
// which shipped the same shape against its own tree; the format, the name rule
// and the canonical type order are unchanged. What differs is where the cut
// lives (this shell's `release cut` verb) and that this module is the single
// reader of the format for both the gate and the cut.

const fs = require('node:fs')
const path = require('node:path')
const { readJson } = require('./read-json.cjs')

// The Keep a Changelog order, which is also the order a folded section uses.
const TYPES = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security', 'Notes']
const NAME = /^[a-z0-9][a-z0-9._-]*\.md$/

const dirOf = (root) => path.join(root, 'changelog.d')

function entries(root) {
  const dir = dirOf(root)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).sort()
}

/** The `.md` names only - what the gate counts and the cut folds. */
function names(root) {
  return entries(root).filter((name) => name.endsWith('.md'))
}

function parse(name, text, problems) {
  const blocks = []
  let current = null
  for (const line of text.split('\n')) {
    const heading = line.match(/^### (.+?)\s*$/)
    if (heading) {
      if (!TYPES.includes(heading[1])) {
        problems.push(`changelog.d/${name}: "### ${heading[1]}" is not a Keep a Changelog type (allowed: ${TYPES.join(', ')})`)
      }
      current = { type: heading[1], bullets: [] }
      blocks.push(current)
      continue
    }
    if (!line.trim()) continue
    if (!line.startsWith('- ')) {
      problems.push(`changelog.d/${name}: "${line.trim().slice(0, 60)}" is not a bullet under a "### <type>"`)
      continue
    }
    if (!current) {
      problems.push(`changelog.d/${name}: a bullet before its first "### <type>"`)
      continue
    }
    current.bullets.push(line)
  }
  if (!blocks.length) problems.push(`changelog.d/${name}: no "### <type>" section`)
  for (const block of blocks) {
    if (!block.bullets.length) problems.push(`changelog.d/${name}: "### ${block.type}" has no bullet`)
  }
  return blocks
}

/** Every fragment, sorted by name, with every problem the gate would report. */
function read(root) {
  const problems = []
  const fragments = []
  for (const name of entries(root)) {
    // `.gitkeep` (and whatever an editor leaves behind) is not a fragment. A
    // dotfile cannot be one: the name rule starts with a letter or digit.
    if (name.startsWith('.')) continue
    const file = path.join(dirOf(root), name)
    // Anything else with the wrong extension is refused rather than ignored: a
    // `Fix.MD` that never ships is silent data loss, and the entry is already
    // written by the time anyone notices.
    if (!name.endsWith('.md')) {
      problems.push(`changelog.d/${name}: not a fragment (a fragment is <name>.md)`)
      continue
    }
    if (!NAME.test(name)) {
      problems.push(`changelog.d/${name}: a fragment name is lowercase letters, digits, dot, dash or underscore, ending .md`)
      continue
    }
    if (!fs.statSync(file).isFile()) {
      problems.push(`changelog.d/${name}: not a file`)
      continue
    }
    fragments.push({ name, blocks: parse(name, fs.readFileSync(file, 'utf8'), problems) })
  }
  return { fragments, problems }
}

/** The markdown body a released section carries: one heading per type, canonical order. */
function render(fragments) {
  const byType = new Map()
  for (const fragment of fragments) {
    for (const block of fragment.blocks) {
      if (!byType.has(block.type)) byType.set(block.type, [])
      byType.get(block.type).push(...block.bullets)
    }
  }
  const sections = TYPES.filter((type) => byType.has(type))
  return sections.map((type) => `### ${type}\n${byType.get(type).join('\n')}\n`).join('\n')
}

/**
 * Render the fragments into a body and consume them, so a cut cannot fold the
 * same entry twice.
 *
 * @param {string} root
 * @param {{remove?: boolean}} options
 * @returns {{body: string, count: number}}
 */
function fold(root, { remove = true } = {}) {
  const { fragments, problems } = read(root)
  if (problems.length) {
    const error = new Error(problems.join('\n'))
    error.problems = problems
    throw error
  }
  const body = render(fragments)
  if (remove) {
    for (const fragment of fragments) fs.unlinkSync(path.join(dirOf(root), fragment.name))
  }
  return { body, count: fragments.length }
}

const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/

// Semver order, for the one comparison a cut needs: a release outranks its own
// prerelease, and the numeric fields decide everything else.
const cmpSemver = (a, b) => {
  const [ac, ap = ''] = String(a).split('-')
  const [bc, bp = ''] = String(b).split('-')
  const av = ac.split('.').map(Number)
  const bv = bc.split('.').map(Number)
  for (let i = 0; i < 3; i += 1) if (av[i] !== bv[i]) return av[i] - bv[i]
  if (ap === bp) return 0
  if (!ap) return 1
  if (!bp) return -1
  return ap < bp ? -1 : 1
}

/**
 * The changelog half of a release: date the section about to ship, fold the
 * fragments into it, and leave an empty `[Unreleased]` on top.
 *
 * The version surfaces are NOT touched here - the release protocol bumps
 * `package.json` + `web/package.json` in the same commit, and a verb that wrote
 * them would be a second answer to "what version is this tree". So this refuses
 * nothing about them; it dates the notes and says what is left to do.
 *
 * @param {string} root
 * @param {{version: string, date: string}} options
 * @returns {{status: 'cut'|'already', count: number, previous: string|null}}
 */
function cut(root, { version, date, dryRun = false }) {
  if (!SEMVER.test(version || '')) {
    const error = new Error(`"${version}" is not a semver version (expected X.Y.Z)`)
    error.code = 'changelog_version'
    throw error
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    const error = new Error(`"${date}" is not YYYY-MM-DD`)
    error.code = 'changelog_date'
    throw error
  }
  const file = path.join(root, 'CHANGELOG.md')
  if (!fs.existsSync(file)) {
    const error = new Error(`${file} does not exist - there is nothing to cut`)
    error.code = 'changelog_missing'
    throw error
  }
  const text = fs.readFileSync(file, 'utf8')
  // A CRLF file stays CRLF: this rewrites the section it dates, not every line
  // ending in the file (a whole-file conversion is a diff nobody asked for).
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)

  // A Keep a Changelog file keeps its compare links in a footer, and that footer
  // is not section prose: it bounds the section and is never carried into it.
  const REF = /^\[[^\]]+\]:\s*\S/

  // `set` is idempotent on purpose: a second run at the same version must not
  // mint a second heading.
  const escaped = version.replaceAll('.', '\\.')
  const existing = lines.findIndex((l) => new RegExp(`^## \\[${escaped}\\]`).test(l))
  // A cut dates the section for the tag about to ship, so a version at or below
  // the newest section writes history out of order: `release cut 0.0.1` on a
  // 0.1.0 tree folded a fragment into a [0.0.1] heading above [0.1.0], ate the
  // fragment, and left a changelog its own gate refuses (top release heading is
  // [0.0.1], but package.json says 0.1.0).
  if (existing === -1) {
    const newest = lines
      .map((l) => /^## \[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]/.exec(l))
      .filter(Boolean)
      .map((m) => m[1])
      .sort(cmpSemver)
      .pop()
    if (newest && cmpSemver(version, newest) <= 0) {
      const error = new Error(
        `${version} is not newer than [${newest}], the newest section - a cut dates the section for the tag you are about to push`,
      )
      error.code = 'changelog_order'
      throw error
    }
  }
  if (existing !== -1) {
    // A section can exist before the cut: a hand-written entry, or a tree that
    // predated `changelog.d/`. Returning "already" and folding nothing shipped
    // a body missing every open fragment - twelve of them, on a section dated
    // three days ahead (2026-12-19). So an open fragment is folded into the
    // section it belongs to and the section is re-dated to the cut; with
    // nothing open the run stays the no-op idempotence requires.
    const { fragments, problems } = read(root)
    if (problems.length) {
      const refusal = new Error(problems.join('\n'))
      refusal.code = 'changelog_fragments'
      refusal.problems = problems
      throw refusal
    }
    if (!fragments.length) return { status: 'already', count: 0, previous: null }
    let end = lines.findIndex((l, i) => i > existing && (/^## \[/.test(l) || REF.test(l)))
    if (end === -1) end = lines.length
    const kept = lines.slice(existing + 1, end)
    while (kept.length && kept[kept.length - 1].trim() === '') kept.pop()
    const body = [render(fragments).trim(), kept.join('\n').trim()].filter(Boolean).join('\n\n')
    const section = [`## [${version}] - ${date}`, '', ...body.split('\n'), '']
    const updated = [...lines.slice(0, existing), ...section, ...lines.slice(end)].join('\n')
    if (dryRun) return { status: 'folded', count: fragments.length, previous: null, dryRun: true, text: updated }
    fs.writeFileSync(file, eol === '\n' ? updated : updated.split('\n').join(eol))
    for (const fragment of fragments) fs.unlinkSync(path.join(dirOf(root), fragment.name))
    return { status: 'folded', count: fragments.length, previous: null }
  }

  const start = lines.findIndex((l) => /^## \[Unreleased\][ \t]*$/.test(l))
  if (start === -1) {
    const error = new Error('CHANGELOG.md has no "## [Unreleased]" section to open a release above')
    error.code = 'changelog_unreleased'
    throw error
  }
  // Without the footer bound, a first cut - where `[Unreleased]` is the last
  // section - folded the link block into the release notes, where
  // `release-notes` then shipped it.
  let end = lines.findIndex((l, i) => i > start && (/^## \[/.test(l) || REF.test(l)))
  if (end === -1) end = lines.length

  // Prose already sitting in `[Unreleased]` is carried into the release rather
  // than dropped, so a tree that predates the fragments still cuts cleanly (and
  // so the first cut on an adopter does not eat a hand-written entry).
  const legacy = lines.slice(start + 1, end).join('\n').trim()
  const previousMatch = lines.slice(end).join('\n').match(/^## \[(\d+\.\d+\.\d+[^\]]*)\]/m)
  const previous = previousMatch ? previousMatch[1] : null

  // Read and render before anything is consumed: a fragment is deleted only
  // after the section that carries it is on disk, so a failed write cannot eat
  // an entry.
  const { fragments, problems } = read(root)
  if (problems.length) {
    const refusal = new Error(problems.join('\n'))
    refusal.code = 'changelog_fragments'
    refusal.problems = problems
    throw refusal
  }
  const body = [render(fragments).trim(), legacy].filter(Boolean).join('\n\n')
  if (!body) {
    const error = new Error('nothing to release - no fragment in changelog.d/ and no entry in [Unreleased]')
    error.code = 'changelog_empty'
    throw error
  }

  const section = ['## [Unreleased]', '', `## [${version}] - ${date}`, '', ...body.split('\n'), '']
  let updated = [...lines.slice(0, start), ...section, ...lines.slice(end)].join('\n')

  // The reference block is part of what the gate reads, so a cut that leaves it
  // stale is a red release commit: `[Unreleased]` moves to the version that just
  // shipped, and that version gets its own compare link against the one before.
  const pkgPath = path.join(root, 'package.json')
  const repo = fs.existsSync(pkgPath)
    ? (readJson(pkgPath, 'package.json').repository?.url ?? '').replace(/^git\+/, '').replace(/\.git$/, '')
    : ''
  if (repo && /^\[Unreleased\]: .*$/m.test(updated)) {
    // With no release behind it there is nothing to compare against, and
    // `vnull...v1.0.0` is a 404 in the changelog: the first cut points at the tag.
    const target = previous
      ? `${repo}/compare/v${previous}...v${version}`
      : `${repo}/releases/tag/v${version}`
    updated = updated.replace(
      /^\[Unreleased\]: .*$/m,
      `[Unreleased]: ${repo}/compare/v${version}...HEAD\n[${version}]: ${target}`,
    )
  }

  if (dryRun) return { status: 'cut', count: fragments.length, previous, dryRun: true, text: updated }
  fs.writeFileSync(file, eol === '\n' ? updated : updated.split('\n').join(eol))
  for (const fragment of fragments) fs.unlinkSync(path.join(dirOf(root), fragment.name))
  return { status: 'cut', count: fragments.length, previous }
}

module.exports = { TYPES, NAME, names, read, render, fold, cut }
