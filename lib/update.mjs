#!/usr/bin/env node
// update.mjs - move a stamped site to the installed coreforge shell without
// clobbering the site. The ownership contract is in lib/ownership.mjs; the
// receipt is in lib/stamp.mjs; the fill is shared with create in
// lib/scaffold.mjs.
//
//   coreforge update [dir] [--check] [--dry-run] [--adopt] [--write-needs]
//                    [--template <templates-root>] [--version <v>]
//
// BACKSTRUCT: tree-1-5-1-7 - 1.5.1/1.6.0/1.7.0 stamps upgrade clean on this path;
// the matrix in labs/fixtures/upgrade-matrix.sh is the proof, not a promise.
// Shell-owned files are replaced only when the site's copy still matches the
// stamp receipt. A modified shell file is never touched; the new version lands
// in .coreforge/updates/ and the report names it. Site-owned files are never
// overwritten; the JSON manifests get a managed-key merge. --check reports
// without writing and exits 1 when there is anything to do.
//
// `needs:` names the site-owned seams the new shell imports and this tree does
// not have (lib/needs.mjs); --write-needs seeds them, drafting routes.jsx from
// site.config.js instead of copying the template's demo routes.

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname, resolve, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { siteFromConfig, shipsWeb, fill, templateFiles, templateSource, isBinary, sha256, hashFor, MOVED_PAGES } from './scaffold.mjs'
import { ownership, classify, isExternalWeb, isExternalWebOwned } from './ownership.mjs'
import { readStamp, writeStamp, compareVersions, STAMP_REL } from './stamp.mjs'
import { missingSeams, missingContent, draftRoutes } from './needs.mjs'
import { loadSiteConfig } from './root.mjs'
import { parseJson } from './read-json.cjs'
import { validateWeb } from './identity.mjs'
import { keepSpans } from './config-span.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(HERE, '..')
const pkg = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'))

const argv = process.argv.slice(2)
const has = (name) => argv.includes(name)
import { flag as readFlag } from './gate-flags.mjs'
// update's callers read an absent flag as undefined, and a malformed one must
// refuse rather than fall back to a default tree.
const flag = (name) => readFlag(name) ?? undefined

const positional = []
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === '--check' || a === '--dry-run' || a === '--adopt' || a === '--write-needs') continue
  if (a === '--root' || a === '--template' || a === '--version') { i++; continue }
  if (!a.startsWith('--')) positional.push(a)
}
const ROOT = resolve(flag('--root') || positional[0] || '.')
const TEMPLATE_ROOT = resolve(flag('--template') || join(PKG_ROOT, 'templates'))
const TEMPLATE = join(TEMPLATE_ROOT, 'site')
const ADOPTER = join(TEMPLATE_ROOT, 'adopter')
const VERSION = flag('--version') || pkg.version
const CHECK = has('--check')
const DRY = has('--dry-run')
const ADOPT = has('--adopt')
const WRITE_NEEDS = has('--write-needs')

if (!existsSync(join(ROOT, 'site.config.js'))) {
  console.error(`update: ${ROOT} has no site.config.js - not a stamped site`)
  process.exit(2)
}
if (!existsSync(TEMPLATE) || !existsSync(ADOPTER)) {
  console.error(`update: the template is missing (${TEMPLATE} / ${ADOPTER})`)
  process.exit(2)
}

// A refusal carries a coreforge_* code and a one-line stack; at this script's
// top level an uncaught one printed `node:internal/modules/run_main` frames
// instead of the named cause.
let siteCfg
try {
  siteCfg = await loadSiteConfig(ROOT)
} catch (e) {
  if (!e || !e.code) throw e
  console.error(`update: FAIL (${e.message})`)
  process.exit(2)
}
if (!siteCfg || typeof siteCfg !== 'object' || Array.isArray(siteCfg)) {
  console.error('update: FAIL (site.config.js must export an identity object)')
  process.exit(1)
}
const webErrors = validateWeb(siteCfg)
if (webErrors.length) {
  console.error(`update: FAIL (site.config.js web config is invalid (${webErrors.length} error(s))):`)
  for (const e of webErrors) console.error('  ' + e)
  process.exit(1)
}
const rootPkgPath = join(ROOT, 'package.json')
const rootPkg = existsSync(rootPkgPath) ? JSON.parse(readFileSync(rootPkgPath, 'utf8')) : {}
const site = siteFromConfig(siteCfg, VERSION, rootPkg.version)

