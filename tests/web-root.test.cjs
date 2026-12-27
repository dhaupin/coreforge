'use strict'

// tests/web-root.test.cjs - issue #477: an external app names its web root.
//
// `web: { mode: 'external' }` (#464) still assumed the app lived under `web/`.
// A root-level app (`src/App.tsx`, `index.html`, `vite.config.ts`,
// `ssr.config.js`, `dist/` beside the identity) should not be moved into `web/`
// to adopt the shell. These tests pin the contract: the configured root, dist,
// build script and identity view, and that the defaults still byte-match a
// pre-477 stamp.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, renameSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const { classify, webRoot, webDist, identityView, themeView, webApps } = require('../lib/ownership.mjs')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const run = (args, cwd = REPO) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })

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

const buildScript = (dist = 'dist') => `const { mkdirSync, writeFileSync } = require('node:fs')
mkdirSync('${dist}', { recursive: true })
mkdirSync('${dist}/assets', { recursive: true })
writeFileSync('${dist}/index.html', ${JSON.stringify(PAGE)})
writeFileSync('${dist}/assets/app.js', 'console.log(1)\\n')
writeFileSync('${dist}/robots.txt', 'User-agent: *\\nAllow: /\\nSitemap: https://example.com/sitemap.xml\\n')
writeFileSync('${dist}/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-12-12</lastmod></url></urlset>\\n')
`

const configFor = ({ dist = 'dist', tokens = null } = {}) => `web: {
    mode: 'external',
    root: '.',
    dist: '${dist}',
    build: 'app:build',
    identityView: 'src/lib/site.config.ts',
${tokens ? `    tokens: '${tokens}',\n` : ''}  },`

function writeFiles(dir, dist = 'dist') {
  mkdirSync(join(dir, 'src', 'lib'), { recursive: true })
  mkdirSync(join(dir, 'src', 'components'), { recursive: true })
  mkdirSync(join(dir, 'functions'), { recursive: true })
  mkdirSync(join(dir, 'migrations'), { recursive: true })
  mkdirSync(join(dir, 'node_modules'), { recursive: true })
  writeFileSync(join(dir, 'src', 'App.tsx'), 'export default function App() { return null }\n')
  writeFileSync(join(dir, 'src', 'AppLayout.tsx'), 'export default function AppLayout() { return null }\n')
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html lang="en"><head><title>App</title></head><body><div id="root"></div></body></html>\n')
  writeFileSync(join(dir, 'vite.config.ts'), 'export default {}\n')
  writeFileSync(join(dir, 'ssr.config.js'), 'export default {}\n')
  writeFileSync(join(dir, 'build.cjs'), buildScript(dist))
}

