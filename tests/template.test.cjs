'use strict'

// Behavior tests for lib/template.mjs - the copy source `coreforge create`
// stamps (Phase 1 of labs/prd-flowforge.md).
//
// The template is GENERATED from the live dogfood tree, so the two contracts
// are: it is current (no drift), and it carries no identity literal of the
// dogfood's brand (the token pass cannot leak). Both run against the real
// generator - no mocks.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawnSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const os = require('node:os')

const ROOT = path.join(__dirname, '..')
const TEMPLATE = path.join(ROOT, 'lib', 'template.mjs')
const OUT = path.join(ROOT, 'templates', 'site')

// A leg that proves the GENERATOR writes into a throwaway dir, never the tree
// under test: the write leg used to regenerate templates/site/ in place, so a
// drifted template failed once and then reported PASS for every later run.
function generatedInto(dest) {
  execFileSync(process.execPath, [TEMPLATE, '--out', dest], { cwd: ROOT, stdio: 'pipe' })
  return dest
}
const tmpOut = () => generatedInto(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-template-')))

function run(args = []) {
  try {
    const out = execFileSync('node', [TEMPLATE, ...args], { encoding: 'utf8' })
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

test('template:check passes on the live tree (templates/site is current)', () => {
  const r = run(['--check'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /template:check: PASS/)
})

test('a stamped tree links only to files it has, and the family owner is not the display author', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-stamp-'))
  try {
    fs.writeFileSync(path.join(dir, 'site.json'), JSON.stringify({
      name: 'linkforge',
      url: 'https://linkforge.example',
      repo: 'https://github.com/example/linkforge',
      docsHost: 'https://linkforge.example',
      docsBaseurl: '',
      author: 'Link Forge Contributors',
    }))
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)

    const md = []
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue
        const full = path.join(d, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.name.endsWith('.md')) md.push(full)
      }
    }
    walk(dir)

    const rel = (f) => path.relative(dir, f)
    const dead = []
    for (const file of md) {
      for (const m of fs.readFileSync(file, 'utf8').matchAll(/\]\((\.{1,2}\/[^)#\s]*)\)/g)) {
        if (!fs.existsSync(path.resolve(path.dirname(file), m[1]))) dead.push(`${rel(file)} -> ${m[1]}`)
      }
    }
    assert.deepEqual(dead, [], 'a stamped tree must not link to a file it does not have')

    // A Liquid destination is not a URL: `{{ '/x/' | relative_url }}` carries
    // spaces by design (issue #309), so it is masked before the space test that
    // exists for a display author landing inside a link.
    const spaced = md.filter((f) => /\]\([^)\s]*\s[^)]*\)/.test(
      fs.readFileSync(f, 'utf8').replace(/\{\{\s*'[^']*'\s*\|\s*relative_url\s*\}\}/g, 'LIQUID')
    )).map(rel)
    assert.deepEqual(spaced, [], 'a link destination cannot carry the display author - the family owner is its own token')

    const leftover = md.filter((f) => /__(AUTHOR|FAMILY_OWNER|LANE_REPO|COREFORGE_CLI|SITE_VERSION|DESCRIPTION|KEYWORDS)__/.test(fs.readFileSync(f, 'utf8'))).map(rel)
    assert.deepEqual(leftover, [], 'create fills every token it writes')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('the template ships the shell (web + docs + the identity file)', () => {
  for (const rel of [
    'site.config.js', 'web/package.json', 'web/index.html', 'docs/_layouts/default.html',
    'web/src/pages/routes.jsx', 'web/src/pages/shell.jsx', 'web/src/pages/nav.js',
    'web/src/pages/seo.js', 'web/src/pages.css', 'web/head.html',
  ]) {
    assert.ok(fs.existsSync(path.join(OUT, rel)), `templates/site/${rel} must exist`)
  }
})

test('the template ships the per-repo CI plumbing (the docs caller + staging sync)', () => {
  for (const rel of ['.github/workflows/docs-deploy.yml', '.github/workflows/staging-ff-sync.yml']) {
    assert.ok(fs.existsSync(path.join(OUT, rel)), `templates/site/${rel} must exist`)
  }
  // The docs lane itself is NOT stamped: it is one canonical reusable workflow
  // in dhaupin/freestruct, and the stamped docs-deploy.yml is a thin caller of
  // it. Shipping a fork here is the drift the consolidation removed.
  assert.ok(!fs.existsSync(path.join(OUT, '.github/workflows/docs-build.yml')),
    'templates/site must not ship a forked docs lane - the caller points at dhaupin/freestruct')
})

test('the template excludes the tool-coupled workflows (release + the dogfood test battery)', () => {
  for (const rel of ['.github/workflows/publish.yml', '.github/workflows/test.yml']) {
    assert.ok(!fs.existsSync(path.join(OUT, rel)),
      `templates/site/${rel} is coupled to the coreforge package/tool path - not a stamped artifact`)
  }
})

test('the adopter lanes carry the family tool slots (packstruct + the arm-gated crashtest)', () => {
  const ADOPTER = path.join(ROOT, 'templates', 'adopter')
  const test = fs.readFileSync(path.join(ADOPTER, '.github', 'workflows', 'test.yml'), 'utf8')
  // packstruct is wired through coreforge's own wrapper verb; crashtest is
  // arm-gated on the config (an unconfigured `crashtest run` is a hard exit 2,
  // never a pass - the family forbids theater).
  assert.match(test, /npm run lint:packs/, 'the adopter battery must run the packstruct lane')
  assert.equal(JSON.parse(fs.readFileSync(path.join(ADOPTER, 'package.json'), 'utf8')).devDependencies.packstruct, '1.2.0',
    'the adopter manifest must declare packstruct, exactly - the lane has no install step to fall back on')
  assert.doesNotMatch(test, /npm install --no-save[^\n]*packstruct/, 'the adopter battery installs packstruct ad hoc again')
  assert.match(test, /hashFiles\('crashtest\.config\.js'\)/, 'the crashtest lane must arm-gate on the config')
  // The release ladder installs the tool in EVERY job that calls it (the
  // release job calls `coreforge release-notes`), so a lockless adopter is not
  // left with a missing CLI.
  const pub = fs.readFileSync(path.join(ADOPTER, '.github', 'workflows', 'publish.yml'), 'utf8')
  const installs = (pub.match(/npm (?:ci|install)[^\n]*--no-(?:fund|audit)/g) || []).length
  assert.ok(installs >= 3, `every publish job that calls coreforge must install it (found ${installs} install steps)`)
  assert.doesNotMatch(pub, /nothing to install at the root/,
    'a lockless adopter still needs the coreforge tool installed - the no-op branch is wrong here')
})

test('the template ships the packs slot (README + gitignore + public/.gitkeep)', () => {
  for (const rel of ['packs/README.md', 'packs/gitignore.txt', 'packs/public/.gitkeep']) {
    assert.ok(fs.existsSync(path.join(OUT, rel)), `templates/site/${rel} must exist`)
  }
})

test('the adopter packs README scopes the shell pack list to the shell tree', () => {
  const readme = fs.readFileSync(path.join(OUT, 'packs', 'README.md'), 'utf8')
  assert.match(readme, /A tree's `packs\/public\/` is its own/, 'the adopter slot is described as the adopter\'s')
  assert.match(readme, /while an adopter's carries that site's packs/, 'the shell pack list is scoped away from the adopter')
  assert.match(readme, /`create --preset <name>`/, 'the stamp command does not name a shell-only preset')
})

test('the template ships a .gitignore (packed under a plain name)', () => {
  assert.ok(fs.existsSync(path.join(OUT, 'gitignore.txt')), 'templates/site/gitignore.txt must exist')
})

test('the template .gitignore ignores the in-tree Jekyll + pagefind products (issue #48)', () => {
  // `npm run docs` builds IN-TREE, so Jekyll + pagefind drop products beside
  // the source. The template must ignore them or every adopter rediscovers the
  // untracked-noise trap (gamestruct had to add these by hand).
  const text = fs.readFileSync(path.join(OUT, 'gitignore.txt'), 'utf8')
  for (const line of ['docs/.jekyll-cache/', 'docs/.jekyll-metadata', 'docs/pagefind/', 'docs/pagefind*']) {
    assert.ok(text.includes(line), `templates/site/gitignore.txt must ignore ${line}`)
  }
  // And the dogfood's own .gitignore must carry them too (same law, both trees).
  const root = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
  for (const line of ['docs/.jekyll-cache/', 'docs/.jekyll-metadata', 'docs/pagefind/']) {
    assert.ok(root.includes(line), `the root .gitignore must ignore ${line}`)
  }
})

test('the stamped docs caller triggers on site.config.js, not the dogfood sync path (issue #49)', () => {
  // An identity-only edit to site.config.js is a real docs change (the docs
  // identity is derived from it), so the caller's `paths` must list it. The
  // dogfood's sync entrypoint (lib/sync.mjs) is NOT an adopter file - an
  // adopter syncs with the `coreforge sync` CLI - so it must not leak in.
  const caller = fs.readFileSync(path.join(OUT, '.github', 'workflows', 'docs-deploy.yml'), 'utf8')
  assert.match(caller, /paths: \[[^\]]*'site\.config\.js'/, 'the stamped caller must trigger on site.config.js')
  assert.doesNotMatch(caller, /lib\/sync\.mjs/, 'the dogfood sync path must not ship in the stamped caller')
})

test('the stamped battery carries the arm-gated eyestruct leg (issue #35)', () => {
  // eyestruct 1.0.0+ ships `eyestruct gate` (browserless, read-only), so the
  // slot is wired - arm-gated on labs/.eyes/manifest.yml so an unseeded site
  // stays parked instead of fake-red. The dogfood battery carries the same row.
  const adopter = fs.readFileSync(path.join(ROOT, 'templates', 'adopter', '.github', 'workflows', 'test.yml'), 'utf8')
  assert.match(adopter, /eyestruct@1\.5\.0/, 'the adopter battery must pin eyestruct exactly')
  assert.match(adopter, /hashFiles\('labs\/\.eyes\/manifest\.yml'\)/, 'the eyestruct leg must arm-gate on the manifest')
  assert.match(adopter, /eyestruct\.js gate/, 'the adopter battery must run the eyestruct gate')
  // The dogfood has a canon (labs/.eyes/ landed 2026-12-05), so its row is
  // awake: no arm-gate, and the pin names the version that cut the canon.
  const own = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8')
  assert.match(own, /eyestruct@1\.5\.0/, 'the dogfood battery must pin the canon-cutting eyestruct')
  assert.match(own, /eyestruct\.js gate/, 'the dogfood battery must run the eyestruct gate')
  assert.doesNotMatch(own, /hashFiles\('labs\/\.eyes\/manifest\.yml'\)/, 'the dogfood gate must not stay arm-gated once the canon exists')
})

test('the stamped battery audits the shipped tree (poststruct)', () => {
  // The pin is a declared devDependency, not a --no-save install: `npm ci` is
  // the install, so a hand-run gets the version CI does. The lane still runs
  // the audit, which is what proves the declared version is the one that ran.
  const ADOPTER = path.join(ROOT, 'templates', 'adopter')
  const adopter = fs.readFileSync(path.join(ADOPTER, '.github', 'workflows', 'test.yml'), 'utf8')
  const adopterPkg = JSON.parse(fs.readFileSync(path.join(ADOPTER, 'package.json'), 'utf8'))
  assert.equal(adopterPkg.devDependencies.poststruct, '1.7.0', 'the adopter manifest must declare poststruct, exactly')
  // The audit rides the tree gate (`coreforge check` -> SHIPPED), which arms the
  // prose pack from a throwaway cwd. The lane must not write a poststruct
  // config: the gate would then hand poststruct the same pack twice
  // (T009-CORE-XBV7G).
  assert.match(adopter, /npx --no-install coreforge check/, 'the adopter battery must run the tree gate (it carries the shipped-tree audit)')
  assert.doesNotMatch(adopter, /> poststruct\.config\.json/, 'the adopter battery writes a poststruct config the SHIPPED gate then duplicates')
  assert.doesNotMatch(adopter, /npm install --no-save[^\n]*poststruct/, 'the adopter battery installs poststruct ad hoc again')
  const own = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8')
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies.poststruct, '1.7.0',
    'the dogfood manifest must declare poststruct, exactly')
  assert.match(own, /check-shipped\.cjs/, 'the dogfood runs the audit through the gate wrapper')
  assert.doesNotMatch(own, /npm install --no-save[^\n]*poststruct/, 'the dogfood battery installs poststruct ad hoc again')
})

test('the shell declares the tools its own battery runs (a clean npm ci can verify)', () => {
  // The gap this closes: packstruct was installed with --no-save inside the
  // lane only, so `npm run verify` on a fresh `npm ci` died on
  // PACKSTRUCT_MISSING and read as a red tree. A tool the battery cannot run
  // without is a declaration, and an EXACT one - a range floats.
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  for (const tool of ['packstruct', 'poststruct']) {
    assert.ok(pkg.devDependencies[tool], `${tool} must be a devDependency - the battery cannot install it ad hoc and be hand-runnable`)
    assert.match(pkg.devDependencies[tool], /^\d+\.\d+\.\d+/, `${tool} must be an exact pin, not a range`)
  }
  const lane = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'test.yml'), 'utf8')
  assert.doesNotMatch(lane, /npm install --no-save[^\n]*packstruct/, 'the shell battery installs packstruct ad hoc again')
})

test('the template ships NEUTRAL placeholder art, never the shell\'s own brand', () => {
  // The leak: binary art cannot be tokenized, so a plain copy shipped
  // coreforge's mark (and its brand/logo.jpg master) into every stamped site.
  // The generator excludes the shell's art; the template carries a neutral
  // placeholder instead. This fixture fails if a rebuild re-leaks it.
  assert.ok(!fs.existsSync(path.join(OUT, 'web', 'public', 'brand', 'logo.jpg')),
    'the shell brand master must not ship in the template')
  for (const rel of ['web/public/icon.svg', 'web/public/icon-512.png', 'web/public/og-image.png', 'web/scripts/brand-mark.json']) {
    const tpl = path.join(OUT, rel)
    const dog = path.join(ROOT, rel)
    assert.ok(fs.existsSync(tpl), `templates/site/${rel} must exist (the placeholder)`)
    if (fs.existsSync(dog)) {
      assert.ok(!fs.readFileSync(tpl).equals(fs.readFileSync(dog)),
        `templates/site/${rel} must NOT be byte-identical to the dogfood's brand art`)
    }
  }
})

test('the template placeholder separation guard bites (a clobbered placeholder fails)', () => {
  // House law: a new law ships with a fixture that breaks it. Simulate the
  // leak by overwriting a placeholder with the dogfood's bytes, then prove
  // `template:check` refuses it; restore the placeholder afterward. Cover both
  // classes: the binary art and the landing page.
  // Plant the leak in a GENERATED COPY, never in the tree: the battery runs
  // test files in parallel, and a temp file written inside templates/site/ is
  // visible to a concurrent `create` - which picked one up as a page and died
  // on ENOENT. A throwaway copy cannot race anyone.
  const dir = tmpOut()
  try {
    for (const rel of ['web/public/icon-512.png', 'web/src/pages/Home.jsx']) {
      const tpl = path.join(dir, rel)
      const dog = path.join(ROOT, rel)
      if (!fs.existsSync(dog) || !fs.existsSync(tpl)) continue // no dogfood file to clobber with
      const keep = fs.readFileSync(tpl)
      try {
        fs.writeFileSync(tpl, fs.readFileSync(dog))
        const r = run(['--check', '--out', dir])
        assert.equal(r.code, 1, `a clobbered placeholder (${rel}) must fail template:check`)
        assert.match(r.out, /placeholder leak/)
      } finally {
        fs.writeFileSync(tpl, keep)
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('the template landing is a NEUTRAL placeholder, never the dogfood\'s marketing', () => {
  // The dogfood landing is coreforge's own pitch (who it is for, why it is
  // needed, the CLI verbs). Shipping it would hand every adopter a site that
  // sells coreforge, so the template keeps a neutral placeholder instead. This
  // fixture fails if a rebuild leaks the dogfood's landing copy.
  const tpl = fs.readFileSync(path.join(OUT, 'web', 'src', 'pages', 'Home.jsx'), 'utf8')
  for (const phrase of ['Who it is for', 'Why it is needed', 'It is not a one-site idea']) {
    assert.ok(!tpl.includes(phrase), `the template landing must not carry the dogfood's "${phrase}" section`)
  }
  // And the dogfood's own landing must NOT be byte-identical (it is a different file).
  const dog = fs.readFileSync(path.join(ROOT, 'web', 'src', 'pages', 'Home.jsx'), 'utf8')
  assert.notEqual(tpl, dog, 'the template landing must differ from the dogfood\'s')
})

test('the template carries no identity literal of the dogfood brand (only tokens)', async () => {
  const site = (await import(pathToFileURL(path.join(ROOT, 'site.config.js')).href)).default
  const literals = [site.name, site.author, site.docs.url, site.url]
  const hits = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) { walk(p); continue }
      if (/\.(png|jpe?g|ico|woff2?|ttf|otf|gif|webp|avif|pdf)$/i.test(e.name)) continue
      // docs/shell-cli.md is copied VERBATIM: it is prose about the
      // `coreforge` tool (the command an adopter runs), whose name is also this
      // repo's dogfood brand. The command must not be renamed, so this one file
      // legitimately carries the word.
      if (path.relative(OUT, p) === path.join('docs', 'shell-cli.md')) continue
      const text = fs.readFileSync(p, 'utf8')
      const scan = text
        .replace(/  apps: \[[\s\S]*?\n  \],/, '')
        .replace(/^apps:\n(?:  - .*\n|    .*\n)*/m, '')
      // The generator never splits an identifier (a token has to be a whole
      // word or path), so the scan must not either: `coreforge-ledger` is the
      // shell's pack name, not a leaked brand.
      for (const lit of literals) {
        if (!lit) continue
        const re = new RegExp(`(?<![A-Za-z0-9_-])${lit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_-])`)
        if (re.test(scan)) hits.push(`${path.relative(OUT, p)}: "${lit}"`)
      }
    }
  }
  walk(OUT)
  assert.deepEqual(hits, [], `template carries dogfood identity:\n${hits.join('\n')}`)
})

// The pack namespace carries the shell's name, so the token pass must not split
// it: the first version shipped `packs/public__DOCS_BASEURL__-ledger` and
// `--theme __NAME__-ledger` into every stamped docs page - a path that exists
// nowhere, in the page that says where the pack lives.
test('the token pass never splits an identifier (the pack namespace survives)', () => {
  const theme = fs.readFileSync(path.join(OUT, 'docs', 'theme.md'), 'utf8')
  assert.match(theme, /packs\/public\/coreforge-ledger\//, 'the pack directory must survive verbatim')
  assert.match(theme, /--theme coreforge-ledger/, 'the pack name must survive verbatim')
  assert.doesNotMatch(theme, /__DOCS_BASEURL__-ledger/, 'the baseurl token split the pack directory')
  assert.doesNotMatch(theme, /__NAME__-ledger/, 'the name token split the pack name')
})

test('the template carries the token vocabulary (so `create` has something to stamp)', () => {
  const text = fs.readFileSync(path.join(OUT, 'site.config.js'), 'utf8')
  assert.match(text, /__NAME__/, 'site.config.js must carry __NAME__')
})

test('template is deterministic: a rebuild leaves the bytes identical', () => {
  const before = {}
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) { walk(p); continue }
      before[path.relative(OUT, p)] = fs.readFileSync(p).toString('base64')
    }
  }
  walk(OUT)
  const r = run()
  assert.equal(r.code, 0, r.out)
  for (const [rel, b64] of Object.entries(before)) {
    assert.equal(fs.readFileSync(path.join(OUT, rel)).toString('base64'), b64, `${rel} changed on rebuild`)
  }
})

test('the theme fill tokens resolve from the site config', async () => {
  const { siteFromConfig, fill } = await import(pathToFileURL(path.join(ROOT, 'lib', 'scaffold.mjs')).href)
  const site = siteFromConfig({
    name: 'x', url: 'https://x.test', repo: 'o/x',
    theme: { themeKey: 'k1', schemeKey: 'k2', defaultMode: 'dark', defaultScheme: 'jade' },
  }, '1.1.6', '1.0.0')
  const out = fill('__SCHEME_KEY__ __THEME_KEY__ __DEFAULT_SCHEME__ __DEFAULT_MODE__', site)
  assert.equal(out, 'k2 k1 jade dark')
})

test('the template loads the generated boot instead of carrying the theme tokens', () => {
  const html = fs.readFileSync(path.join(OUT, 'web/index.html'), 'utf8')
  assert.match(html, /theme-boot\.js/)
  for (const tok of ['__SCHEME_KEY__', '__THEME_KEY__', '__DEFAULT_SCHEME__', '__DEFAULT_MODE__']) {
    assert.doesNotMatch(html, new RegExp(tok))
  }
  const cfg = fs.readFileSync(path.join(OUT, 'site.config.js'), 'utf8')
  assert.match(cfg, /__SCHEME_KEY__/)
  assert.match(cfg, /__DEFAULT_SCHEME__/)
})

// The token pass replaced the shell's version by blind substring split, so at
// 1.4.1 the WCAG criterion "1.4.13" in the template's own prose became
// `__SITE_VERSION__3` - a stamped site would ship a corrupted accessibility
// citation. A version is a number, not a prefix; this pins both halves.
test('a version-shaped number inside prose is not tokenized', () => {
  const out = tmpOut()
  const theme = fs.readFileSync(path.join(out, 'docs', 'theme.md'), 'utf8')
  const tooltip = fs.readFileSync(path.join(out, 'web', 'src', 'components', 'Tooltip.jsx'), 'utf8')
  assert.match(theme, /WCAG 1\.4\.13/, 'the criterion number must survive the token pass')
  assert.match(tooltip, /WCAG 1\.4\.13/)
  assert.doesNotMatch(theme + tooltip, /__SITE_VERSION__\d/, 'a version token never eats the tail of a longer number')
})

test('the site config prose never becomes the site version token', () => {
    // The token pass replaces the shell's own version string wherever it appears,
    // so a comment naming another engine's full version becomes `__SITE_VERSION__`
    // the day the shell reaches that number - 1.6.0 shipped 'Since freestruct
    // __SITE_VERSION__' in every stamped config. The version a site carries lives
    // in web/package.json; site.config.js must never hold the token.
    const out = fs.readFileSync(path.join(ROOT, 'templates/site/site.config.js'), 'utf8')
    assert.doesNotMatch(out, /__SITE_VERSION__/, 'site.config.js carries the site-version token - prose in it named the shell version')
})

test('a docs page ships the site version token, never the shell\'s number', () => {
  // The version pass only matches the shell's CURRENT version, so a docs page
  // written at 1.8.0 shipped `version: 1.8.0` in every stamp cut after the shell
  // moved on - a stamped site advertising a version it does not have, in a field
  // the site owns. The frontmatter field is structural now.
  const dir = path.join(ROOT, 'templates/site/docs')
  const pages = fs.readdirSync(dir).filter((f) => f.endsWith('.md'))
  assert.ok(pages.length > 0, 'the template ships docs pages')
  for (const page of pages) {
    const text = fs.readFileSync(path.join(dir, page), 'utf8')
    const m = /^---\n[\s\S]*?\n---/.exec(text)
    assert.ok(m, `${page} carries frontmatter`)
    const version = m[0].match(/^version:(.*)$/m)
    if (!version) continue
    assert.match(version[1], /__SITE_VERSION__/, `${page} frontmatter version is the site's token, not a literal`)
    assert.doesNotMatch(version[1], /\d+\.\d+/, `${page} frontmatter version carries no literal number`)
  }
})

test('a dependency pin is not the site version (the 1.7.0 collision)', () => {
  // The shell pins prestruct at 1.7.0 and the shell IS 1.7.0, so the blind
  // version pass rewrote the pin to __SITE_VERSION__ and every stamp would
  // have pinned its engine to its own version - a number that is not on npm.
  const dog = require('../web/package.json')
  const tpl = require('../templates/site/web/package.json')
  assert.equal(tpl.devDependencies.prestruct, dog.devDependencies.prestruct)
  assert.match(tpl.devDependencies.prestruct, /^\d+\.\d+\.\d+$/, 'the engine pin stays a real version')
  assert.equal(tpl.version, '__SITE_VERSION__', 'the package version is still the site\'s')
})

test('the template walk skips an atomic-write temp file', async () => {
  const { templateFiles } = await import('../lib/scaffold.mjs')
  const dir = tmpOut()
  try {
    const page = path.join(dir, 'web', 'src', 'pages', 'Home.jsx')
    fs.writeFileSync(page, 'a page')
    fs.writeFileSync(`${page}.plant-4242`, 'half a write')
    const files = templateFiles(dir, path.join(ROOT, 'templates', 'adopter'))
    assert.ok(files.includes('web/src/pages/Home.jsx'), 'the real page is still listed')
    assert.ok(!files.some((f) => f.includes('.plant-')), 'a temp artifact is never a template file')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// The dogfood's name is also the TOOL's name, so the blind name pass rewrote
// every command a stamped site must run: `npx coreforge create` shipped as
// `npx acme create`, a command that does not exist, in the page that tells a
// new site how to run it. The tool's spellings are the shell's; only the site's
// name is the site's.
test('the template names the tool, not the site, in commands', () => {
  const read = (rel) => fs.readFileSync(path.join(OUT, rel), 'utf8')
  const how = read('docs/how.md')
  assert.match(how, /npx __COREFORGE_CLI__ create/, 'the CLI keeps its own name in a command')
  assert.doesNotMatch(how, /npx __NAME__ /, 'the site name is not a command')
  assert.match(read('docs/index.md'), /^title: __NAME__ docs$/m, 'the site keeps its own name')
  assert.match(read('web/src/components/markdown.js'), /`__COREFORGE_CLI__ sync`/, 'a generated header names the tool')
  const apps = read('docs/apps.md')
  assert.match(apps, /__COREFORGE_CLI__ app add/, 'the app verbs keep the tool name')
  assert.doesNotMatch(apps, /__NAME__ app/, 'the site name is not an app command')
  assert.match(apps, /__COREFORGE_CLI__\.provider@1/, 'the provider contract keeps the tool namespace')
  assert.doesNotMatch(apps, /__NAME__\.(?:provider|providers|plan|recipe)/, 'the site name is not a contract token')
  assert.match(read('docs/what.md'), /bin\/__COREFORGE_CLI__\.mjs/, 'the installed tool path keeps the tool name')

  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-cli-name-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    const stamped = (rel) => fs.readFileSync(path.join(dir, rel), 'utf8')
    assert.match(stamped('docs/how.md'), /npx coreforge create \.\/my-site/, 'a stamped site is told to run coreforge')
    assert.match(stamped('docs/index.md'), /The docs for acme\./, 'and the docs are its own')
    assert.match(stamped('web/src/themes/active.css'), /GENERATED by coreforge sync/, 'generated headers name the tool')
    assert.match(stamped('docs/apps.md'), /coreforge app add/, 'a stamped site is told to run coreforge app')
    assert.match(stamped('docs/apps.md'), /coreforge\.provider@1/, 'a stamped site keeps the provider contract')
    assert.doesNotMatch(stamped('docs/apps.md'), /acme app|acme\.provider/, 'the adopter name never becomes the CLI or contract')
    assert.match(stamped('docs/what.md'), /bin\/coreforge\.mjs/, 'a stamped site points at the installed tool, not bin/acme.mjs')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// The template writes the identity inside quoted literals (`name: '__NAME__'`,
// `title: '__NAME__ docs'`), so a value has to be escaped for that syntax. A
// site called Bob's Tools stamped `name: 'Bob's Tools'` - a config the next
// import() cannot parse - after 96 files were already on disk.
test('a name that needs escaping stamps a config that parses', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-quote-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', "Bob's Tools", '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    const config = fs.readFileSync(path.join(dir, 'site.config.js'), 'utf8')
    assert.match(config, /^ {2}name: 'Bob\\'s Tools',$/m, 'the apostrophe is escaped inside the literal')
    const site = require(path.join(dir, 'site.config.js')).default
    assert.equal(site.name, "Bob's Tools", 'and the value round-trips exactly')
    assert.equal(site.wordmark.accent + site.wordmark.rest, "Bob's Tools", 'the wordmark spells the same name')
    assert.match(config, /^ \* Named site\.config\.js, not Bob's Tools\.config\.js/m, 'a comment keeps the plain value')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

test('a backslash in the name survives the literal too', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-slash-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'A\\B', '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    assert.equal(require(path.join(dir, 'site.config.js')).default.name, 'A\\B')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

test('a name with a line break is refused before anything is written', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-line-'))
  const dir = path.join(base, 'site')
  try {
    let failed = null
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
        '--name', 'Line\nBreak', '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    } catch (e) {
      failed = String((e.stdout || '') + (e.stderr || ''))
    }
    assert.ok(failed, 'create must refuse the answers')
    assert.match(failed, /name must be a single line/)
    assert.equal(fs.existsSync(dir), false, 'and stamp nothing - sync would refuse the config it wrote')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

// A frontmatter value is YAML: `title: Acme: Tools docs` is a mapping, not a
// string, and the docs lane failed at build time - far from the answer that
// caused it. The fill quotes the frontmatter value, and leaves prose alone.
test('a name YAML would misread is quoted in the docs frontmatter', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-yaml-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'Acme: Tools', '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    const page = fs.readFileSync(path.join(dir, 'docs/index.md'), 'utf8')
    assert.match(page, /^title: 'Acme: Tools docs'$/m, 'the colon value is a quoted scalar')
    assert.match(page, /^description: 'The docs for Acme: Tools\./m, 'so is a value with a colon-space')
    assert.match(page, /^# Acme: Tools docs$/m, 'the heading keeps the plain name')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

test('a plain name is not quoted (the common stamp stays byte-plain)', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-plain-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'Acme Tools', '--url', 'https://acme.example.com', '--repo', 'acme/acme'], { cwd: ROOT, stdio: 'pipe' })
    assert.match(fs.readFileSync(path.join(dir, 'docs/index.md'), 'utf8'), /^title: Acme Tools docs$/m)
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// `create` is pointed at a directory, and a shell that refuses a bad answer
// names the destination too: a path that is a file used to surface as a raw
// EEXIST stack, and a directory that is already a site used to keep the foreign
// config and then fail inside sync, naming a field the caller never wrote.
test('create refuses a file target and an existing site by name', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-dest-'))
  try {
    const file = path.join(base, 'afile')
    fs.writeFileSync(file, 'x')
    let failed = null
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', file,
        '--name', 'F', '--url', 'https://f.example.com', '--repo', 'a/b'], { cwd: ROOT, stdio: 'pipe' })
    } catch (e) {
      failed = String((e.stdout || '') + (e.stderr || ''))
    }
    assert.match(failed, /is a file, not a directory/)
    assert.doesNotMatch(failed, /at mkdirSync/, 'no raw stack trace')

    const site = path.join(base, 'site')
    fs.mkdirSync(site)
    fs.writeFileSync(path.join(site, 'site.config.js'), "export default { name: 'Mine' }\n")
    let second = null
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', site,
        '--name', 'Other', '--url', 'https://o.example.com', '--repo', 'a/b'], { cwd: ROOT, stdio: 'pipe' })
    } catch (e) {
      second = String((e.stdout || '') + (e.stderr || ''))
    }
    assert.match(second, /already has a site\.config\.js/)
    assert.match(fs.readFileSync(path.join(site, 'site.config.js'), 'utf8'), /Mine/, 'the existing config is untouched')
  } finally {
    fs.rmSync(base, { recursive: true, force: true })
  }
})

// A flag the parser does not know was dropped in silence: `--docs-baseurl`
// stamped the fallback baseurl and said nothing.
test('create refuses an unknown flag and names the near miss', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-flag-')), 'site')
  let failed = null
  try {
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
        '--name', 'F', '--url', 'https://f.example.com', '--repo', 'a/b', '--docs-baseurl', '/sub'], { cwd: ROOT, stdio: 'pipe' })
    } catch (e) {
      failed = String((e.stdout || '') + (e.stderr || ''))
    }
    assert.match(failed, /unknown flag: --docs-baseurl/)
    assert.match(failed, /did you mean --docsBaseurl\?/)
    assert.equal(fs.existsSync(dir), false, 'and stamps nothing')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// Every accepted answer set must stamp a tree that passes the shell's own
// check. A pipe in the name landed in the page heading (`# A|B Labs docs`) and
// the docs style gate refused it as a swallowed table cell, so `create`
// produced a red tree from a legitimate name.
test('a name with a pipe stamps a heading the style gate accepts', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-pipe-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'A|B Labs', '--url', 'https://ab.example.com', '--repo', 'ab/ab'], { cwd: ROOT, stdio: 'pipe' })
    assert.match(fs.readFileSync(path.join(dir, 'docs', 'index.md'), 'utf8'), /^# A\\\|B Labs docs$/m,
      'the pipe is escaped, so the heading renders it and stays a heading')
    assert.equal(require(path.join(dir, 'site.config.js')).default.name, 'A|B Labs')
    const style = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'gates', 'check-docs-style.cjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(style.status, 0, style.stdout + style.stderr)
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// --docsUrl alone names the whole mount. The three docs answers are derived
// apart unless the url is read for its origin and its path, and the result was
// a config whose url said one host and whose host+baseurl said another.
test('--docsUrl alone derives the host and the baseurl from it', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-docsurl-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'Doc Site', '--url', 'https://doc.example.com', '--repo', 'acme/doc',
      '--docsUrl', 'https://docs.example.com/x/'], { cwd: ROOT, stdio: 'pipe' })
    const docs = require(path.join(dir, 'site.config.js')).default.docs
    assert.equal(docs.host, 'https://docs.example.com')
    assert.equal(docs.baseurl, '/x')
    assert.equal(docs.url, 'https://docs.example.com/x')
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// A refused create must leave nothing behind, and every refusal must name the
// file or the flag. These four did neither.
test('a bad site.json is named, and stamps nothing', () => {
  const cases = [
    ['{not json\n', /site\.json is not valid JSON/],
    ['[]\n', /must hold one JSON object/],
    ['{"name": 42, "url": "https://x.example.com", "repo": "a/b"}\n', /name must be a string, got number/],
  ]
  for (const [body, want] of cases) {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-answers-')), 'site')
    try {
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'site.json'), body)
      const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir], { encoding: 'utf8' })
      assert.equal(r.status, 1, r.stdout + r.stderr)
      assert.match(r.stderr, want)
      assert.doesNotMatch(r.stderr, /at .*\.mjs:/, 'no stack trace')
      assert.equal(fs.existsSync(path.join(dir, 'site.config.js')), false, 'nothing was stamped')
    } finally {
      fs.rmSync(path.dirname(dir), { recursive: true, force: true })
    }
  }
})

