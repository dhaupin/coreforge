'use strict'

// The suite launcher's battery: one list authored in site.config.js, rendered
// immediately LEFT of the burger on both surfaces, empty by default in a
// stamped site, and never carrying the dogfood's roster into the template.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')
const read = (rel) => readFileSync(join(REPO_ROOT, rel), 'utf8')

test('the suite launcher is one list, authored once in site.config.js', async () => {
  const site = (await import(pathToFileURL(join(REPO_ROOT, 'site.config.js')).href)).default
  assert.ok(Array.isArray(site.apps), 'site.config.js must carry an apps array')
  assert.ok(site.apps.length >= 10, 'the dogfood launcher carries the suite')
  for (const app of site.apps) {
    assert.ok(app.name && app.url && app.blurb, `every app needs name/url/blurb: ${JSON.stringify(app)}`)
  }
})

test('the web header places the launcher immediately left of the burger', () => {
  const nav = read('web/src/components/Nav.jsx')
  const apps = nav.indexOf('<AppsMenu />')
  const burger = nav.indexOf('className="nav-burger"')
  assert.ok(apps > 0 && burger > apps, 'the AppsMenu must precede the burger in the header DOM')

  const menu = read('web/src/components/AppsMenu.jsx')
  assert.match(menu, /import site from '\.\.\/site\.js'/, 'the menu reads the one identity source')
  assert.match(menu, /site\.apps/)
  assert.match(menu, /if \(!APPS\.length\) return null/, 'an empty list renders nothing')
})

test('the docs header places the launcher immediately left of the hamburger', () => {
  const layout = read('docs/_layouts/default.html')
  const inc = layout.indexOf('{% include apps-menu.html %}')
  const burger = layout.indexOf('class="header-btn hamburger"')
  assert.ok(inc > 0 && burger > inc, 'the include must precede the hamburger in the docs header')
  assert.match(layout, /\.header-right \.apps-menu \{ order: 1; \}/)
  assert.match(layout, /\.header-right \.hamburger \{ order: 2; \}/)

  const include = read('docs/_includes/apps-menu.html')
  assert.match(include, /site\.apps/)
  assert.match(include, /apps-menu__list/)
})

test('sync fans the same list into the docs config', () => {
  const cfg = read('docs/_config.yml')
  assert.match(cfg, /^apps:\n  - name: /m)
})

test('the template ships an empty launcher (the dogfood roster never ships)', () => {
  const tpl = read('templates/site/site.config.js')
  assert.match(tpl, /apps: \[\],/, 'the template must ship an empty apps list')
  assert.doesNotMatch(tpl, /creadev\.org/, 'no family URL may ship in the template')

  assert.ok(existsSync(join(REPO_ROOT, 'templates/site/web/src/components/AppsMenu.jsx')))
  assert.ok(existsSync(join(REPO_ROOT, 'templates/site/docs/_includes/apps-menu.html')))
  assert.match(read('templates/site/web/src/components/Nav.jsx'), /<AppsMenu \/>\s*<button[^>]*className="nav-burger"/)
  assert.match(read('templates/site/docs/_layouts/default.html'), /\{% include apps-menu\.html %\}\s*<button class="header-btn hamburger"/)
})

test('create stamps an empty launcher and an empty docs apps list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-apps-'))
  try {
    writeFileSync(join(dir, 'site.json'), JSON.stringify({
      name: 'acme', url: 'https://acme.example', repo: 'https://github.com/acme/acme',
    }))
    const created = spawnSync(process.execPath, [CLI, 'create', dir], { encoding: 'utf8' })
    assert.equal(created.status, 0, created.stdout + created.stderr)

    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /apps: \[\],/, 'the stamped config must carry an empty list')
    assert.doesNotMatch(cfg, /creadev\.org/, 'the stamped config must not carry the family roster')
    const docs = readFileSync(join(dir, 'docs/_config.yml'), 'utf8')
    assert.match(docs, /^apps: \[\]$/m, 'the stamped docs config must carry an empty list')
    assert.doesNotMatch(docs, /name: Vant/, 'the stamped docs config must not carry the family suite')
    assert.ok(existsSync(join(dir, 'docs/_includes/apps-menu.html')))
    assert.ok(existsSync(join(dir, 'web/src/components/AppsMenu.jsx')))

    const doc = spawnSync(process.execPath, [CLI, 'doctor', dir], { encoding: 'utf8' })
    assert.equal(doc.status, 0, doc.stdout + doc.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