function rootApp(opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-'))
  const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
  assert.equal(created.status, 0, `create failed: ${created.stderr || created.stdout}`)

  const cfg = join(dir, 'site.config.js')
  const src = readFileSync(cfg, 'utf8')
  const next = src.replace(/web:\s*\{\s*mode:\s*'shell',?\s*\},?/, configFor(opts))
  assert.notEqual(next, src, 'fixture could not flip web.mode')
  writeFileSync(cfg, next)

  const pkgPath = join(dir, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  pkg.scripts['app:build'] = 'node build.cjs'
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')

  // The shell's landing and shared pages are the app's to replace. The app has
  // no shared pages, so its docs nav must not link to the pages they projected.
  rmSync(join(dir, 'web'), { recursive: true, force: true })
  const navPath = join(dir, 'docs', '_data', 'nav.yml')
  writeFileSync(navPath, readFileSync(navPath, 'utf8').replace(/  - title: (?:Why a shell|What it is|How to adopt)\n    url: \/(?:why|what|how)\/\n/g, ''))
  writeFiles(dir, opts.dist)

  const synced = run([CLI, 'sync', dir])
  assert.equal(synced.status, 0, `sync failed: ${synced.stdout}${synced.stderr}`)
  return dir
}

test('defaults are the shell layout: a stamp with no web.root is unchanged', () => {
  for (const site of [{}, { web: { mode: 'shell' } }, { web: { mode: 'external' } }]) {
    assert.equal(webRoot(site), 'web')
    assert.equal(webDist(site), 'web/dist')
    assert.equal(identityView(site), 'web/src/site.config.js')
    assert.equal(themeView(site), 'web/src/themes/active.css')
  }
  const nested = { web: { mode: 'external', root: 'app', dist: 'build-out', identityView: 'lib/site.ts', tokens: 'styles/tokens.css' } }
  assert.equal(webRoot(nested), 'app')
  assert.equal(webDist(nested), 'app/build-out')
  assert.equal(identityView(nested), 'app/lib/site.ts')
  assert.equal(themeView(nested), 'app/styles/tokens.css')
  assert.equal(webRoot({ web: { mode: 'external', root: '.' } }), '')
  assert.equal(webDist({ web: { mode: 'external', root: '.' } }), 'dist')
  const fleet = { web: { mode: 'external', apps: [
    { root: 'web/one' },
    { root: 'app', dist: 'out', identityView: 'lib/site.ts', tokens: false },
  ] } }
  assert.equal(webRoot(fleet), 'web/one')
  assert.equal(webDist(fleet), 'web/one/dist')
  assert.deepEqual(webApps(fleet).map((app) => [app.name, app.root, app.dist, app.identityView, app.tokens]), [
    ['one', 'web/one', 'web/one/dist', 'web/one/src/site.config.js', 'web/one/src/themes/active.css'],
    ['app', 'app', 'app/out', 'app/lib/site.ts', null],
  ])
})

test('the classifier: a root app owns its entry, src/, configs, functions and migrations', () => {
  const site = { web: { mode: 'external', root: '.', identityView: 'src/lib/site.config.ts' } }
  for (const rel of ['index.html', 'vite.config.ts', 'ssr.config.js', 'src/App.tsx', 'src/components/Header.tsx', 'functions/api.ts', 'migrations/001.sql']) {
    assert.equal(classify(rel, site), 'site', rel)
  }
  // the shell still writes the identity and token views the app imports
  assert.equal(classify('src/lib/site.config.ts', site), 'generated')
  assert.equal(classify('src/themes/active.css', site), 'generated')
  // the shell's own surfaces keep their classification
  assert.equal(classify('site.config.js', site), 'site')
  assert.equal(classify('docs/index.md', site), 'site')
  // a nested root owns its own prefix, not the repo root
  const nested = { web: { mode: 'external', root: 'app', identityView: 'lib/site.ts' } }
  assert.equal(classify('app/src/App.tsx', nested), 'site')
  assert.equal(classify('app/index.html', nested), 'site')
  assert.equal(classify('app/lib/site.ts', nested), 'generated')
  assert.notEqual(classify('src/App.tsx', nested), 'site')
})

test('a path field that escapes the tree is refused at the cause', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("identityView: 'src/lib/site.config.ts'", "identityView: '../outside.ts'"))
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /web\.identityView must stay inside the site root/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a web.root outside external mode is refused by name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/web:\s*\{\s*mode:\s*'shell',?\s*\},?/, "web: { mode: 'shell', root: '.' },"))
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /web\.root is only meaningful with web\.mode 'external'/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('both generated views can be switched off for an app that imports none', () => {
  const dir = rootApp()
  try {
    rmSync(join(dir, 'src', 'lib'), { recursive: true, force: true })
    rmSync(join(dir, 'src', 'themes'), { recursive: true, force: true })
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8')
      .replace("identityView: 'src/lib/site.config.ts',", 'identityView: false,\n    tokens: false,'))
    const r = run([CLI, 'sync', dir])
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`)
    assert.equal(existsSync(join(dir, 'src', 'lib', 'site.config.ts')), false)
    assert.equal(existsSync(join(dir, 'src', 'themes', 'active.css')), false)
    const c = run([CLI, 'check', dir])
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`)
    const b = run([CLI, 'build', dir])
    assert.equal(b.status, 0, `${b.stdout}${b.stderr}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sync writes the identity and token at the configured paths, not under web/', () => {
  const dir = rootApp()
  try {
    const view = readFileSync(join(dir, 'src', 'lib', 'site.config.ts'), 'utf8')
    assert.match(view, /appprobe/)
    assert.ok(existsSync(join(dir, 'src', 'themes', 'active.css')))
    assert.equal(existsSync(join(dir, 'web')), false, 'sync must not recreate web/ for a root app')
    const again = run([CLI, 'sync', '--check', dir])
    assert.equal(again.status, 0, `${again.stdout}${again.stderr}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('build runs the named script in the root and audits the configured dist', () => {
  const dir = rootApp()
  try {
    const r = run([CLI, 'build', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, out)
    assert.match(out, /build: npm run app:build/)
    assert.match(out, /HEAD: PASS/)
    assert.match(out, /SHIPPED: PASS/)
    assert.ok(existsSync(join(dir, 'dist', 'index.html')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('check names the external skip and grades the output against the root dist', () => {
  const dir = rootApp()
  try {
    const built = run([CLI, 'build', dir])
    assert.equal(built.status, 0, `${built.stdout}${built.stderr}`)
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, out)
    assert.match(out, /web\.mode is external - the web-source gates are skipped/)
    assert.match(out, /web root ., dist dist/)
    assert.match(out, /HEAD: PASS/)
    assert.match(out, /SHIPPED: PASS/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('update reports no conflict for the root app files or the shell web template', () => {
  const dir = rootApp()
  try {
    const r = run([CLI, 'update', dir, '--check'])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, out)
    assert.doesNotMatch(out, /conflicts:/, out)
    for (const f of ['index.html', 'vite.config.ts', 'ssr.config.js', 'src/App.tsx', 'web/']) {
      assert.ok(!out.includes(f), `${f} must not appear in the update report:\n${out}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a configured dist, build --verify and check grade the same custom output', () => {
  const dir = rootApp({ dist: 'out' })
  try {
    const b = run([CLI, 'build', dir, '--verify'])
    const bout = `${b.stdout}${b.stderr}`
    assert.equal(b.status, 0, bout)
    assert.match(bout, /HEAD: PASS/)
    assert.match(bout, /SHIPPED: PASS/)
    assert.match(bout, /PERF: PASS/)
    assert.ok(existsSync(join(dir, 'out', 'index.html')))
    assert.equal(existsSync(join(dir, 'dist')), false, 'the default dist must not be invented')
    const c = run([CLI, 'check', dir])
    const cout = `${c.stdout}${c.stderr}`
    assert.equal(c.status, 0, cout)
    assert.match(cout, /web root ., dist out/)
    assert.match(cout, /PERF: PASS/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a configured token projection lands at its own path', () => {
  const dir = rootApp({ tokens: 'src/styles/tokens.css' })
  try {
    const css = readFileSync(join(dir, 'src', 'styles', 'tokens.css'), 'utf8')
    assert.match(css, /--paper:/)
    assert.equal(existsSync(join(dir, 'src', 'themes', 'active.css')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('dist must name a directory below the site root', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("dist: 'dist'", "dist: '.'"))
    const r = run([CLI, 'check', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.dist must name a path below the site root, not '\.'/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a web.build with shell operators is refused, not exec\'d', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("build: 'app:build'", "build: 'app:build; echo pwned'"))
    const r = run([CLI, 'check', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.build must be a plain npm script name/)
    // `build` must refuse it too, before npm gets a chance to run it
    const b = run([CLI, 'build', dir])
    assert.notEqual(b.status, 0)
    assert.match(`${b.stdout}${b.stderr}`, /build: FAIL \(site\.config\.js web config is invalid/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('build refuses a web.root that climbs out of the tree', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("root: '.'", "root: '../outside'"))
    const r = run([CLI, 'build', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /build: FAIL \(site\.config\.js web config is invalid/)
    assert.match(out, /web\.root must stay inside the site root/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
test('the two generated views cannot point at one file', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("identityView: 'src/lib/site.config.ts',", "identityView: 'src/./shared-view.css',\n    tokens: 'src/shared-view.css',"))
    const r = run([CLI, 'check', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.identityView and web\.tokens must be different paths/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sync refuses to overwrite a custom view that it did not generate', () => {
  const dir = rootApp()
  try {
    const app = join(dir, 'src', 'App.tsx')
    const before = readFileSync(app, 'utf8')
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("identityView: 'src/lib/site.config.ts'", "identityView: 'src/App.tsx'"))
    const r = run([CLI, 'sync', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /src\/App\.tsx already exists and was not generated by coreforge sync/)
    assert.equal(readFileSync(app, 'utf8'), before, 'the app file must be untouched')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('check --all and doctor stay green on a root app', () => {
  const dir = rootApp()
  try {
    const built = run([CLI, 'build', dir])
    assert.equal(built.status, 0, `${built.stdout}${built.stderr}`)
    const all = run([CLI, 'check', dir, '--all'])
    const aout = `${all.stdout}${all.stderr}`
    assert.equal(all.status, 0, aout)
    assert.doesNotMatch(aout, /LAYOUT: FAIL/)
    const doc = run([CLI, 'doctor', dir])
    const dout = `${doc.stdout}${doc.stderr}`
    assert.equal(doc.status, 0, dout)
    assert.match(dout, /coreforge doctor: 31 gate\(s\) ran/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})


test('a nested root keeps dist, views and build relative to the app', () => {
  const dir = rootApp()
  try {
    const app = join(dir, 'app')
    mkdirSync(app, { recursive: true })
    for (const name of ['src', 'index.html', 'vite.config.ts', 'ssr.config.js', 'build.cjs', 'functions', 'migrations']) {
      renameSync(join(dir, name), join(app, name))
    }
    // a monorepo app carries its own package and install
    writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', private: true, scripts: { 'app:build': 'node build.cjs' } }, null, 2) + '\n')
    writeFileSync(join(app, 'package-lock.json'), JSON.stringify({
      name: 'app', lockfileVersion: 3, requires: true,
      packages: { '': { name: 'app', scripts: { 'app:build': 'node build.cjs' } } },
    }, null, 2) + '\n')
    mkdirSync(join(app, 'node_modules'), { recursive: true })
    // the old default views moved with src/; the nested app chooses new ones
    rmSync(join(app, 'src', 'lib'), { recursive: true, force: true })
    rmSync(join(app, 'src', 'themes'), { recursive: true, force: true })
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8')
      .replace("root: '.'", "root: 'app'")
      .replace("identityView: 'src/lib/site.config.ts'", "identityView: 'lib/site.config.ts'"))
    const synced = run([CLI, 'sync', dir])
    assert.equal(synced.status, 0, `${synced.stdout}${synced.stderr}`)
    assert.ok(existsSync(join(app, 'lib', 'site.config.ts')))
    assert.ok(existsSync(join(app, 'src', 'themes', 'active.css')))
    const built = run([CLI, 'build', dir, '--verify'])
    const bout = `${built.stdout}${built.stderr}`
    assert.equal(built.status, 0, bout)
    assert.ok(existsSync(join(app, 'dist', 'index.html')))
    assert.equal(existsSync(join(dir, 'dist')), false, 'dist is relative to the app root')
    const checked = run([CLI, 'check', dir])
    const cout = `${checked.stdout}${checked.stderr}`
    assert.equal(checked.status, 0, cout)
    assert.match(cout, /web root app, dist app\/dist/)
    assert.match(cout, /HEAD: PASS/)
    assert.match(cout, /SHIPPED: PASS/)
    assert.match(cout, /PERF: PASS/)
    assert.match(cout, /graded: app\/package\.json \+ app\/package-lock\.json/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a missing web.root is refused before sync creates a tree', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("root: '.'", "root: 'app'"))
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.root "app" does not exist as a directory/)
    assert.equal(existsSync(join(dir, 'app')), false, 'sync must not invent the app root')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('build names a missing app root before npm runs', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("root: '.'", "root: 'nope'"))
    const r = run([CLI, 'build', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /build: FAIL \(web root "nope" does not exist as a directory/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the view paths carry the extension their consumer imports', () => {
  const dir = rootApp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("identityView: 'src/lib/site.config.ts',", "identityView: 'src/lib/site.config.json',\n    tokens: 'src/theme.js',"))
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /web\.identityView must name a JavaScript\/TypeScript module/)
    assert.match(out, /web\.tokens must name a \.css file/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The dashboard shape (vant's web/dashboard): a nested app under the shell's
// web/ directory, with its own manifest, functions and public assets, and no
// generated identity/token views. The app owns only its prefix; the sibling
// web/ paths stay the shell's.
test('a dashboard-style app under web/<name> keeps its own manifest and output', () => {
  const dir = rootApp()
  try {
    const app = join(dir, 'web', 'dashboard')
    mkdirSync(app, { recursive: true })
    for (const name of ['src', 'index.html', 'vite.config.ts', 'ssr.config.js', 'build.cjs', 'functions', 'migrations']) {
      renameSync(join(dir, name), join(app, name))
    }
    writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'dashboard', private: true, scripts: { 'app:build': 'node build.cjs' } }, null, 2) + '\n')
    writeFileSync(join(app, 'package-lock.json'), JSON.stringify({
      name: 'dashboard', lockfileVersion: 3, requires: true,
      packages: { '': { name: 'dashboard', scripts: { 'app:build': 'node build.cjs' } } },
    }, null, 2) + '\n')
    mkdirSync(join(app, 'node_modules'), { recursive: true })

    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8')
      .replace("root: '.'", "root: 'web/dashboard'")
      .replace("identityView: 'src/lib/site.config.ts',", 'identityView: false,\n    tokens: false,'))

    const synced = run([CLI, 'sync', dir])
    assert.equal(synced.status, 0, `${synced.stdout}${synced.stderr}`)
    const built = run([CLI, 'build', dir, '--verify'])
    const bout = `${built.stdout}${built.stderr}`
    assert.equal(built.status, 0, bout)
    assert.ok(existsSync(join(app, 'dist', 'index.html')))
    assert.equal(existsSync(join(dir, 'dist')), false, 'dist is relative to web/dashboard')

    const checked = run([CLI, 'check', dir])
    const cout = `${checked.stdout}${checked.stderr}`
    assert.equal(checked.status, 0, cout)
    assert.match(cout, /web root web\/dashboard, dist web\/dashboard\/dist/)
    assert.match(cout, /LOCK: PASS/)
    assert.match(cout, /graded: web\/dashboard\/package\.json \+ web\/dashboard\/package-lock\.json/)

    const update = run([CLI, 'update', dir, '--check'])
    const uout = `${update.stdout}${update.stderr}`
    assert.equal(update.status, 0, uout)
    assert.doesNotMatch(uout, /conflicts:/, uout)
    for (const rel of ['web/dashboard/src/App.tsx', 'web/dashboard/index.html', 'web/dashboard/vite.config.ts', 'web/dashboard/ssr.config.js', 'web/dashboard/functions/', 'web/dashboard/migrations/']) {
      assert.ok(!uout.includes(rel), `${rel} must not appear in the update report:\n${uout}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// An external app rooted at `web` shares its default view path with the shell's
// generated identity. When the app already owns that file, the banner guard is
// the only thing between sync and a silent replacement - the path being the
// default must not bypass it.
test('sync does not replace an app-owned default view path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-default-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("web: {\n    mode: 'shell',\n  },", "web: {\n    mode: 'external',\n    root: 'web',\n  },"))
    const view = join(dir, 'web', 'src', 'site.config.js')
    const own = "export default { name: 'app-owned' }\n"
    writeFileSync(view, own)
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\/src\/site\.config\.js already exists and was not generated by coreforge sync/)
    assert.equal(readFileSync(view, 'utf8'), own, 'the app config must be untouched')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// sync plans every target before it writes one: a custom view collision must
// not leave the identity half rewritten while the theme half is refused.
test('sync refuses a view collision before writing any generated target', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-partial-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8')
      .replace("web: {\n    mode: 'shell',\n  },", "web: {\n    mode: 'external',\n    root: 'web',\n  },")
      .replace("name: 'appprobe'", "name: 'appprobe-renamed'"))
    const identity = join(dir, 'web', 'src', 'site.config.js')
    const before = readFileSync(identity, 'utf8')
    const themes = join(dir, 'web', 'src', 'themes')
    mkdirSync(themes, { recursive: true })
    const owned = 'body { color: black; }\n'
    writeFileSync(join(themes, 'active.css'), owned)
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\/src\/themes\/active\.css already exists and was not generated by coreforge sync/)
    assert.equal(readFileSync(identity, 'utf8'), before, 'the identity view must not be written before the theme collision is known')
    assert.equal(readFileSync(join(themes, 'active.css'), 'utf8'), owned, 'the app theme must be untouched')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// An app-owned identity view must not mask a stale generated theme: sync
// --check still grades the theme after the identity collision, and build reads
// that drift line instead of shipping the old palette.
test('build refuses a stale theme even when the identity view is app-owned', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-theme-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("web: {\n    mode: 'shell',\n  },", "web: {\n    mode: 'external',\n    root: 'web',\n  },"))
    writeFileSync(join(dir, 'web', 'src', 'site.config.js'), "export default { name: 'app-owned' }\n")
    writeFileSync(join(dir, 'web', 'src', 'themes', 'active.css'), '/* GENERATED by coreforge sync from site.config.js theme.pack - edit the pack, not this file. */\nbody { color: old; }\n')
    mkdirSync(join(dir, 'web', 'node_modules'), { recursive: true })
    const r = run([CLI, 'build', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /build: FAIL \(the synced theme is stale \(web\/src\/themes\/active\.css does not match site\.config\.js/)
    assert.doesNotMatch(out, /build: npm run build/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The shared-page contract is not a web-source gate the app replaces: an
// external app that keeps shell shared pages still has a landing half and a
// docs half, so a Liquid token in that source must fail the same gate.
test('an external app still grades its shared pages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-shared-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("web: {\n    mode: 'shell',\n  },", "web: {\n    mode: 'external',\n    root: 'web',\n  },"))
    const shared = join(dir, 'web', 'src', 'shared', 'why.md')
    writeFileSync(shared, readFileSync(shared, 'utf8') + '\n{{ site.name }}\n')
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /coreforge check: shared pages/)
    assert.match(out, /SHARED: FAIL \(/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// `check-apps` reads `site.config.apps`, not a web source file: an external
// app's roster still needs its order graded even though it owns the menu.
test('an external app still grades its app roster order', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-root-apps-'))
  try {
    const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
    assert.equal(created.status, 0, created.stderr || created.stdout)
    const cfg = join(dir, 'site.config.js')
    const config = readFileSync(cfg, 'utf8')
      .replace("web: {\n    mode: 'shell',\n  },", "web: {\n    mode: 'external',\n    root: 'web',\n  },")
      .replace('apps: [],', "apps: [\n    { order: 20, id: 'late', name: 'Late', url: 'https://late.example.com' },\n    { order: 10, id: 'early', name: 'Early', url: 'https://early.example.com' },\n  ],")
    writeFileSync(cfg, config)
    // The app owns the menu at another path; the roster is still the config's.
    rmSync(join(dir, 'web', 'src', 'apps-menu.css'), { force: true })
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /coreforge check: apps/)
    assert.match(out, /APPS: FAIL/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