test('an uncurated --publishes is refused before anything is written', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-publishes-'))
  const dir = path.join(parent, 'site')
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'Pub Co', '--url', 'https://pub.example.com', '--repo', 'a/b', '--publishes', 'npm,rubygems'], { encoding: 'utf8' })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /rubygems: no connector/)
    assert.equal(fs.existsSync(dir), false, 'a refused create leaves no tree at all')
  } finally {
    fs.rmSync(parent, { recursive: true, force: true })
  }
})

test('--version must be semver, and a leading v is stripped', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-version-'))
  try {
    const bad = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', path.join(parent, 'bad'),
      '--name', 'V Co', '--url', 'https://v.example.com', '--repo', 'a/b', '--version', '2.1'], { encoding: 'utf8' })
    assert.equal(bad.status, 1, bad.stdout + bad.stderr)
    assert.match(bad.stderr, /version must be semver \(X\.Y\.Z\), got "2\.1"/)

    const good = path.join(parent, 'good')
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', good,
      '--name', 'V Co', '--url', 'https://v.example.com', '--repo', 'a/b', '--version', 'v2.1.0'], { cwd: ROOT, stdio: 'pipe' })
    assert.equal(JSON.parse(fs.readFileSync(path.join(good, 'package.json'), 'utf8')).version, '2.1.0')
  } finally {
    fs.rmSync(parent, { recursive: true, force: true })
  }
})

