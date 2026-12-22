'use strict'

// tests/app-boundary.test.cjs - issue #466: an app adopter's edge half.
//
// The shell stamps a static site, and an app that already has a relay under
// `functions/` and a schema under `migrations/` needs those to be product code:
// untouched by `update`, unaudited by the gates, never prerendered. This file
// locks the boundary in both places it could break - the gate battery that
// reads the tree, and the build audits that read the output.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const BUILD = join(REPO, 'lib', 'build.mjs')
const { ownership } = require('../lib/ownership.mjs')

const run = (args) => spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' })

const HEALTH = 'export const onRequest = () => new Response(JSON.stringify({ ok: true }))\n'
const MIGRATION = 'CREATE TABLE note (id INTEGER PRIMARY KEY, body TEXT);\n'

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-app-boundary-'))
  const r = run([CLI, 'create', '--dir', dir, '--name', 'boundaryprobe', '--url', 'https://boundaryprobe.example.com', '--repo', 'dhaupin/boundaryprobe'])
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`)
  mkdirSync(join(dir, 'functions', 'api'), { recursive: true })
  mkdirSync(join(dir, 'migrations'), { recursive: true })
  writeFileSync(join(dir, 'functions', 'api', 'health.ts'), HEALTH)
  writeFileSync(join(dir, 'migrations', '0001_init.sql'), MIGRATION)
  return dir
}

test('functions/ and migrations/ are site-owned: update never claims them', () => {
  assert.equal(ownership('functions/api/health.ts'), 'site')
  assert.equal(ownership('migrations/0001_init.sql'), 'site')
})

test('the gate battery does not judge the edge half, and leaves it byte-identical', () => {
  const dir = stamp()
  try {
    const r = run([CLI, 'check', '--all', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, `the app tree failed its own gate battery:\n${out}`)
    assert.doesNotMatch(out, /functions\/api|migrations\//, 'no gate may name the product code')
    assert.equal(readFileSync(join(dir, 'functions', 'api', 'health.ts'), 'utf8'), HEALTH)
    assert.equal(readFileSync(join(dir, 'migrations', '0001_init.sql'), 'utf8'), MIGRATION)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// The audits read the shipped output (`web/dist`), never the repo root, which is
// why a functions tree cannot be flagged - but that is a property of where they
// look, so it needs a test that would fail if a gate ever started walking up.
test('build audits the output, not the functions tree, and prerenders no /api route', () => {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-app-build-'))
  mkdirSync(join(root, 'web', 'dist'), { recursive: true })
  mkdirSync(join(root, 'functions', 'api'), { recursive: true })
  mkdirSync(join(root, 'migrations'), { recursive: true })
  writeFileSync(join(root, 'functions', 'api', 'health.ts'), HEALTH)
  writeFileSync(join(root, 'migrations', '0001_init.sql'), MIGRATION)
  writeFileSync(join(root, 'web', 'dist', 'index.html'), `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Boundary fixture</title>
<meta name="description" content="A fixture page with a description long enough for the shipped-tree audit to accept it without a warning." />
<link rel="canonical" href="https://example.com/" />
<meta property="og:title" content="Boundary fixture" />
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
<meta name="twitter:title" content="Boundary fixture" />
<meta name="twitter:description" content="A fixture page with a description long enough for the shipped-tree audit to accept it without a warning." />
<meta name="twitter:image" content="https://example.com/og.png" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Fixture","url":"https://example.com/"}</script>
</head>
<body><a class="skip-link" href="#main">Skip to content</a><main id="main"><h1>Boundary fixture</h1></main></body></html>
`)
  writeFileSync(join(root, 'web', 'dist', 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n')
  writeFileSync(join(root, 'web', 'dist', 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc><lastmod>2026-12-12</lastmod></url></urlset>\n')
  writeFileSync(join(root, 'site.config.js'), 'export default { build: {}, performance: {} }\n')
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'fixture',
    private: true,
    scripts: { 'build:web': 'node -e "process.stdout.write(\'web build\\n\')"' },
  }, null, 2) + '\n')
  try {
    const res = spawnSync(process.execPath, [BUILD, '--root', root], { encoding: 'utf8' })
    const out = `${res.stdout}${res.stderr}`
    assert.equal(res.status, 0, out)
    assert.match(out, /HEAD: PASS/)
    assert.match(out, /SHIPPED: PASS/)
    assert.doesNotMatch(out, /health\.ts|0001_init\.sql/, 'the audits must not read the edge half')
    assert.equal(readFileSync(join(root, 'functions', 'api', 'health.ts'), 'utf8'), HEALTH)
    assert.equal(readFileSync(join(root, 'migrations', '0001_init.sql'), 'utf8'), MIGRATION)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