// The new shell, filled with THIS site's identity. A template token that
// survived the fill would write a broken file, so fail at cause.
// sync already refuses the web/* targets on a docsOnly tree; update must too,
// or adopting a docs-only site and updating it grows a landing rig the site
// never asked for.
const docsOnly = siteCfg.docsOnly === true
// sync skips its docs/* targets when the docs half is off; update must agree, or
// a landing-only tree gets the whole docs lane written back on its first update.
const docsOff = siteCfg.docs?.enabled === false
// #464: an app that brings its own web half owns every web/ file but the two
// generated views it imports, so the template walk must not consider them at
// all - reporting a "conflict" for an entry, a layout or an ssr.config the shell
// never wrote is the noise this switch exists to end.
const externalWeb = isExternalWeb(siteCfg)
const rels = templateFiles(TEMPLATE, ADOPTER)
  .filter((rel) => shipsWeb(rel, docsOnly))
  .filter((rel) => !(externalWeb && rel.startsWith('web/') && ownership(rel) !== 'generated'))
  .filter((rel) => !(docsOff && (rel.startsWith('docs/') || rel === '.github/workflows/docs-deploy.yml')))
// A Windows checkout writes CRLF (core.autocrlf, or any editor that defaults to
// it) and the stamp is a byte hash, so every CRLF file read as "the site edited
// this" - it never took a shell fix again, it collected a conflict instead. The
// hash is of the normalized text, which is what create stamped.

// What the receipt records for a rel: the template render for a file the shell
// walks, and the bytes on disk for a generated surface (sync/declare own those,
// so the render is one valid content, not the content). `update` and `--adopt`
// have to agree, or adopting a tree leaves a receipt the next update rewrites.
function receiptHash(rel, nh) {
  if (classify(rel, siteCfg) !== 'generated') return nh
  const p = join(ROOT, rel)
  return existsSync(p) ? hashFor(rel, readFileSync(p)) : null
}

const next = new Map()
const nextHash = new Map()
for (const rel of rels) {
  const src = templateSource(rel, TEMPLATE, ADOPTER)
  const raw = readFileSync(src)
  const buf = isBinary(rel) ? raw : Buffer.from(fill(raw.toString('utf8'), site, rel))
  if (!isBinary(rel)) {
    const m = buf.toString('utf8').match(/__[A-Z][A-Z_]*__/)
    if (m) {
      console.error(`update: ${rel} still carries ${m[0]} after the identity fill`)
      process.exit(2)
    }
  }
  next.set(rel, buf)
  nextHash.set(rel, hashFor(rel, buf))
}

let stamp
try {
  stamp = readStamp(ROOT)
} catch (e) {
  // --adopt rewrites the receipt from scratch and never consults the old one,
  // so a receipt too broken to read must not block the one command its own
  // message names. Before this, a corrupt receipt said "run update --adopt" and
  // `update --adopt` printed that same sentence back - a loop whose only exit
  // was deleting the file by hand. Every other verb still refuses: comparing a
  // tree against a receipt that cannot be read would be a guess.
  if (!ADOPT) {
    console.error(`update: FAIL (${e.message})`)
    process.exit(1)
  }
  console.error(`update: ${STAMP_REL} is unreadable (${e.message.split(' - ')[0]}) - adopting a fresh baseline over it`)
}

if (WRITE_NEEDS && (CHECK || DRY)) {
  console.error('update: --write-needs writes files; it cannot be combined with --check/--dry-run')
  process.exit(2)
}