// poststruct grades the baked description at 70-165 chars. A 200-char name
// pushed the derived sentence to 282 and the stamped tree failed its own meta
// gate; a supplied description outside the window is refused instead.
test('a long name still derives a description the meta gate accepts', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-longname-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'L'.repeat(200), '--url', 'https://l.example.com', '--repo', 'a/b'], { cwd: ROOT, stdio: 'pipe' })
    const site = require(path.join(dir, 'site.config.js')).default
    assert.ok(site.description.length >= 70 && site.description.length <= 165, `description is ${site.description.length} chars`)
    const meta = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'gates', 'check-meta.cjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(meta.status, 0, meta.stdout + meta.stderr)
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// Two destinations is a guess, and the guess dropped one: `--root` won and the
// positional path was never written.
test('create refuses two destinations by name', () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-two-'))
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', path.join(parent, 'a'),
      '--name', 'Two Co', '--url', 'https://two.example.com', '--repo', 'a/b', '--root', path.join(parent, 'b')], { encoding: 'utf8' })
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /two destinations/)
    assert.equal(fs.existsSync(path.join(parent, 'a')), false)
    assert.equal(fs.existsSync(path.join(parent, 'b')), false)
  } finally {
    fs.rmSync(parent, { recursive: true, force: true })
  }
})

