'use strict'

// The `needs:` contract (issue #200): a shell-owned entry point imports
// site-owned seams, `update` may never write them, and a tree stamped before a
// seam existed converges and then fails to build. The update must name them,
// and --write-needs must seed them - with routes.jsx drafted from the site's
// own route list, never from the template's demo pages.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const {
  mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')
const TEMPLATE = join(REPO_ROOT, 'templates', 'site')

const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })

const SEAMS = [
  'web/src/pages.css',
  'web/src/pages/layout.jsx',
  'web/src/pages/nav.js',
  'web/src/pages/routes.jsx',
  'web/src/pages/seo.js',
  'web/src/pages/shell.jsx',
]

// A stamped site with the 1.5 seams removed - what a 1.1.x adopter looks like
// after `coreforge update` converged.
function preSeamSite() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-needs-'))
  writeFileSync(join(dir, 'site.json'), JSON.stringify({
    name: 'needssite', url: 'https://needssite.example', repo: 'https://github.com/example/needssite',
  }))
  const created = cli(['create', dir])
  assert.equal(created.status, 0, created.stdout + created.stderr)
  for (const rel of SEAMS) rmSync(join(dir, rel))
  return dir
}

test('the seams are derived from the shell template, not hand-listed', async () => {
  const { shellSeams } = await import('../lib/needs.mjs')
  const seams = shellSeams(TEMPLATE)
  const rels = seams.map((s) => s.rel)
  for (const rel of SEAMS) assert.ok(rels.includes(rel), `${rel} is not reported as a seam`)
  // A seam names the shell file that imports it, which is the half a vite
  // stack trace gives last.
  const routes = seams.find((s) => s.rel === 'web/src/pages/routes.jsx')
  assert.deepEqual(routes.importedBy, ['web/src/AppLayout.jsx'])
  const seo = seams.find((s) => s.rel === 'web/src/pages/seo.js')
  assert.deepEqual(seo.importedBy, ['web/ssr.config.js'])
  // A shell file is never a need, and import.meta.env is not an import.
  assert.ok(!rels.includes('web/src/AppLayout.jsx'))
  assert.ok(!rels.some((rel) => rel.includes('import.meta')))
})

test('a tree without the seams reports them, and --check fails on them', () => {
  const dir = preSeamSite()
  const r = cli(['update', '--check', dir])
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.match(r.stdout, /^needs: /m)
  for (const rel of SEAMS) assert.ok(r.stdout.includes(rel), `${rel} missing from the needs: line`)
  assert.match(r.stdout, /web\/src\/pages\/routes\.jsx \(imported by web\/src\/AppLayout\.jsx\)/)
  assert.match(r.stdout, /--write-needs/)
})

test('--write-needs seeds every seam and drafts routes.jsx from the site', () => {
  const dir = preSeamSite()
  // A page and a route the template does not have: the draft must follow the
  // site, not the shell's demo registry.
  writeFileSync(join(dir, 'web/src/pages/About.jsx'), 'export default function About() { return null }\n')
  const cfg = join(dir, 'site.config.js')
  const text = readFileSync(cfg, 'utf8')
  writeFileSync(cfg, text.replace(
    "  routes: [\n",
    "  routes: [\n    { path: '/about', priority: '0.5', changefreq: 'monthly', meta: { title: 'About', description: 'About this site and why it exists, in one sentence that clears the snippet limit.' } },\n",
  ))
  const r = cli(['update', '--write-needs', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  for (const rel of SEAMS) assert.ok(existsSync(join(dir, rel)), `${rel} was not seeded`)
  const routes = readFileSync(join(dir, 'web/src/pages/routes.jsx'), 'utf8')
  assert.match(routes, /import About from '\.\/About\.jsx'/)
  assert.match(routes, /\{ path: '\/about', element: <About \/> \}/)
  assert.match(routes, /\{ path: '\/', element: <Home \/> \}/)
  // The site has no /kit page? it does (the template ships Kit) - but the
  // draft is the site's list, so a route the config does not name is absent.
  assert.ok(!routes.includes("path: '/nowhere'"))
  // Seeded is reported, and a second update has nothing left to seed.
  assert.match(r.stdout, /seeded: /)
  const again = cli(['update', '--check', dir])
  assert.ok(!/^needs: /m.test(again.stdout), again.stdout)
})

test('--write-needs refuses to run with --check', () => {
  const dir = preSeamSite()
  const r = cli(['update', '--check', '--write-needs', dir])
  assert.equal(r.status, 2, r.stdout + r.stderr)
  assert.match(r.stderr, /cannot be combined/)
})

test('a site-owned file the site does not have is never written into the receipt', () => {
  const dir = preSeamSite()
  const r = cli(['update', dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const stamp = JSON.parse(readFileSync(join(dir, '.coreforge/stamp.json'), 'utf8'))
  for (const rel of SEAMS) {
    assert.ok(!(rel in stamp.files), `the receipt claims ${rel} the site does not have`)
  }
  // The shell files are receipted as usual.
  assert.ok('web/src/AppLayout.jsx' in stamp.files)
})
