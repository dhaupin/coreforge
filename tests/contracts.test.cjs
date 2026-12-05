'use strict'

// R0 - the 1.2.0 shell-contract design. These tests are expected to FAIL on
// 1.1.8: they pin the shapes the 1.2.0 rounds implement. The test is the design.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const has = (rel) => fs.existsSync(path.join(ROOT, rel))

test('R0 pages-out: AppLayout renders the site route table, not the marketing pages', () => {
  const layout = read('web/src/AppLayout.jsx')
  assert.doesNotMatch(layout, /from '\.\/pages\/Home\.jsx'/, 'the shell must not import the marketing Home')
  assert.doesNotMatch(layout, /from '\.\/pages\/Terms\.jsx'/, 'the shell must not import Terms')
  assert.doesNotMatch(layout, /from '\.\/pages\/Privacy\.jsx'/, 'the shell must not import Privacy')
  assert.match(read('web/src/pages/routes.jsx'), /Home/, 'the profile supplies the Home page')
})

test('R0 theme pack: the theme is a site-owned pack, not the shell palette', () => {
  assert.match(read('site.config.js'), /theme:\s*\{[\s\S]*pack:/, 'site.config.theme.pack must exist')
  assert.ok(has('lib/theme-pack.mjs'), 'a theme-pack resolver must exist')
  assert.ok(has('lib/gates/check-theme-pack.cjs'), 'theme:check must exist')
  assert.doesNotMatch(read('web/src/styles.css'), /--paper:\s*#/, 'the shell styles must not hardcode the palette')
})

test('R0 mount: the shell is path-agnostic', () => {
  assert.match(read('site.config.js'), /mount:\s*\{[\s\S]*path:/, 'site.config.mount must exist')
  assert.match(read('web/vite.config.js'), /base:/, 'vite must take the mount base')
  assert.ok(has('lib/gates/check-mount.cjs'), 'mount:check must exist')
  assert.doesNotMatch(read('web/src/components/Nav.jsx'), /src="\/icon\.svg"/, 'the nav mark must read the base')
})

test('R0 build lifecycle: the site engine runs inside coreforge', () => {
  assert.match(read('site.config.js'), /build:\s*\{[\s\S]*prebuild:/, 'site.config.build.prebuild must exist')
  assert.ok(has('lib/build.mjs'), 'a build orchestrator must exist')
  assert.match(read('lib/build.mjs'), /prebuild/, 'the build must run the site prebuild')
})

test('R0 build lifecycle: an adopter build runs the lifecycle, not the raw web build', () => {
  const adopter = JSON.parse(read('templates/adopter/package.json'))
  assert.equal(adopter.scripts.build, 'coreforge build', 'the adopter build must call the shell')
  assert.equal(adopter.scripts['build:web'], 'npm run build --prefix web', 'the lifecycle needs its web leg')
  assert.equal(
    JSON.parse(read('package.json')).scripts['build:web'],
    adopter.scripts['build:web'],
    'the dogfood and the adopter must agree on the web-leg name',
  )
  assert.match(read('lib/build.mjs'), /npm run build:web/, 'the lifecycle execs the shared web leg')
})

test('R0 route table: routes.jsx and site.config.routes agree', () => {
  assert.ok(has('lib/gates/check-routes.cjs'), 'route:check must exist')
})

test('R0 docs surface: docs are a config surface, not a directory convention', () => {
  assert.match(read('site.config.js'), /docs:\s*\{[\s\S]*enabled:/, 'site.config.docs.enabled must exist')
  assert.match(read('lib/sync.mjs'), /docs\.enabled/, 'sync must honor docs on/off')
})