// A root that is not a site reached the ESM importer, which reported a Node
// internal (`Cannot find module ... imported from lib/root.cjs`) - it named the
// tool, not the tree.
test('a root with no site.config.js is named by every verb that reads one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-nosite-'))
  try {
    const sync = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'sync.mjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(sync.status, 1)
    assert.match(sync.stderr, /no site\.config\.js at/)
    assert.doesNotMatch(sync.stderr, /Cannot find module|ERR_MODULE_NOT_FOUND/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// A docs-only tree keeps one file from web/ (the apps-menu sheet), so the layout
// kit is absent by design. The gate threw "layout kit not found" and failed a
// tree `create --docs-only` had just stamped - doctor passed it only because the
// layout leg is tier 3 (behind --all).
test('a docs-only tree passes the layout gate it has no web half for', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-docsonly-')), 'site')
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir,
      '--name', 'Docs Only', '--url', 'https://docsonly.example.com', '--repo', 'a/b', '--docs-only'], { cwd: ROOT, stdio: 'pipe' })
    assert.equal(fs.existsSync(path.join(dir, 'web', 'src', 'pages', 'layout.jsx')), false, 'no web half, as designed')
    const layout = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'gates', 'check-layout.cjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(layout.status, 0, layout.stdout + layout.stderr)
    assert.match(layout.stdout, /LAYOUT: PASS \(docs-only site/)
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true })
  }
})

