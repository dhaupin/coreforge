#!/usr/bin/env node
/**
 * Paint-scheme parity gate (issue #20; the #18/#19/#21 drift class).
 *
 * The shell ships three paint-scheme presets on a second axis beside
 * light/dark (petrol is the default and IS the base tokens; golden and jade
 * are opt-in presets). A scheme lives as `data-scheme` token blocks in TWO
 * surfaces (the theme pack and docs/assets/docs-theme.css, the pack's generated
 * projection into the docs lane - or the docs layout, pre-R8) and its name
 * list lives in ONE place (the generated web/src/theme-paper.js, re-exported by
 * web/src/theme.js). The failure this gate catches,
 * twice-paid in the family round: a scheme that lands in one surface and not
 * the other, or a scheme whose LIGHT half is missing so its dark accent
 * silently bleeds into light mode (the missing --accent-deep bug from
 * #18/#19/#21).
 *
 * A scheme's tokens may span several rules (golden/jade share one warm cast
 * and carry the accent trio in a second rule), so the gate unions every rule
 * whose selector list contains the scheme's exact selector.
 *
 * Checks (each names file:line):
 *   - every non-default scheme in web/src/theme-paper.js has a `[data-scheme="x"]`
 *     block in styles.css AND the docs layout - HARD FAIL
 *   - each scheme's dark and light rule SETS each set --accent and
 *     --accent-deep - HARD FAIL
 *   - no orphan `[data-scheme="x"]` for a name the picker does not offer
 *     (comments are stripped first) - HARD FAIL
 * Exit 1 on any finding.
 */
const fs = require('fs');
const path = require('path');
const { resolveRoot } = require('../root.cjs')
const ROOT = resolveRoot()
const THEME_PAPER = path.join(ROOT, 'web', 'src', 'theme-paper.js')
// The web half is whichever pack file the tree actually carries. An adopter on
// `theme.pack "default"` gets `themes/active.css` (the sync projection of the
// resolved pack) and has no `themes/default.css` - the shell's own repo is the
// only tree with that one. `styles.css` is the pre-R8 fallback: since 1.5 the
// scheme blocks live in the pack, so a site that reads styles.css finds none
// and reports every scheme missing (the false red the 1.5.1 sweep found).
const THEME_CSS = [
  path.join(ROOT, 'web', 'src', 'themes', 'active.css'),
  path.join(ROOT, 'web', 'src', 'themes', 'default.css'),
  path.join(ROOT, 'web', 'src', 'styles.css'),
].find((p) => fs.existsSync(p))
// The docs half is the GENERATED projection (docs/assets/docs-theme.css, written
// by `coreforge sync` from the pack - theme layer R8). Reading the layout itself
// is the fallback for a tree that has not synced yet, and it is the weaker
// check: the layout no longer spells a single token by hand.
const DOCS_CSS = path.join(ROOT, 'docs', 'assets', 'docs-theme.css')
const DOCS_LAYOUT = path.join(ROOT, 'docs', '_layouts', 'default.html')
// A tree may ship the web half alone (`docs.enabled: false`, no docs/): there is
// no second surface to compare, and reading the layout anyway died with an
// ENOENT stack instead of saying so. A docs half that exists but carries no
// theme surface is still a failure - that is a tree that forgot to sync.
const DOCS_HALF = fs.existsSync(path.join(ROOT, 'docs'))
const DOCS_SURFACE = fs.existsSync(DOCS_CSS) ? DOCS_CSS : fs.existsSync(DOCS_LAYOUT) ? DOCS_LAYOUT : null
const SURFACES = [THEME_CSS, ...(DOCS_SURFACE ? [DOCS_SURFACE] : [])]

const findings = []
const fail = (msg) => findings.push(msg)

if (DOCS_HALF && !DOCS_SURFACE) {
  fail('docs/: no docs-theme.css and no _layouts/default.html - run `coreforge sync` (a docs half with no theme surface cannot be compared)')
}

// Scheme list + the default, read from the generated theme-paper.js (the
// pack is the one source of truth; the picker imports this list).
const themeSrc = fs.readFileSync(THEME_PAPER, 'utf-8')
const listMatch = themeSrc.match(/SCHEMES\s*=\s*\[([^\]]*)\]/)
if (!listMatch) {
  console.error('THEME-PARITY: FAIL (could not read SCHEMES from web/src/theme-paper.js)')
  process.exit(1)
}
const schemes = [...listMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
const DEFAULT = schemes[0] // petrol - carries no block, it IS the base tokens

// Strip /* ... */ comments so scheme names in prose do not read as rules.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))

// Union the declarations of every rule whose selector list contains `sel`.
function collectRules(src, sel) {
  const lines = stripComments(src).split('\n')
  let decl = '', first = null
  for (let i = 0; i < lines.length; i++) {
    let from = 0, found = false
    while (true) {
      const idx = lines[i].indexOf(sel, from)
      if (idx === -1) break
      const after = lines[i].slice(idx + sel.length)
      if (/^\s*[,{]/.test(after)) { found = true; break }
      from = idx + sel.length
    }
    if (!found) continue
    if (first === null) first = i + 1
    for (let j = i; j < lines.length; j++) {
      decl += lines[j] + '\n'
      if (lines[j].includes('}')) break
    }
  }
  return first === null ? null : { line: first, decl }
}

for (const surface of SURFACES) {
  const rel = path.relative(ROOT, surface)
  const src = fs.readFileSync(surface, 'utf-8')

  for (const name of schemes) {
    if (name === DEFAULT) continue
    const dark = collectRules(src, `[data-scheme="${name}"]`)
    const light = collectRules(src, `[data-scheme="${name}"][data-theme="light"]`)
    if (!dark) fail(`${rel}: scheme "${name}" has no [data-scheme="${name}"] block (add it, or drop the name from the theme pack)`)
    if (!light) fail(`${rel}: scheme "${name}" has no [data-scheme="${name}"][data-theme="light"] half (the light theme would inherit the dark accent)`)

    for (const [half, rule] of [['dark', dark], ['light', light]]) {
      if (!rule) continue
      for (const tok of ['--accent', '--accent-deep']) {
        if (!rule.decl.includes(tok + ':')) {
          fail(`${rel}:${rule.line}: scheme "${name}" ${half} half does not set ${tok}`)
        }
      }
    }
  }

  // Orphan check (comments already stripped).
  const clean = stripComments(src)
  for (const m of clean.matchAll(/\[data-scheme="([^"]+)"\]/g)) {
    if (!schemes.includes(m[1])) {
      const line = clean.slice(0, m.index).split('\n').length
      fail(`${rel}:${line}: block for scheme "${m[1]}" which is not in web/src/theme-paper.js SCHEMES (orphan)`)
    }
  }
}

if (findings.length) {
  console.error('THEME-PARITY: FAIL')
  for (const f of findings) console.error('  ' + f)
  process.exit(1)
}
const where = SURFACES.length > 1 ? 'both surfaces' : 'the web surface alone (this tree ships no docs half)'
console.log(`THEME-PARITY: PASS (${schemes.length} scheme(s) - ${schemes.join(', ')} - present in ${where}, both halves, accent trio set)`)
