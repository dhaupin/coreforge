'use strict'

// The content-site extension: the site-owned hooks that let an adopter add
// routes, nav, layout extras, SEO, page styles, and head markup without
// forking the shell.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const has = (rel) => fs.existsSync(path.join(ROOT, rel))

test('the extension points exist in the dogfood and the template', () => {
  for (const rel of [
    'web/src/pages/routes.jsx',
    'web/src/pages/shell.jsx',
    'web/src/pages/nav.js',
    'web/src/pages/seo.js',
    'web/src/pages.css',
    'web/head.html',
  ]) {
    assert.ok(has(rel), `${rel} must exist`)
    assert.ok(has(`templates/site/${rel}`), `templates/site/${rel} must exist`)
  }
})

test('the shell wires the site hooks into the layout, nav, footer, entry, vite, and ssr', () => {
  const layout = read('web/src/AppLayout.jsx')
  assert.match(layout, /from '\.\/pages\/routes\.jsx'/)
  assert.match(layout, /from '\.\/pages\/shell\.jsx'/)
  assert.match(layout, /siteRoutes\.map/)
  assert.match(layout, /<ShellBefore \/>/)
  assert.match(layout, /<ShellAfter \/>/)

  const navItems = read('web/src/components/navItems.js')
  assert.match(navItems, /from '\.\.\/pages\/nav\.js'/)
  assert.match(navItems, /SIDEBAR_SECTIONS/)

  const nav = read('web/src/components/Nav.jsx')
  assert.match(nav, /SIDEBAR_SECTIONS\.map/)
  assert.match(nav, /FOOTER_EXTRAS\.filter/)

  const footer = read('web/src/components/Footer.jsx')
  assert.match(footer, /site\.footerNote/)
  assert.match(footer, /FOOTER_EXTRAS\.map/)
  assert.match(footer, /site\.copyright \|\| site\.maker \|\| site\.org/)
  assert.match(footer, /site\.docs\?\.url/)

  assert.match(read('web/src/main.jsx'), /import '\.\/pages\.css'/)
  assert.match(read('web/vite.config.js'), /head\.html/)
  assert.match(read('web/vite.config.js'), /transformIndexHtml/)
  assert.match(read('web/ssr.config.js'), /from '\.\/src\/pages\/seo\.js'/)
  assert.match(read('web/ssr.config.js'), /seoRoutes/)
  assert.match(read('web/ssr.config.js'), /routes: seoRoutes\.length \? seoRoutes : site\.routes/)
})

test('the extension points are site-owned, so update never overwrites them', async () => {
  const { ownership } = await import(pathToFileURL(path.join(ROOT, 'lib', 'ownership.mjs')).href)
  for (const rel of [
    'web/src/pages/routes.jsx',
    'web/src/pages/shell.jsx',
    'web/src/pages/nav.js',
    'web/src/pages/seo.js',
    'web/src/pages.css',
    'web/head.html',
    'web/src/data/lexicon.js',
    'web/src/fonts.css',
    'web/src/consent.js',
    'web/src/components/ConsentBanner.jsx',
    'web/functions/api/health.js',
    'web/scripts/og.mjs',
    'web/public/latest.xml',
  ]) assert.equal(ownership(rel), 'site', `${rel} must be site-owned`)
  assert.equal(ownership('web/src/components/Nav.jsx'), 'shell')
  assert.equal(ownership('web/src/styles.css'), 'shell')
  assert.equal(ownership('web/src/AppLayout.jsx'), 'shell')
})

test('the template extension points ship the default pages and empty hooks', () => {
  assert.match(read('templates/site/web/src/pages/routes.jsx'), /Home/)
  assert.match(read('templates/site/web/src/pages/routes.jsx'), /Terms/)
  assert.match(read('templates/site/web/src/pages/routes.jsx'), /Privacy/)
  assert.match(read('templates/site/web/src/pages/nav.js'), /export const extraNav = \[\]/)
  assert.match(read('templates/site/web/src/pages/seo.js'), /export const seo = \{\}/)
  assert.match(read('templates/site/web/src/pages/shell.jsx'), /ShellBefore/)
  assert.match(read('templates/site/web/head.html'), /head\.html/)
  assert.match(read('templates/site/web/src/pages.css'), /pages\.css/)
})