if (ADOPT) {
  if (CHECK || DRY) {
    console.error('update: --adopt writes the baseline receipt; it cannot be combined with --check/--dry-run')
    process.exit(2)
  }
  const files = {}
  const drifted = []
  for (const rel of rels) {
    const h = receiptHash(rel, nextHash.get(rel))
    if (h) files[rel] = h
    // The receipt records the shell's render, so a shell file whose bytes are
    // something else is recorded as the site's. That is the only safe reading
    // (adopt cannot tell an old shell's copy from a hand edit), but it is a
    // decision about those files, so it is named rather than swallowed.
    const p = join(ROOT, rel)
    const nh = nextHash.get(rel)
    if (classify(rel, siteCfg) === 'shell' && nh && existsSync(p) && hashFor(rel, readFileSync(p)) !== nh) drifted.push(rel)
  }
  writeStamp(ROOT, { coreforge: VERSION, files })
  console.log(`update: adopted a baseline receipt at coreforge ${VERSION} (no files changed)`)
  if (drifted.length) {
    console.log(`drifted: ${drifted.slice(0, 6).join(', ')}${drifted.length > 6 ? `, ... (${drifted.length} total)` : ''}`)
    console.log("next: those shell files do not match this shell's render, so the receipt records them as yours - a later shell change to one arrives as a staged conflict, not an update; restore it from the shell if the difference is not your work")
  }
  process.exit(0)
}

if (!stamp) {
  console.error('update: no .coreforge/stamp.json - this site predates the update model')
  console.error('        run `coreforge update --adopt` once to record the current baseline')
  process.exit(1)
}

// The stamp records which shell wrote this tree, and every comparison below
// assumes that shell is this one or older. Running an older coreforge over a
// newer tree would call the newer files "modified by the site" and stage them
// as conflicts - or, where the hash happens to match, rewrite them with older
// content. Refuse by name and let the reader install the shell that wrote it.
if (compareVersions(stamp.coreforge, VERSION) > 0) {
  console.error(`update: FAIL (this tree was stamped by coreforge ${stamp.coreforge}; this is ${VERSION})`)
  console.error('  an older shell cannot update a newer tree - its files would read as site edits or regress')
  console.error(`  install coreforge@${stamp.coreforge}, or run the update from a checkout at that version`)
  process.exit(1)
}

const report = { updated: [], added: [], conflicts: [], removed: [], siteChanged: [], merged: [], moved: [], ignored: [], lockRefreshed: [], lockStale: [], needs: [], seeded: [] }
const nextStampFiles = {}
const write = (rel, buf) => {
  const p = join(ROOT, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, buf)
}
const UPDATES_DIR = join(ROOT, '.coreforge', 'updates')
// A staged conflict copy is the shell's, not the site's: it is there to be read
// and deleted, and nine trees' `git status` showed it as untracked noise after
// every update. A self-ignoring directory keeps the marker with the directory,
// so no adopter has to hand-edit .gitignore to be tidy.
const writeConflict = (rel, buf) => {
  const p = join(UPDATES_DIR, rel)
  mkdirSync(dirname(p), { recursive: true })
  const marker = join(UPDATES_DIR, '.gitignore')
  if (!existsSync(marker)) writeFileSync(marker, '# coreforge stages conflicted shell files here; nothing in this dir is the site\'s work\n*\n')
  writeFileSync(p, buf)
}
// A staged conflict is an offer the site has not answered yet. The receipt
// moves past it (the tree keeps its own copy, so the next run has nothing new
// to stage) and the report said "up to date" over files that still differ from
// the shell - while doctor, which counts this directory, kept naming them. The
// staging dir IS the record until a human merges or deletes it, so `--check`
// and the report read it.
const pendingConflicts = () => {
  const out = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name === '.gitignore') continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else out.push(relative(ROOT, full).split(sep).join('/'))
    }
  }
  walk(UPDATES_DIR)
  return out.sort()
}

