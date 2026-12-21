const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.join(__dirname, '..')

const navs = ['web/src/components/Nav.jsx', 'templates/site/web/src/components/Nav.jsx'].map((f) => fs.readFileSync(f, 'utf8'))
const docs = ['docs/_layouts/default.html', 'templates/site/docs/_layouts/default.html'].map((f) => fs.readFileSync(f, 'utf8'))

test('the paint-scheme chooser rides the menu drawer, not the header', () => {
  for (const s of navs) {
    assert.ok(s.indexOf('<SchemeSwitch />') > s.indexOf('nav-sidebar-title">Appearance'))
  }
  for (const s of docs) {
    const sidebar = s.indexOf('<aside class="sidebar"')
    const scheme = s.indexOf('id="schemeSwitch"')
    assert.ok(scheme > sidebar && scheme < s.indexOf('</aside>'))
  }
})

const htmls = ['web/index.html', 'templates/site/web/index.html'].map((f) => fs.readFileSync(f, 'utf8'))

test('the wordmark is one flex item and the robots meta opts into large previews', () => {
  for (const s of navs) {
    assert.match(s, /<span className="brand-word">/)
  }
  for (const s of htmls) {
    assert.match(s, /max-image-preview:large/)
  }
  assert.match(fs.readFileSync('DEPLOY.md', 'utf8'), /\| Root directory \| `web` \|/)
})

test('prestruct owns robots.txt and the AEO policy comes from site.config.js', () => {
  assert.match(fs.readFileSync('site.config.js', 'utf8'), /robots:\s*\{\s*aeo:\s*\{\s*aiBots:\s*'allow'\s*\}\s*\}/)
  assert.match(fs.readFileSync('web/ssr.config.js', 'utf8'), /robots:\s*site\.robots/)
  assert.equal(fs.existsSync('web/public/robots.txt'), false, 'the shell must not ship a generated robots.txt')
})

const themeFiles = ['web/src/theme.js', 'templates/site/web/src/theme.js'].map((f) => fs.readFileSync(f, 'utf8'))
const switchFiles = ['web/src/components/SchemeSwitch.jsx', 'templates/site/web/src/components/SchemeSwitch.jsx'].map((f) => fs.readFileSync(f, 'utf8'))

test('the configured theme defaults reach both surfaces', async () => {
  for (const s of themeFiles) {
    assert.match(s, /export const DEFAULT_SCHEME = site\.theme\.defaultScheme/)
    assert.match(s, /export const DEFAULT_MODE = site\.theme\.defaultMode/)
  }
  for (const s of switchFiles) assert.match(s, /useState\(DEFAULT_SCHEME\)/)
  for (const s of docs) {
    assert.match(s, /site\.default_scheme/)
    assert.match(s, /site\.default_mode/)
    assert.match(s, /<html lang="en"\{% if page\.section %\} data-section="\{\{ page\.section \}\}"\{% endif %\} data-theme="\{\{ site\.default_mode \| default: 'light' \}\}" data-scheme="\{\{ site\.default_scheme \| default: 'petrol' \}\}" data-schemes="\{\{ site\.schemes \| join: ' ' \}\}">/)
    assert.match(s, /\{% for scheme in site\.schemes %\}<option value="\{\{ scheme \}\}">/)
    assert.doesNotMatch(s, /<option value="golden">/, 'the docs scheme list is generated, not hardcoded')
  }
  const cfg = fs.readFileSync('docs/_config.yml', 'utf8')
  assert.match(cfg, /^default_scheme: petrol$/m)
  assert.match(cfg, /^default_mode: light$/m)
  const { readThemePack, schemesOf } = await import(path.join(REPO, 'lib', 'theme-pack.mjs'))
  const schemes = ['petrol', ...schemesOf(readThemePack(REPO))].sort()
  assert.match(cfg, new RegExp(`^schemes: \\[${schemes.join(', ')}\\]$`, 'm'))
})

test('the docs title falls back to the site title without an empty pipe', () => {
  for (const s of docs) {
    assert.match(s, /<title>\{% if page\.title %\}\{\{ page\.title \}\} \| \{% endif %\}\{\{ site\.title \}\}<\/title>/)
    assert.doesNotMatch(s, /page\.title \| default: site\.title/)
  }
})

test('the template docs layout drops the adopter-name transcription literal', () => {
  const tpl = fs.readFileSync('templates/site/docs/_layouts/default.html', 'utf8')
  assert.doesNotMatch(tpl, /eyestruct/)
})

test('the web styles keep the launcher left of the burger', () => {
  for (const f of ['web/src/styles.css', 'templates/site/web/src/styles.css']) {
    const css = fs.readFileSync(f, 'utf8')
    const apps = css.match(/\.nav-right \.apps-menu \{ order: (\d+); \}/)
    const burger = css.match(/\.nav-right \.nav-burger \{ order: (\d+); \}/)
    assert.ok(apps && burger, `${f} must carry both explicit orders`)
    assert.ok(Number(apps[1]) < Number(burger[1]), `${f}: the launcher must sort before the burger`)
  }
})

test('the template web bootstrap is the generated boot, not an inline token map', () => {
  const tpl = fs.readFileSync('templates/site/web/index.html', 'utf8')
  assert.match(tpl, /theme-boot\.js/)
  assert.doesNotMatch(tpl, /var\s+paper\s*=\s*\{/, 'the paper map is generated per site by sync')
  assert.doesNotMatch(tpl, /__SCHEME_KEY__|__THEME_KEY__/, 'the boot carries the real keys, generated')
})

