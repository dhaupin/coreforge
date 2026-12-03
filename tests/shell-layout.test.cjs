const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')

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
