'use strict'

// tests/web-apps.test.cjs - Vant #816: one external mode, several built roots.
//
// Vant has three web surfaces (dashboard, home, relay) under one identity. A
// single `web.root` audited one of them and left the other two outside every
// output gate. `web.apps` is the fleet form: each entry names its own root,
// dist, build script and optional identity/token views; sync fans the identity
// out, build runs each surface, and check grades each dist in turn.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const run = (args) => spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' })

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

const BUILD = `const { mkdirSync, writeFileSync } = require('node:fs')
mkdirSync('dist', { recursive: true })
mkdirSync('dist/assets', { recursive: true })
writeFileSync('dist/index.html', ${JSON.stringify(PAGE)})
writeFileSync('dist/assets/app.js', 'console.log(1)\\n')
writeFileSync('dist/robots.txt', 'User-agent: *\\nAllow: /\\nSitemap: https://example.com/sitemap.xml\\n')
writeFileSync('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-12-12</lastmod></url></urlset>\\n')
`

const APPS = `web: {
    mode: 'external',
    apps: [
      { root: 'web/one', build: 'app:build', identityView: false, tokens: false },
      { root: 'web/two', build: 'app:build', identityView: false, tokens: false },
    ],
  },`

function shell() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-apps-'))
  const created = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
  assert.equal(created.status, 0, created.stderr || created.stdout)
  const cfg = join(dir, 'site.config.js')
  const src = readFileSync(cfg, 'utf8')
  const next = src.replace(/web:\s*\{\s*mode:\s*'shell',?\s*\},?/, APPS)
  assert.notEqual(next, src, 'fixture could not flip web.mode')
  writeFileSync(cfg, next)
  rmSync(join(dir, 'web'), { recursive: true, force: true })
  const navPath = join(dir, 'docs', '_data', 'nav.yml')
  writeFileSync(navPath, readFileSync(navPath, 'utf8').replace(/  - title: (?:Why a shell|What it is|How to adopt)\n    url: \/(?:why|what|how)\/\n/g, ''))
  return dir
}

function app(dir, name) {
  const root = join(dir, 'web', name)
  mkdirSync(join(root, 'src'), { recursive: true })
  mkdirSync(join(root, 'public'), { recursive: true })
  mkdirSync(join(root, 'node_modules'), { recursive: true })
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name, private: true, scripts: { 'app:build': 'node build.cjs' } }, null, 2) + '\n')
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({
    name, lockfileVersion: 3, requires: true,
    packages: { '': { name, scripts: { 'app:build': 'node build.cjs' } } },
  }, null, 2) + '\n')
  writeFileSync(join(root, 'build.cjs'), BUILD)
  writeFileSync(join(root, 'src', 'App.tsx'), 'export default function App() { return null }\n')
}

function fleet({ views = false } = {}) {
  const dir = shell()
  app(dir, 'one')
  app(dir, 'two')
  if (views) {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(
      "{ root: 'web/one', build: 'app:build', identityView: false, tokens: false }",
      "{ root: 'web/one', build: 'app:build', identityView: 'src/lib/site.ts', tokens: 'src/tokens.css' }"))
  }
  return dir
}