// Issue #317: a stamp that moves its docs to a new mount was red on prose it
// never wrote. `docs/index.md` is a HAND-KEPT starter (the generator never
// rewrites it), so a link baked from the stamp-time baseurl stays behind when
// the site moves. Two halves: the starter links through Jekyll's resolver, and
// the projection of a shared page does too - so a mount move is a config edit,
// not a hunt through generated pages.
test('a stamped tree that moves its docs to a root mount is green after sync', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-move-'))
  try {
    const cfgPath = path.join(dir, 'site.config.js')
    fs.writeFileSync(path.join(dir, 'site.json'), JSON.stringify({
      name: 'moveforge',
      url: 'https://moveforge.example',
      repo: 'https://github.com/example/moveforge',
      docsHost: 'https://docs.example',
      docsBaseurl: '/moveforge',
    }))
    const created = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'create', dir], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)
    const starter = fs.readFileSync(path.join(dir, 'docs', 'index.md'), 'utf8')
    assert.match(starter, /\]\(\{\{ '\/shell-cli\/' \| relative_url \}\}\)/, 'the starter links through the resolver')
    assert.doesNotMatch(starter, /\/moveforge\//, 'the stamp bakes no mount into a link')

    const moved = fs.readFileSync(cfgPath, 'utf8').replace(/(\n\s+docs:\s*\{[\s\S]*?\n\s+\})/, (block) => block
      .replace(/url:\s*'[^']*'/, "url: 'https://docs.example'")
      .replace(/baseurl:\s*'[^']*'/, "baseurl: ''"))
    fs.writeFileSync(cfgPath, moved)

    const synced = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'sync.mjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(synced.status, 0, synced.stdout + synced.stderr)

    const links = spawnSync(process.execPath, [path.join(ROOT, 'lib', 'gates', 'check-docs-links.cjs'), '--root', dir], { encoding: 'utf8' })
    assert.equal(links.status, 0, links.stdout + links.stderr)
    assert.match(links.stdout, /DOCS LINKS: PASS/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('no template docs page bakes a baseurl into a link', () => {
  const baked = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name)
      if (e.isDirectory()) walk(full)
      else if (e.name.endsWith('.md') && /\]\(__DOCS_BASEURL__/.test(fs.readFileSync(full, 'utf8'))) {
        baked.push(path.relative(ROOT, full))
      }
    }
  }
  walk(path.join(OUT, 'docs'))
  assert.deepEqual(baked, [], 'a template never carries a project name in a URL')
})

test('the template never rewrites the coreforge namespace into the adopter name', () => {
  const text = fs.readFileSync(path.join(ROOT, 'templates', 'site', 'docs', 'apps.md'), 'utf8')
  assert.match(text, /__COREFORGE_CLI__:islands/)
  assert.doesNotMatch(text, /__NAME__:islands/)
  assert.match(text, /__COREFORGE_CLI__:\*/)
})