// A new shell doc is not always additive: Jekyll serves one page per
// destination, so a shell file whose `permalink:` is the destination a site page
// already owns (`permalink:` or `redirect_from:`) builds two pages for one URL
// and lets read order decide which wins (issue #335 - backstruct renamed
// `shell-cli/` to `cli/` and kept the old path as a redirect, so taking the
// shell's new `docs/shell-cli.md` would have fought the site's own redirect).
// Both sides are static frontmatter, so the lane can read them before writing.
const claimKey = (v) => String(v).trim().replace(/^["']|["']$/g, '').replace(/^\/+|\/+$/g, '').replace(/\.html$/, '')
function frontmatterClaims(text) {
  const m = String(text).match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return []
  const out = []
  let block = null
  for (const line of m[1].split('\n')) {
    const item = line.match(/^\s*-\s*(.+)$/)
    if (block && item) { out.push(claimKey(item[1])); continue }
    const kv = line.match(/^(permalink|redirect_from):\s*(.*)$/)
    if (!kv) { block = null; continue }
    const inline = kv[2].trim()
    block = inline ? null : kv[1]
    if (!inline) continue
    const list = inline.startsWith('[') && inline.endsWith(']') ? inline.slice(1, -1) : inline
    for (const part of list.split(',')) out.push(claimKey(part))
  }
  return out.filter(Boolean)
}
// The site's own pages, by the destination each one serves. First writer wins,
// so the message names the page the site actually decided on.
const docsClaims = () => {
  const map = new Map()
  const walk = (dir) => {
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) { walk(full); continue }
      if (!/\.(md|html)$/.test(entry.name)) continue
      for (const key of frontmatterClaims(readFileSync(full, 'utf8'))) {
        if (!map.has(key)) map.set(key, relative(ROOT, full).split(sep).join('/'))
      }
    }
  }
  walk(join(ROOT, 'docs'))
  return map
}

// A pin moved in the manifest leaves its lockfile behind, and nothing in the
// local loop reads the lock afterwards: `npm run build` reuses node_modules, so
// the tree looks green until a clean `npm ci` refuses it (issue #203). npm owns
// lock semantics, so ask npm - the flag set keeps it to the lock alone (no
// install, no scripts, no audit chatter). A tree with no lock has nothing to
// keep in sync; a refresh that fails is reported, never silently skipped.
const refreshLock = (manifestRel) => {
  const dir = join(ROOT, dirname(manifestRel))
  if (!existsSync(join(dir, 'package-lock.json'))) return { skipped: true }
  const r = spawnSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, encoding: 'utf8' })
  if (r.error) return { error: r.error.code || r.error.message }
  if (r.status !== 0) {
    // npm ends its failure with "A complete log of this run can be found in" -
    // the least useful line it prints. Name the cause instead.
    const lines = (r.stderr || r.stdout || '').trim().split('\n').filter(Boolean)
    const cause = lines.find((l) => /npm (error|ERR!)/.test(l) && !/complete log of this run/.test(l))
    return { error: (cause || lines.pop() || `npm exited ${r.status}`).trim() }
  }
  return { ok: true }
}

function mergePackage(rel, siteBuf, tmplBuf) {
  const siteJs = parseJson(String(siteBuf), rel)
  const tmplJs = parseJson(String(tmplBuf), `${rel} template`)
  const merged = { ...siteJs }
  const added = []
  // A script whose value is the shell's own previous shape follows the shell.
  // Only the exact old value migrates: a site that wrote its own build keeps it.
  const SCRIPT_MIGRATIONS = {
    build: ['npm run build --prefix web', 'coreforge build'],
  }
  // The dogfood is the CLI package itself; taking the adopter overlay's
  // `coreforge` devDependency would make it depend on an unpublished version.
  const selfShell = siteJs.name === 'coreforge'
  for (const key of ['scripts', 'engines', 'dependencies', 'devDependencies']) {
    if (!tmplJs[key]) continue
    merged[key] = { ...(siteJs[key] || {}) }
    for (const [k, v] of Object.entries(tmplJs[key])) {
      if (selfShell && k === 'coreforge') continue
      if (merged[key][k] === undefined) { merged[key][k] = v; added.push(`${key}.${k}`) }
    }
  }
  for (const [k, [from, to]] of Object.entries(SCRIPT_MIGRATIONS)) {
    if (merged.scripts?.[k] === from && tmplJs.scripts?.[k] === to) {
      merged.scripts[k] = to
      added.push(`scripts.${k}=${to}`)
    }
  }
  // The shell's own pins follow the template; everything else in the manifest
  // stays the site's. A non-registry spec (`file:../coreforge-1.8.4.tgz`,
  // `github:`, `link:`) is how a site tests an unpublished build on purpose -
  // rewriting it to the bare version broke the next `npm ci` with ETARGET, so
  // those are left alone and reported.
  const kept = []
  for (const key of ['dependencies', 'devDependencies']) {
    for (const [k, v] of Object.entries(tmplJs[key] || {})) {
      if (selfShell && k === 'coreforge') continue
      if ((k === 'coreforge' || k === 'prestruct') && merged[key][k] !== v) {
        if (!isRegistrySpec(merged[key][k])) {
          kept.push(`${key}.${k}=${merged[key][k]}`)
          continue
        }
        merged[key][k] = v
        added.push(`${key}.${k}=${v}`)
      }
    }
  }
  if (!added.length) return kept.length ? { merged: null, added, kept } : null
  return { merged, added, kept }
}