test('web.apps cannot be mixed with the single-root fields', () => {
  const dir = fleet()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("mode: 'external',", "mode: 'external',\n    root: 'web',"))
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.root cannot be combined with web\.apps/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('web.apps requires a root and refuses duplicate roots', () => {
  const dir = fleet()
  try {
    const cfg = join(dir, 'site.config.js')
    const original = readFileSync(cfg, 'utf8')
    writeFileSync(cfg, original.replace("{ root: 'web/two', build: 'app:build', identityView: false, tokens: false }", "{ build: 'app:build' }"))
    let r = run([CLI, 'sync', dir])
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps\[1\]\.root is required/)

    writeFileSync(cfg, original.replace("root: 'web/two'", "root: 'web/one'"))
    r = run([CLI, 'sync', dir])
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps\[1\]\.root duplicates another web\.apps root/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('web.apps refuses overlapping roots instead of building one app twice', () => {
  const dir = fleet()
  try {
    const cfg = join(dir, 'site.config.js')
    const original = readFileSync(cfg, 'utf8')
    const nested = original.replace(/apps:\s*\[[\s\S]*?\n    \],/, `apps: [
      { root: 'web', build: 'app:build', identityView: false, tokens: false },
      { root: 'web/one', build: 'app:build', identityView: false, tokens: false },
    ],`)
    assert.notEqual(nested, original, 'fixture could not write overlapping roots')
    writeFileSync(cfg, nested)
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps\[1\]\.root "web\/one" is inside web\.apps\[0\]\.root "web"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The one identity fans out to every app that asks for it. Shared paths are
// deduped; an app that imports no shell view writes neither projection.
test('web.apps refuses a duplicate effective dist and an empty fleet', () => {
  const dir = fleet()
  try {
    const cfg = join(dir, 'site.config.js')
    const original = readFileSync(cfg, 'utf8')
    const duplicate = original.replace(/apps:\s*\[[\s\S]*?\n    \],/, `apps: [
      { root: '.', dist: 'web/one/dist', build: 'app:build', identityView: false, tokens: false },
      { root: 'web/one', build: 'app:build', identityView: false, tokens: false },
    ],`)
    assert.notEqual(duplicate, original, 'fixture could not write the duplicate app dist')
    writeFileSync(cfg, duplicate)
    let r = run([CLI, 'sync', dir])
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps\[1\]\.dist duplicates another web\.apps dist \("web\/one\/dist"\)/)
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps\[1\]\.root "web\/one" is inside web\.apps\[0\]\.root ""/)

    writeFileSync(cfg, original.replace(/apps:\s*\[[\s\S]*?\n    \],/, 'apps: [],'))
    r = run([CLI, 'sync', dir])
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps must be a non-empty array/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('web.apps names a missing app root before sync writes anything', () => {
  const dir = fleet()
  try {
    rmSync(join(dir, 'web', 'two'), { recursive: true, force: true })
    const r = run([CLI, 'sync', dir])
    assert.notEqual(r.status, 0)
    assert.match(`${r.stdout}${r.stderr}`, /web\.apps root "web\/two" does not exist as a directory/)
    assert.equal(existsSync(join(dir, 'web', 'two')), false, 'sync must not invent the app root')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sync writes one identity/token projection per app that asks, and none for the others', () => {
  const dir = fleet({ views: true })
  try {
    const synced = run([CLI, 'sync', dir])
    assert.equal(synced.status, 0, synced.stdout + synced.stderr)
    assert.ok(existsSync(join(dir, 'web/one/src/lib/site.ts')))
    assert.ok(existsSync(join(dir, 'web/one/src/tokens.css')))
    assert.equal(existsSync(join(dir, 'web/two/src/lib/site.ts')), false)
    assert.equal(existsSync(join(dir, 'src/lib/site.config.ts')), false, 'no root projection in fleet mode')

    const checked = run([CLI, 'sync', '--check', dir])
    assert.equal(checked.status, 0, checked.stdout + checked.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('build runs each app and audits each declared dist', () => {
  const dir = fleet()
  try {
    const synced = run([CLI, 'sync', dir])
    assert.equal(synced.status, 0, synced.stdout + synced.stderr)
    const built = run([CLI, 'build', dir, '--verify'])
    const out = built.stdout + built.stderr
    assert.equal(built.status, 0, out)
    for (const name of ['one', 'two']) {
      assert.ok(existsSync(join(dir, 'web', name, 'dist', 'index.html')), `${name} dist`)
      assert.match(out, new RegExp(`build: audit ${name} \\(web/${name}/dist\\)`))
      assert.match(out, new RegExp(`PERF: PASS`))
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('check grades every app dist and both lock pairs, then update leaves both roots alone', () => {
  const dir = fleet()
  try {
    assert.equal(run([CLI, 'sync', dir]).status, 0)
    const built = run([CLI, 'build', dir])
    assert.equal(built.status, 0, built.stdout + built.stderr)

    const checked = run([CLI, 'check', dir])
    const out = checked.stdout + checked.stderr
    assert.equal(checked.status, 0, out)
    assert.match(out, /web apps web\/one -> web\/one\/dist, web\/two -> web\/two\/dist/)
    for (const name of ['one', 'two']) {
      assert.match(out, new RegExp(`head for ${name} \\(web/${name}/dist\\)`))
      assert.match(out, new RegExp(`shipped for ${name} \\(web/${name}/dist\\)`))
      assert.match(out, new RegExp(`graded: web/${name}/package\\.json \\+ web/${name}/package-lock\\.json`))
    }

    const doctor = run([CLI, 'doctor', dir])
    const dout = doctor.stdout + doctor.stderr
    assert.equal(doctor.status, 0, dout)
    assert.match(dout, /doctor: 0 fail\(s\) - PASS/)

    const update = run([CLI, 'update', dir, '--check'])
    const uout = update.stdout + update.stderr
    assert.equal(update.status, 0, uout)
    assert.doesNotMatch(uout, /conflicts:/, uout)
    for (const name of ['one', 'two']) {
      for (const rel of [`web/${name}/src/App.tsx`, `web/${name}/index.html`, `web/${name}/build.cjs`]) {
        assert.ok(!uout.includes(rel), `${rel} must not appear in the update report:\n${uout}`)
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
