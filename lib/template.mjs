#!/usr/bin/env node
/**
 * template.mjs - build templates/site/ from the live dogfood tree.
 *
 * The dogfood (web/ + docs/ + site.config.js) stays in place (PRD 7/9, owner
 * call 2026-10-29). templates/site/ is the COPY SOURCE `coreforge create` will
 * stamp: the same shell, with the identity swapped for monoforge-convention
 * tokens (__NAME__, __SITE_URL__, ...). It is GENERATED, not hand-kept, for
 * the same reason the dogfood stays put: a hand-maintained duplicate drifts,
 * and the whole point of Option 1 was low churn. One generator, one guard.
 *
 *   node lib/template.mjs           write templates/site/
 *   node lib/template.mjs --check   refuse if it has drifted from the tree
 *
 * Deterministic: same tree -> same bytes, no wall clock. The tool half (lib/)
 * is NOT copied - it travels to an adopter by npm install, not by copy. Only
 * the site half (the shell) is templated.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from './root.mjs'
import { MOVED_PAGES } from './scaffold.mjs'
import { sharedPages, docsProjection } from './shared-pages.mjs'

const ROOT = resolveRoot()
// `--out <dir>` generates somewhere else, which is how the battery proves the
// generator without writing into the repo it is testing (a write leg that
// heals drift makes the drift invisible on the next run).
const outFlag = process.argv.indexOf('--out')
const OUT = outFlag === -1 ? join(ROOT, 'templates', 'site') : resolve(process.argv[outFlag + 1])
const site = await loadSiteConfig(ROOT)
const webPkg = JSON.parse(readFileSync(join(ROOT, 'web', 'package.json'), 'utf8'))

// The copyable shell: the two sites, the identity file, the per-repo CI
// plumbing that is identity-clean and standalone (the docs lane + its thin
// caller, the staging fast-forward), and the packs/ slot. Two workflows are
// EXCLUDED on purpose: publish.yml publishes THIS package (`coreforge`) and
// calls the dogfood's tool path (`lib/`), and test.yml runs the shell's own
// battery (`npm test` / `npm run check`) with dogfood pins + issue citations -
// both are coupled to the `create` CLI (Phase 2), which stamps an adopter's
// own test + publish lanes wired to the installed tool.
const INCLUDE_DIRS = ['web', 'docs', '.github']
const INCLUDE_FILES = ['site.config.js', '.gitignore', '.gitattributes', 'packs/README.md', 'packs/.gitignore', 'packs/public/.gitkeep']

// npm strips a `.gitignore` from every tarball (it is npm's own ignore file) and
// the release scan refuses a dotfile, so a site stamped from the published
// package used to get no .gitignore at all - node_modules, dist and the conflict
// drop were all committable. The template carries both under a plain name and
// the stamp writes them back dotted (lib/scaffold.mjs).
const packedDotfile = (rel) => rel.replace(/(^|\/)\.(gitignore|gitattributes)$/, (m, dir, name) => `${dir}${name}.txt`)

// Never copied: deps, build products, locks, and the sync-owned outputs (the
// adopter regenerates those with `coreforge sync` - they are DERIVED, not
// source, and the brand census gate already allows them only as generated).
// publish.yml + test.yml are coupled to the tool package (see above).
const EXCLUDE_DIRS = new Set(['node_modules', 'dist', '.prestruct', '_site', '.bundle', 'vendor', '.jekyll-cache'])
const EXCLUDE_FILES = new Set(['package-lock.json', 'Gemfile.lock'])
const EXCLUDE_RELS = new Set([
  '.github/workflows/publish.yml',
  '.github/workflows/test.yml',
])

// The shell's OWN brand art. Binary art cannot be tokenized, so a plain copy
// would leak coreforge's mark (and its brand-mark.json data) into every
// stamped site - exactly the leak a real adopter had to fix by hand. Excluded
// here; the neutral placeholder art committed in templates/site/ is what ships
// (see HANDKEPT and the separation guard below).
const EXCLUDE_ART = new Set([
  'web/public/brand/logo.jpg', // the shell's brand master
])

// Hand-kept placeholders: files whose bytes are a NEUTRAL placeholder, not a
// copy of the dogfood's. The generator never writes them (the dogfood's own
// content must not ride along) and never prunes them as stale. The separation
// guard below refuses a rebuild that made any of them byte-identical to the
// dogfood's.
//
// Two classes live here. Binary brand art cannot be tokenized, so a copy would
// leak the shell's mark. The landing page (`web/src/pages/Home.jsx`) is the
// other: the dogfood's landing is coreforge's OWN marketing (who coreforge is
// for, why it is needed, the CLI verbs) - real prose the token pass cannot
// strip, and shipping it would hand every adopter a site that sells coreforge.
// The template keeps a NEUTRAL placeholder landing instead; the adopter
// replaces it with their own (the shell's own docs say "replace the copy").
const HANDKEPT = new Set([
  '.github/workflows/docs-deploy.yml',
  'docs/index.md',
  'docs/discussions/index.md',
  'docs/_data/nav.yml',
  'web/public/icon.svg',
  'docs/icon.svg',
  'web/scripts/brand-mark.json',
  'web/public/icon-192.png',
  'web/public/icon-512.png',
  'web/public/apple-touch-icon.png',
  'web/public/favicon-32.png',
  'web/public/og-image.png',
  'web/src/pages/Home.jsx',
])
// Copied VERBATIM (no tokenization). The CLI reference is prose about the
// `coreforge` TOOL, whose name is also this repo's dogfood brand: tokenizing
// it would rename the command in every stamped site. The brand census does not
// scan `.md` content, so the doc may name the tool freely. (The CLI page is a
// cross-repo asset - crashtest consumes coreforge's lane - so it ships to
// adopters unchanged.)
const VERBATIM = new Set(['docs/shell-cli.md'])
const SYNC_OWNED = new Set([
  'docs/_config.yml',
  'docs/freestruct.config.yml',
  'web/public/site.webmanifest',
  'web/src/themes/active.css',
  'web/src/site.config.js',
  'web/src/theme-paper.js',
  'web/public/theme-boot.js',
])

// Identity -> token. Longest/most-specific first so a full URL is not clipped
// by the bare name. Curated, not derived from the census set: the census also
// treats github.com as a domain fragment (harmless for a hardcode scan, wrong
// to tokenize - it would mangle every repo URL).
const TOKENS = [
  ['docsOnly: false', 'docsOnly: __DOCS_ONLY__'],
  // The npm package URL first: it embeds the bare name (and, for the dogfood,
  // the docs baseurl `/coreforge`), so the name/baseurl tokens below would
  // otherwise clip it into `package__DOCS_BASEURL__` - coupling the published
  // package name to the docs baseurl, which are different facts. One token.
  [site.npm, '__NPM_URL__'],
  [site.docs.url, '__DOCS_URL__'],
  [site.url, '__SITE_URL__'],
  [site.repo, '__REPO_URL__'],
  [site.docs.host, '__DOCS_HOST__'],
  [site.org.url, '__ORG_URL__'],
  [site.maker.label, '__MAKER_LABEL__'],
  [site.org.name, '__ORG_NAME__'],
  [site.docs.baseurl, '__DOCS_BASEURL__'],
  [site.routes[0].meta.title, '__HOME_TITLE__'],
  [site.routes[0].meta.description, '__HOME_DESCRIPTION__'],
  [site.tagline, '__TAGLINE__'],
  [site.description, '__DESCRIPTION__'],
  [site.keywords, '__KEYWORDS__'],
  [site.badge, '__BADGE__'],
  // The shell's version, tokenized so a stamped site carries its own. This is a
  // BLIND replacement over whole numbers, so prose that names another engine's
  // version becomes the site's version the day the shell reaches that number:
  // 'Since freestruct 1.6.0' shipped as 'Since freestruct __SITE_VERSION__' at
  // 1.6.0. Write another engine's version as 1.6, never as a full x.y.z.
  [webPkg.version, '__SITE_VERSION__'],
  [webPkg.description, '__WEB_DESCRIPTION__'],
  [`${site.name}-site`, '__NAME__-site'],
  [site.name, '__NAME__'],
  [site.author, '__AUTHOR__'],
  // The wordmark halves. They are not identity literals (the census does not
  // hunt them), so they survived the first token pass and leaked the dogfood's
  // "core"/"forge" into every stamped site. They are tokenized as ONE object
  // literal - not as the bare halves - because "forge" is a substring of
  // "monoforge"/"flowforge" and would mangle those prose receipts. The
  // wordmark lives only in site.config.js, and every other surface reads it
  // via `site.wordmark.*`, so one composite token is exact.
  [`{ accent: '${site.wordmark.accent}', rest: '${site.wordmark.rest}' }`, '__WORDMARK__'],
].filter(([from]) => from)

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// A version is a number, not a prefix. The shell's own version is tokenized so
// a stamped site carries its own, and a blind split turned the WCAG criterion
// 1.4.13 into `__SITE_VERSION__3` the moment the shell reached 1.4.1. A
// version only matches as a whole number.
const applyToken = (out, from, to) => {
  if (!/^\d+\.\d+\.\d+$/.test(from)) {
    // A token never splits an identifier. The family's packs carry the shell's
    // name inside theirs (`coreforge-ledger`), and the docs name both the pack
    // and its directory: the blind split shipped
    // `packs/public__DOCS_BASEURL__-ledger` and `--theme __NAME__-ledger` into
    // every stamped docs page - a path that exists nowhere, in the page that
    // explains where the pack lives. The pack is the shell's, so its name is
    // the one literal a stamped site keeps verbatim.
    const re = new RegExp(`(?<![A-Za-z0-9_-])${escapeRe(from)}(?![A-Za-z0-9_-])`, 'g')
    return out.replace(re, to)
  }
  return out.replace(new RegExp(`(?<![\\d.])${escapeRe(from)}(?![\\d.])`, 'g'), to)
}

const tokenize = (text, rel = '') => {
  let out = text
  // The engine repo is FIXED for every adopter: the docs lane always lives in
  // dhaupin/freestruct, so `dhaupin/freestruct` must never become the adopter's
  // author (the __AUTHOR__ token would). Protect it first, as its own token.
  out = out.split('dhaupin/freestruct').join('__LANE_REPO__')
  // The rest of the family's rigs live under the shell's owner too. The author
  // pass is blind, so `dhaupin/packstruct` shipped as `Mycelium contributors/
  // packstruct` - a GitHub URL with a space in it, dead in every stamped tree.
  // The family owner is the shell's, never the adopter's.
  for (const repo of ['packstruct', 'crashtest', 'poststruct', 'eyestruct', 'govstruct']) {
    out = out.split(`dhaupin/${repo}`).join(`__FAMILY_OWNER__/${repo}`)
  }
  // MANIFEST.md is the SHELL's receipt (its per-file table names the dogfood's
  // own paths), and a stamped tree does not have one: the relative link was
  // dead in every adopter. The two related docs a tree does carry stay.
  out = out.split(', [../MANIFEST.md](../MANIFEST.md) (the receipts this rig copied)').join('')
  // The receipt dir is the shell's, not the site's name; `.coreforge` must
  // never become `.<adopter>`. Fill it back in create/update.
  out = out.split('.coreforge').join('.__COREFORGE_DIR__')
  // The suite launcher is site data, not shell data: the template ships an
  // empty list so a stamped site never advertises the dogfood's roster. The
  // dogfood's own site.config.js keeps its suite; only the template is emptied.
  out = out.replace(/  apps: \[[\s\S]*?\n  \],/, '  apps: [],')
  // The release declaration is the site's too: `create --publishes` fills the
  // list and renders the lane to match, and a stamp with no publishers declares
  // none (and ships no lane). Left literal, every stamp inherited the dogfood's
  // `['npm']` and a lane it never asked for.
  out = out.replace(/(  release: \{ publishers: )\[[^\]]*\]/, '$1[__PUBLISHERS__]')
  // The docs-deploy caller lists the sync entrypoint (issue #49) so an
  // identity-only edit to site.config.js fires a docs rebuild. THIS repo's
  // entrypoint is lib/sync.mjs; a stamped site's sync is the `coreforge sync`
  // CLI (no repo file), so the path must not ship - drop it for the template.
  out = out.split("'lib/sync.mjs', ").join('')
  // The dogfood's name IS the tool's name, so the blind name pass turned every
  // `npx coreforge create` into `npx <adopter> create` - a command that does not
  // exist, in the page that tells a new site how to run it. The CLI's own
  // spellings become __COREFORGE_CLI__ (fill puts `coreforge` back); the plain
  // name pass then only sees the site's name.
  const CLI_VERBS = 'create|sync|build|update|check|doctor|prose|publish|release-notes|verify-release|lint-packs|stamp|app'
  out = out.replace(new RegExp(`\\bcoreforge (?=(?:${CLI_VERBS})\\b)`, 'g'), '__COREFORGE_CLI__ ')
  // A contract token is the tool's namespace, not the site's: the provider
  // descriptor, lock, plan and recipe all start `coreforge.`. The name pass
  // would otherwise stamp `<adopter>.provider@1` and teach a contract no
  // reader can satisfy. The four names are explicit because `coreforge.config`
  // in prose is a counterexample the site name does own.
  out = out.replace(/\bcoreforge\.(provider|providers|plan|recipe)\b/g, '__COREFORGE_CLI__.$1')
  out = out.replace(/\bcoreforge\.mjs\b/g, '__COREFORGE_CLI__.mjs')
  out = out.split('coreforge#').join('__COREFORGE_CLI__#')
  out = out.split('coreforge ENGINE').join('__COREFORGE_CLI__ ENGINE')
  // The /packs contract names the family's rigs; "this rig" is the shell, never
  // the site that happens to be stamped from it.
  out = out.split('**coreforge**').join('**__COREFORGE_CLI__**')
  // A pack's entry imports the frame by PACKAGE subpath - the tool's name, not
  // the site's. Left to the blind name pass it became `<site>/presets`, an
  // import that resolves to nothing in every stamped tree.
  out = out.split('coreforge/presets').join('__COREFORGE_CLI__/presets')
  // A namespace is the shell's, not the adopter's: `coreforge:islands` is a
  // contract token, and the blind name pass turned it into `<adopter>:islands`
  // in every stamped docs page. Protect the namespace, not just the command.
  out = out.split('coreforge:').join('__COREFORGE_CLI__:')
  for (const [from, to] of TOKENS) {
    // A manifest's `version` is the site's; a dependency pin in the same file
    // is the shell's. The blind version pass rewrote `"prestruct": "1.7.0"` to
    // `__SITE_VERSION__` the day the shell reached 1.7.0, so every stamp would
    // have pinned prestruct to its own version - a number that is not on npm.
    if (rel.endsWith('package.json') && from === webPkg.version) {
      out = out.replace(new RegExp(`("version":\\s*)"${escapeRe(from)}"`), `$1"${to}"`)
      continue
    }
    out = applyToken(out, from, to)
  }
  // The web bundle's manifest name is a PACKAGE name, not the display name: npm
  // forbids capitals and spaces, and the root manifest already rides the slug
  // token. Left to the blind name pass, `coreforge-site` became `__NAME__-site`,
  // so a site called "Bob's Site" stamped `"name": "Bob's Site-site"` - a name
  // npm refuses, from a file the site then owns (update never rewrites it).
  if (rel === 'web/package.json') {
    out = out.replace(/("name":\s*)"[^"\n]*-site"/, '$1"__PACKAGE_NAME__-site"')
  }
  // Theme defaults are per-site facts, but the scheme names are not: tokenize
  // the keys/defaults only in the two files that carry them, never globally
  // (the scheme list and the petrol/light fallbacks must survive verbatim).
  if (rel === 'site.config.js') {
    out = out.replace(/themeKey: 'site-theme'/, "themeKey: '__THEME_KEY__'")
    out = out.replace(/schemeKey: 'site-paint-scheme'/, "schemeKey: '__SCHEME_KEY__'")
    out = out.replace(/defaultMode: 'light'/, "defaultMode: '__DEFAULT_MODE__'")
    out = out.replace(/defaultScheme: 'petrol'/, "defaultScheme: '__DEFAULT_SCHEME__'")
    out = out.replace(/pack: 'default'/, "pack: '__THEME_PACK__'")
    out = out.replace(/kit: 'default'/, "kit: '__LAYOUT_KIT__'")
    out = out.replace(/profile: 'landing'/, "profile: '__PROFILE__'")
  }
  // A docs page's `version:` frontmatter is the SITE's, so it must never ship a
  // literal: the version pass above only matches the shell's CURRENT version, so
  // a page written at 1.8.0 leaked `version: 1.8.0` into every stamp cut after
  // the shell moved to 1.8.1. The field is structural, so tokenize it as one.
  if (rel.startsWith('docs/') && rel.endsWith('.md')) {
    const fm = /^---\n[\s\S]*?\n---/.exec(out)
    if (fm) {
      out = fm[0].replace(/^version:[ \t]*['"]?\d+(?:\.\d+)+['"]?[ \t]*$/m, 'version: __SITE_VERSION__') + out.slice(fm[0].length)
    }
  }
  if (rel === 'web/index.html') {
    out = out.split("'site-paint-scheme'").join("'__SCHEME_KEY__'")
    out = out.split("'site-theme'").join("'__THEME_KEY__'")
    out = out.replace(/\|\| 'petrol'/, "|| '__DEFAULT_SCHEME__'")
    out = out.replace(/\|\| 'light'/, "|| '__DEFAULT_MODE__'")
  }
  return out
}

function walk(dir, rel, acc) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) {
      if (EXCLUDE_DIRS.has(e.name)) continue
      walk(join(dir, e.name), r, acc)
    } else if (!EXCLUDE_FILES.has(e.name)) {
      // The dogfood's own release posts are not template content: a stamped
      // site must not ship a fake announcement for a version it never cut.
      const isReleasePost = r.startsWith('docs/discussions/announcing-')
      if (!isReleasePost && !SYNC_OWNED.has(r) && !EXCLUDE_RELS.has(r) && !EXCLUDE_ART.has(r) && !HANDKEPT.has(r)) acc.push(r)
    }
  }
}

// Enumerate the TEMPLATE's own files. The source walk applies the exclude
// sets (sync-owned, tool-coupled, hand-kept); using it here would hide a stale
// file the generator should prune. This walk sees everything.
function walkAll(dir, rel, acc) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) walkAll(join(dir, e.name), r, acc)
    else acc.push(r)
  }
}

// Build the file map (rel -> tokenized bytes). Binary files are copied byte-
// for-by-byte (no identity lives in a PNG).
function build() {
  const rels = [...INCLUDE_FILES]
  for (const d of INCLUDE_DIRS) walk(join(ROOT, d), d, rels)
  rels.sort()
  const files = new Map()
  const residue = []
  for (const rel of rels) {
    const buf = readFileSync(join(ROOT, rel))
    const isText = !/\.(png|jpe?g|ico|woff2?|ttf|otf|gif|webp|avif|pdf)$/i.test(rel)
    if (!isText) { files.set(packedDotfile(rel), buf); continue }
    if (VERBATIM.has(rel)) {
      const move = MOVED_PAGES.get(rel)
      // `redirect_from` is the dogfood's own history (its page moved), not the
      // site's: shipping it plants a stub at the old route and overwrites the
      // page the site wrote there - the collision this release exists to end.
      const text = buf.toString('utf8').replace(/^redirect_from: .*\n/m, '')
      files.set(
        move ? move.to : rel,
        Buffer.from(move ? text.replace(new RegExp(`^permalink: ${move.from}$`, 'm'), `permalink: ${move.toPermalink}`) : text, 'utf8'),
      )
      continue
    }
    const out = tokenize(buf.toString('utf8'), rel)
    // Self-guard: a surviving identity literal means the token map missed a
    // form (e.g. a new spelling), and shipping it would leak the dogfood's
    // brand into every stamped site. Fail at cause, named.
    // No app-roster exemption: the template ships an empty list, so a family
    // name surviving in the output means the roster (or a new spelling of it)
    // leaked and the build must refuse.
    // A dependency pin equal to the shell's version is not a version claim:
    // `"prestruct": "1.7.0"` while the shell is 1.7.0 is the engine the shell
    // ships, and the token pass leaves it (a stamp must not pin its engine to
    // its own version). Drop pin lines from the scan; the identity fields
    // (version, name, author) are tokenized and stay.
    const scan = rel.endsWith('package.json')
      ? out.replace(/^\s*"(?!(?:version|name|author)")([^"]+)":\s*"[~^]?\d+\.\d+\.\d+",?$/gm, '')
      : out
    for (const lit of [site.name, site.author, ...TOKENS.map(([f]) => f)]) {
      // Same rule as the token pass: a version is a number, not a prefix, so
      // the WCAG criterion 1.4.13 is not a leak of the shell's 1.4.1.
      // Same boundary rule as the token pass, or the pack namespace
      // (`coreforge-ledger`) reads as a leaked brand literal.
      const found = /^\d+\.\d+\.\d+$/.test(lit)
        ? new RegExp(`(?<![\\d.])${escapeRe(lit)}(?![\\d.])`).test(scan)
        : new RegExp(`(?<![A-Za-z0-9_-])${escapeRe(lit)}(?![A-Za-z0-9_-])`).test(scan)
      if (lit && found) residue.push(`${rel}: identity literal "${lit}" survived tokenization`)
    }
    files.set(packedDotfile(rel), Buffer.from(out, 'utf8'))
  }
  // The docs copy of each shared page is GENERATED in the adopter's tree by
  // sync; the template still has to ship it, because the template's own nav is
  // checked for dead links. Rendered from the same source, then tokenized.
  for (const page of sharedPages(ROOT)) {
    files.set(`docs/${page.name}.md`, Buffer.from(tokenize(docsProjection(page, site), `docs/${page.name}.md`), 'utf8'))
  }

  if (residue.length) {
    console.error('template: FAIL (identity residue - add the missing token to TOKENS)')
    for (const r of residue) console.error('  ' + r)
    process.exit(1)
  }

  // Hand-kept placeholder separation guard. The shell's own brand art is
  // excluded (see EXCLUDE_ART) and the dogfood's landing is hand-kept (see
  // HANDKEPT); the template ships NEUTRAL placeholders instead. If a rebuild
  // ever made a hand-kept file byte-identical to the dogfood's, the placeholder
  // was clobbered by the shell's own content and every stamped site would ship
  // coreforge's brand or its marketing copy. Fail at cause, naming the file.
  const artLeak = []
  for (const rel of HANDKEPT) {
    const tpl = join(OUT, rel)
    const dog = join(ROOT, rel)
    if (existsSync(tpl) && existsSync(dog) && readFileSync(tpl).equals(readFileSync(dog))) {
      artLeak.push(`${rel} is byte-identical to the dogfood's - the placeholder was clobbered by the shell's own content`)
    }
  }
  if (artLeak.length) {
    console.error('template: FAIL (placeholder leak - a hand-kept placeholder must differ from the dogfood\'s)')
    for (const r of artLeak) console.error('  ' + r)
    process.exit(1)
  }
  return files
}

const check = process.argv.includes('--check')
const files = build()
let drifted = 0

if (!check) {
  mkdirSync(OUT, { recursive: true })
}

// In write mode, clear everything the generator owns (a stale tool-owned file
// must go), but leave the hand-kept placeholder art in place - the generator
// never produces it, so it must never be pruned as stale.
if (!check && existsSync(OUT)) {
  const have = []
  walkAll(OUT, '', have)
  for (const rel of have) {
    if (HANDKEPT.has(rel) || files.has(rel)) continue
    rmSync(join(OUT, rel), { force: true })
  }
}

for (const [rel, buf] of files) {
  const abs = join(OUT, rel)
  const prev = existsSync(abs) ? readFileSync(abs) : null
  if (prev && prev.equals(buf)) continue
  if (check) {
    console.error(`template: templates/site/${rel} has DRIFTED from the tree - run \`npm run template\``)
    drifted++
  } else {
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, buf)
  }
}

// A stale extra file (one the tree no longer has) is drift too. Hand-kept
// placeholder art is not the generator's to own, so it is never stale.
if (check) {
  const want = new Set(files.keys())
  const have = []
  if (existsSync(OUT)) walkAll(OUT, '', have)
  for (const rel of have) {
    if (HANDKEPT.has(rel)) continue
    if (!want.has(rel)) {
      console.error(`template: templates/site/${rel} is stale (not in the tree) - run \`npm run template\``)
      drifted++
    }
  }
}

if (check && drifted) {
  console.error(`template:check: FAIL (${drifted} drifted file(s))`)
  process.exit(1)
}
console.log(check
  ? `template:check: PASS (${files.size} file(s) current)`
  : `template: PASS (wrote ${files.size} file(s) to templates/site/)`)