// A spec the registry can resolve: a version, a range, or a dist-tag. Anything
// else (`file:`, `link:`, `github:owner/repo`, a path) is a deliberate override.
const isRegistrySpec = (v) =>
  typeof v === 'string' && (/^[v^~<>=*]?\d/.test(v) || ['*', 'latest', 'next'].includes(v))

// The seam list is derived from the shell's own import graph, so it cannot
// describe an external app's entry - `needs:` there would name files the app
// never imports and `--check` would red a tree that is complete.
const needs = externalWeb ? [] : missingSeams(ROOT, TEMPLATE, docsOnly ? { skipPrefix: 'web/' } : {})
const content = docsOnly || externalWeb ? [] : missingContent(ROOT, TEMPLATE)
for (const rel of content) report.needs.push(`${rel} (the shell's shared page - site-owned, seeded by --write-needs)`)
for (const { rel, importedBy } of needs) report.needs.push(`${rel} (imported by ${importedBy.join(', ')})`)
if (WRITE_NEEDS) {
  for (const { rel } of needs) {
    const drafted = rel === 'web/src/pages/routes.jsx' ? draftRoutes(ROOT, siteCfg) : null
    const buf = drafted ? Buffer.from(drafted.source) : next.get(rel)
    if (!buf) continue
    write(rel, buf)
    report.seeded.push(rel)
    if (drafted?.unmapped.length) {
      console.log(`update: no page component for ${drafted.unmapped.join(', ')} - add it to web/src/pages/ and routes.jsx by hand`)
    }
  }
  for (const rel of content) {
    const buf = next.get(rel)
    if (!buf) continue
    write(rel, buf)
    report.seeded.push(rel)
    if (rel.startsWith('web/src/pages/')) {
      const name = rel.slice('web/src/pages/'.length, -'.jsx'.length)
      console.log(`update: seeded ${rel} - add { path: '/${name.toLowerCase()}', element: <${name} /> } to web/src/pages/routes.jsx`)
    }
  }
  report.needs = needs
    .filter(({ rel }) => !report.seeded.includes(rel))
    .map(({ rel, importedBy }) => `${rel} (imported by ${importedBy.join(', ')})`)
}

// A shell page that moved URL (see MOVED_PAGES): `docs/cli.md` collided with
// every adopter's own CLI page at `cli/`, so the shell's copy is
// `docs/shell-cli.md` now. A copy still byte-identical to what the shell wrote
// is ours and moves with it; a page the site authored stays where it is and the
// shell's reference lands beside it under its own URL. Leaving both in place
// would ship two pages claiming one permalink.
const movedPermalinks = []
for (const [from, move] of MOVED_PAGES) {
  const sitePath = join(ROOT, from)
  if (!existsSync(sitePath) || existsSync(join(ROOT, move.to))) continue
  const oldHash = stamp.files?.[from]
  const ours = oldHash && hashFor(from, readFileSync(sitePath)) === oldHash
  if (!ours) {
    report.siteChanged.push(`${from} (kept: the shell's CLI reference moved to ${move.to})`)
    continue
  }
  report.moved.push(`${from} -> ${move.to}`)
  movedPermalinks.push([from, move.to])
  if (!CHECK && !DRY) rmSync(sitePath)
  delete nextStampFiles[from]
}

