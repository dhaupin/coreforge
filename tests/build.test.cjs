'use strict'

// tests/build.test.cjs - `coreforge build` runs the shell's own gates from an
// installed package. The adopter root has no lib/; the gates live beside the
// build orchestrator in node_modules/coreforge/lib.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const BUILD = join(ROOT, 'lib', 'build.mjs')

const PAGE = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Fixture page for the build gate</title>
<meta name="description" content="A fixture page with a description long enough for the shipped-tree audit to accept it without a warning." />
<link rel="canonical" href="https://example.com/" />
<meta property="og:title" content="Fixture page for the build gate" />
<meta property="og:description" content="A fixture page with a description long enough for the shipped-tree audit to accept it without a warning." />
<meta property="og:type" content="website" />
<meta property="og:url" content="https://example.com/" />
<meta property="og:site_name" content="Fixture" />
<meta property="og:locale" content="en_US" />
<meta property="og:image" content="https://example.com/og.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="Fixture social card" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="Fixture page for the build gate" />
<meta name="twitter:description" content="A fixture page with a description long enough for the shipped-tree audit to accept it without a warning." />
<meta name="twitter:image" content="https://example.com/og.png" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Fixture","url":"https://example.com/"}</script>
</head>
<body><a class="skip-link" href="#main">Skip to content</a><main id="main"><h1>Fixture page</h1></main></body></html>
`

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-build-'))
  mkdirSync(join(root, 'web', 'dist'), { recursive: true })
  writeFileSync(join(root, 'web', 'dist', 'index.html'), PAGE)
  writeFileSync(join(root, 'web', 'dist', 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n')
  writeFileSync(join(root, 'web', 'dist', 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-12-12</lastmod></url></urlset>\n')
  writeFileSync(join(root, 'site.config.js'), 'export default { build: {}, performance: {} }\n')
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'fixture',
    private: true,
    scripts: { 'build:web': 'node -e "process.stdout.write(\'web build\\n\')"' },
  }, null, 2) + '\n')
  return root
}

test('build runs the gates beside the installed package, not from the adopter root', () => {
  const root = fixture()
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.equal(res.status, 0, out)
  assert.match(out, /HEAD: PASS/)
  assert.match(out, /SHIPPED: PASS/)
  assert.doesNotMatch(out, /Cannot find module/)
})

// A failing leg already names the cause; the wrapper's job is to say which leg
// and stop. execSync throws, so the frames used to be the last thing a reader
// saw, with the gate's message scrolled off the top of a CI log.
test('a failing leg ends in a named FAIL, not a stack trace', () => {
  const root = fixture()
  writeFileSync(join(root, 'web', 'dist', 'index.html'), '<!doctype html><html lang="en"><head></head><body><h1>no title</h1></body></html>\n')
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.equal(res.status, 1, out)
  assert.match(out, /^build: FAIL \(node ".*gates\/check-[a-z-]+\.cjs" --root ".*"\)/m)
  assert.doesNotMatch(out, /\n\s+at /, 'the failure must not end in stack frames')
})

// The root used to be interpolated into a shell string (`node "…" --root
// "<root>"`), so a site checked out under a path with a space, a quote or a `$`
// either failed the quote or had the shell expand the path before node saw it.
// The gates now take the root as an argv element.
test('a site root holding a quote, a space and a $ builds: the root is an argv, not shell text', () => {
  const parent = mkdtempSync(join(tmpdir(), 'coreforge-build-path-'))
  const root = join(parent, "it's a $site")
  mkdirSync(join(root, 'web', 'dist'), { recursive: true })
  writeFileSync(join(root, 'web', 'dist', 'index.html'), PAGE)
  writeFileSync(join(root, 'web', 'dist', 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n')
  writeFileSync(join(root, 'web', 'dist', 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-12-12</lastmod></url></urlset>\n')
  writeFileSync(join(root, 'site.config.js'), 'export default { build: {}, performance: {} }\n')
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'fixture',
    private: true,
    scripts: { 'build:web': 'node -e "process.stdout.write(\'web build\\n\')"' },
  }, null, 2) + '\n')
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  rmSync(parent, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.equal(res.status, 0, out)
  assert.match(out, /HEAD: PASS/)
})

// A generated asset that reads the built tree - a service worker bundled after
// Vite has copied public/ into dist/ - cannot run in prebuild: the build that
// produces what it reads has not run yet, and a prebuild write into dist/ is
// overwritten by the copy that follows it.
test('build.postbuild runs after the web build and before the audits', () => {
  const root = fixture()
  mkdirSync(join(root, 'scripts'), { recursive: true })
  writeFileSync(join(root, 'scripts', 'sw.mjs'), "import { writeFileSync } from 'node:fs'\nwriteFileSync('web/dist/sw.js', 'self.addEventListener(\"install\", () => {})\\n')\n")
  writeFileSync(join(root, 'site.config.js'), "export default { build: { postbuild: ['node scripts/sw.mjs'] }, performance: {} }\n")
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  const out = `${res.stdout}${res.stderr}`
  const web = out.indexOf('build: npm run build:web')
  const post = out.indexOf('build: node scripts/sw.mjs')
  const head = out.indexOf('build: node "')
  assert.equal(res.status, 0, out)
  assert.ok(web !== -1 && post > web, 'postbuild runs after build:web')
  assert.ok(head > post, 'postbuild runs before the audits')
  assert.ok(existsSync(join(root, 'web', 'dist', 'sw.js')), 'the postbuild wrote its asset')
  rmSync(root, { recursive: true, force: true })
})

test('a failing postbuild is a named FAIL with its command and its status', () => {
  const root = fixture()
  writeFileSync(join(root, 'site.config.js'), "export default { build: { postbuild: ['node -e \"process.exit(3)\"'] }, performance: {} }\n")
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.equal(res.status, 3, out)
  assert.match(out, /^build: FAIL \(node -e "process\.exit\(3\)"\)$/m)
})

// `postbuild: 'node x.mjs'` (a string, not a list) used to iterate its own
// characters and run `n`, `o`, `d`... reporting the first missing binary.
test('a hook that is not a list of commands is refused by name, not iterated', () => {
  const root = fixture()
  writeFileSync(join(root, 'site.config.js'), "export default { build: { postbuild: 'node scripts/sw.mjs' }, performance: {} }\n")
  const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  const out = `${res.stdout}${res.stderr}`
  assert.equal(res.status, 1, out)
  assert.match(out, /build: FAIL \(site\.config\.js build\.postbuild must be an array of command strings\)/)
  assert.doesNotMatch(out, /build: npm run build:web/, 'the refusal happens before any leg runs')
})