// A move the shell performs has to carry its inbound links. The site-owned
// pages that pointed at the old permalink still do, and the docs-links gate
// then fails a tree the site never touched - the site is asked to fix a URL it
// did not change (issue #298, leg 1). Only the exact old permalink of a page
// this run actually moved is rewritten, only in site-owned prose, and every
// rewrite is named.
const permalinkOf = (rel) => rel.replace(/^docs\//, '').replace(/\.md$/, '')
const baseurl = (siteCfg.docs?.baseurl || '').replace(/\/$/, '')
const walkDocs = (dir, out = []) => {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      if (!/^(_|assets$|\.)/.test(e.name)) walkDocs(full, out)
    } else if (e.name.endsWith('.md')) out.push(full)
  }
  return out
}
for (const [from, to] of movedPermalinks) {
  const oldP = permalinkOf(from)
  const newP = permalinkOf(to)
  if (!oldP || !newP || oldP === newP) continue
  for (const full of walkDocs(join(ROOT, 'docs'))) {
    const rel = relative(ROOT, full).split(sep).join('/')
    if (ownership(rel) !== 'site') continue
    const text = readFileSync(full, 'utf8')
    let nextText = text
    for (const prefix of [...new Set([`${baseurl}/${oldP}/`, `/${oldP}/`])]) {
      if (!prefix || prefix === `/${oldP}/` && baseurl && !text.includes(prefix)) continue
      nextText = nextText.split(prefix).join(prefix.replace(`/${oldP}/`, `/${newP}/`))
    }
    if (nextText === text) continue
    report.moved.push(`${rel}: links rewritten /${oldP}/ -> /${newP}/ (the page moved)`)
    if (!CHECK && !DRY) writeFileSync(full, nextText)
  }
}

const allRels = [...new Set([...rels, ...Object.keys(stamp.files || {})])].sort()
for (const rel of allRels) {
  // An external app's web half is not the shell's to judge: skip it and drop the
  // stale receipt row, so the receipt stops claiming files the shell never owns.
  if (externalWeb && (isExternalWebOwned(rel, siteCfg) || (rel.startsWith('web/') && classify(rel, siteCfg) !== 'generated'))) continue
  const cls = classify(rel, siteCfg)
  if (cls === 'generated') {
    // sync/declare write these, not the template walk, so the row has to come
    // from disk. It used to vanish here, which made `update` rewrite the
    // receipt of a tree it had just called "up to date".
    const h = receiptHash(rel, null)
    if (h) nextStampFiles[rel] = h
    continue
  }
  const nextBuf = next.get(rel)
  const nh = nextHash.get(rel)
  const sitePath = join(ROOT, rel)
  const siteBuf = existsSync(sitePath) ? readFileSync(sitePath) : null
  const sh = siteBuf ? hashFor(rel, siteBuf) : null
  const old = stamp.files?.[rel]

  if (cls === 'site') {
    if (rel === 'site.config.js') {
      if (!nextBuf) continue
      if (sh === old) {
        // BACKSTRUCT: routes-derive - the tree's nav and routes blocks win over the
        // template's literals; re-deriving them invents routes the site never served.
        // A byte-untouched config is an older shell's render. `nav` and `routes`
        // are the site's vocabulary - routes.jsx and nav.js are site-owned and
        // are not re-rendered - so replacing them with this shell's defaults
        // invents routes the tree does not serve (#298 leg 2). Keep the tree's
        // two blocks, take every other change, and record the bytes written so
        // the next update is a fixed point rather than a re-splice.
        const { source, kept } = keepSpans(nextBuf.toString('utf8'), siteBuf.toString('utf8'), ['nav', 'routes'])
        const buf = Buffer.from(source)
        const effective = hashFor(rel, buf)
        if (effective !== old) {
          report.updated.push(
            kept.length ? `${rel} (kept the site's ${kept.join(' + ')} - the shell's default vocabulary differs)` : rel,
          )
          if (!CHECK && !DRY) write(rel, buf)
        }
        nextStampFiles[rel] = effective
        continue
      }
      if (nh !== old) {
        const siteKeys = new Set(Object.keys(siteCfg))
        const nextKeys = [...new Set([...nextBuf.toString('utf8').matchAll(/^  ([A-Za-z][A-Za-z0-9]*):/gm)].map((m) => m[1]))]
        const addedKeys = nextKeys.filter((k) => !siteKeys.has(k))
        if (addedKeys.length) {
          report.conflicts.push(`${rel} (new keys: ${addedKeys.join(', ')})`)
          if (!CHECK && !DRY) writeConflict(rel, nextBuf)
        } else {
          report.siteChanged.push(rel)
        }
      }
      nextStampFiles[rel] = nh
      continue
    }
    if (rel === 'package.json' || rel === 'web/package.json') {
      if (!nextBuf || !siteBuf) { if (nextBuf) nextStampFiles[rel] = nh; continue }
      let merged
      try {
        merged = mergePackage(rel, siteBuf, nextBuf)
      } catch (e) {
        if (!e || e.code !== 'coreforge_json') throw e
        console.error(`update: FAIL (${e.message})`)
        process.exit(1)
      }
      if (merged?.kept?.length) {
        report.ignored.push(`${rel}: ${merged.kept.join(', ')} (a non-registry spec is deliberate - left alone)`)
      }
      if (merged?.merged) {
        report.merged.push(`${rel}: ${merged.added.join(', ')}`)
        if (!CHECK && !DRY) {
          writeFileSync(sitePath, JSON.stringify(merged.merged, null, 2) + '\n')
          const lock = refreshLock(rel)
          if (lock.ok) report.lockRefreshed.push(rel)
          else if (!lock.skipped) report.lockStale.push(`${rel} (${lock.error})`)
        }
      }
      nextStampFiles[rel] = nh
      continue
    }
    if (nextBuf && siteBuf) {
      nextStampFiles[rel] = nh
      if (old && nh !== old) report.siteChanged.push(rel)
    }
    continue
  }

  // shell-owned
  if (!nextBuf) {
    if (siteBuf) report.removed.push(rel)
    continue
  }
  if (!siteBuf) {
    // A `.gitkeep` exists to keep an EMPTY directory in git. Written into a
    // directory that already holds files it keeps nothing, and every gate that
    // walks the slot reads the placeholder as content: three of pipestruct's
    // read `packs/public/.gitkeep` as a pack with no manifest (2026-12-20).
    if (rel.endsWith('/.gitkeep')) {
      const dir = dirname(sitePath)
      if (existsSync(dir) && readdirSync(dir).length) {
        report.ignored.push(`${rel} (the directory already has entries - a placeholder keeps nothing)`)
        continue
      }
    }
    // A docs page the site already serves at the same destination is a
    // collision, not an addition: stage it and say who owns the path.
    if (rel.startsWith('docs/') && /\.(md|html)$/.test(rel) && !isBinary(nextBuf)) {
      const claims = frontmatterClaims(nextBuf.toString('utf8'))
      const served = claims.length ? docsClaims() : new Map()
      const hit = claims.find((c) => served.has(c))
      if (hit) {
        report.conflicts.push(`${rel} (claims ${hit}/, already served by ${served.get(hit)})`)
        if (!CHECK && !DRY) writeConflict(rel, nextBuf)
        nextStampFiles[rel] = nh
        continue
      }
    }
    report.added.push(rel)
    if (!CHECK && !DRY) write(rel, nextBuf)
    nextStampFiles[rel] = nh
    continue
  }
  // A file already at the new content has nothing to update and nothing to
  // conflict with: a site that hand-applied a shell fix must converge, not
  // collect a conflict file that blocks the next update.
  if (sh === nh) {
    nextStampFiles[rel] = nh
    continue
  }
  if (sh === old) {
    if (nh !== old) {
      report.updated.push(rel)
      if (!CHECK && !DRY) write(rel, nextBuf)
    }
    nextStampFiles[rel] = nh
    continue
  }
  if (nh !== old) {
    report.conflicts.push(rel)
    if (!CHECK && !DRY) writeConflict(rel, nextBuf)
  }
  nextStampFiles[rel] = nh
}

// A generated lane follows the declaration, and the walk above cannot see it:
// generated surfaces are sync's and `publish declare`'s, so the loop skips them
// and a lane the old shell stamped unconditionally outlives a config that
// declares no publishers - the release-lane gate then fails a tree the site
// never touched (issue #298, leg 3). Removing a shell file the shell no longer
// ships is the update's job; a tree that declares publishers keeps its lane.
// BACKSTRUCT: lane-default - an old stamp's unconditional publish.yml is removed
// when the config declares no publishers, so the lane cannot outlive its config.
const LANE_REL = '.github/workflows/publish.yml'
const declaredPublishers = Array.isArray(siteCfg.release?.publishers) ? siteCfg.release.publishers : []
if (!declaredPublishers.length && ownership(LANE_REL) === 'generated' && existsSync(join(ROOT, LANE_REL))) {
  report.removed.push(`${LANE_REL} (no publishers declared)`)
  delete nextStampFiles[LANE_REL]
  if (!CHECK && !DRY) rmSync(join(ROOT, LANE_REL))
}

let syncFailed = false
if (!CHECK && !DRY) {
  const r = spawnSync(process.execPath, [join(PKG_ROOT, 'lib', 'sync.mjs'), '--root', ROOT], { stdio: 'inherit' })
  syncFailed = r.status !== 0
  writeStamp(ROOT, { coreforge: VERSION, files: nextStampFiles })
}

report.staged = pendingConflicts()

const mutations =
  report.updated.length + report.added.length + report.conflicts.length +
  report.removed.length + report.merged.length + report.needs.length +
  report.seeded.length + report.lockRefreshed.length + report.lockStale.length
const changed =
  report.staged.length + mutations + report.siteChanged.length > 0 ||
  (stamp.coreforge !== VERSION)

// A write the update will actually perform. `siteChanged` is deliberately out:
// it changes the receipt, not the file. `staged` is an existing conflict, not a
// new write.
const writes = mutations > 0 || (stamp.coreforge !== VERSION)

// A read-only run must not report a write as done: `--check` on a stale tree
// printed `updated: <file>` and left the file alone, so the one line a user
// reads claimed the opposite of what happened. The mode is in the header and
// every mutation key reads as what it would do.
const READ_ONLY = CHECK || DRY
const WOULD = {
  updated: 'would update', added: 'would add', removed: 'would remove',
  merged: 'would merge', moved: 'would move',
  lockRefreshed: 'would refresh', seeded: 'would seed',
}
// `siteChanged` is a notice, not a mutation: the file is the site's, so update
// keeps its bytes and only re-baselines the receipt. It must read the same in
// both modes, or `--check` sends the reader to a write that never comes.
const label = (k) => (k === 'siteChanged' ? 'site-owned drift (kept)' : READ_ONLY && WOULD[k] ? WOULD[k] : k)
console.log(
  `coreforge update: ${stamp.coreforge} -> ${VERSION}` +
    (READ_ONLY ? ` (${CHECK ? 'check' : 'dry run'}: nothing is written)` : ''),
)
for (const key of ['updated', 'added', 'conflicts', 'staged', 'removed', 'siteChanged', 'merged', 'moved', 'ignored', 'lockRefreshed', 'lockStale', 'seeded', 'needs']) {
  if (report[key].length) console.log(`${label(key)}: ${report[key].join(', ')}`)
}
if (report.staged.length) console.log('next: merge each staged conflict into the tree, then delete its copy - until then the shell copy is not in the tree')
if (report.lockStale.length) console.log('next: a pin moved but its lock could not be refreshed - run npm install --package-lock-only in that package directory before npm ci')
if (report.needs.length) console.log('next: coreforge update --write-needs seeds those site-owned seams; review them before the build')
if (report.siteChanged.length && READ_ONLY) console.log('next: run coreforge update to re-baseline the receipt for those site-owned files - their bytes are left alone')
if (!changed) console.log('up to date')
else if (writes && CHECK) console.log('next: run coreforge update to write those')
else if (writes && DRY) console.log('next: run coreforge update (no --dry-run) to write those')
else if (writes) {
  console.log('next: review .coreforge/updates/ if any, npm install, coreforge sync, coreforge doctor')
}
if (syncFailed) process.exit(1)
if (CHECK) process.exit(changed ? 1 : 0)
process.exit(0)
