'use strict'

// tests/update-config-vocabulary.test.cjs - `update` never resets a site's
// vocabulary (#298 leg 2).
//
// A byte-untouched site.config.js is an older shell's render, and update used
// to replace it wholesale. The render's `nav` and `routes` are the SHELL's
// default vocabulary, while web/src/pages/routes.jsx and nav.js are site-owned
// and are never re-rendered - so a 1.6 tree that never touched its config
// gained `/why /what /how` in the config and failed `ROUTE TABLE` right after a
// clean update, for routes the tree does not serve.
//
// The fixture is a current stamp with the old shape planted into it (three nav
// entries and three route objects removed, the newer `release` key removed) and
// the receipt rewritten to those bytes, which is exactly what a byte-untouched
// older stamp looks like to update.

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const CLI = join(ROOT, 'bin/coreforge.mjs')

const cli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' })
const textHash = (text) => createHash('sha256').update(text).digest('hex')

// A tree stamped at the older shell's default vocabulary, with a receipt that
// says the config is untouched (the shell's own bytes at the time).
function stampedAtOldVocabulary() {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-vocab-')), 'site')
  const created = cli(['create', dir, '--name', 'vocab', '--url', 'https://vocab.example.com', '--repo', 'acme/vocab'])
  assert.equal(created.status, 0, created.stdout + created.stderr)

  const cfgPath = join(dir, 'site.config.js')
  let cfg = readFileSync(cfgPath, 'utf8')
  cfg = cfg.replace(/^ {4}\{ label: '(?:Why|What|How)'.*\n/gm, '')
  const start = cfg.indexOf("    {\n      path: '/why',")
  const end = cfg.indexOf("    {\n      path: '/kit',")
  assert.ok(start !== -1 && end > start, 'the fixture found the shell\'s default routes')
  cfg = cfg.slice(0, start) + cfg.slice(end)
  cfg = cfg.replace(/^ {2}release: \{ publishers: \[\], refuseZero: false \},\n/m, '')
  writeFileSync(cfgPath, cfg)

  // The site-owned router is the same older shape: the shell's pages are the
  // shell's render, but routes.jsx is the tree's and update never writes it.
  const routesPath = join(dir, 'web/src/pages/routes.jsx')
  const routes = readFileSync(routesPath, 'utf8')
    .replace(/^import (?:Why|What|How) from '\.\/(?:Why|What|How)\.jsx'\n/gm, '')
    .replace(/^ {2}\{ path: '\/(?:why|what|how)', element: <(?:Why|What|How) \/> \},\n/gm, '')
  writeFileSync(routesPath, routes)

  const stampPath = join(dir, '.coreforge', 'stamp.json')
  const receipt = JSON.parse(readFileSync(stampPath, 'utf8'))
  receipt.files['site.config.js'] = textHash(cfg)
  writeFileSync(stampPath, JSON.stringify(receipt, null, 2) + '\n')
  return dir
}

test('update keeps the site\'s nav and routes and takes the rest of the render', () => {
  const dir = stampedAtOldVocabulary()
  try {
    const check = cli(['update', '--check', dir], dir)
    assert.equal(check.status, 1, 'a shell change is pending')
    assert.match(check.stdout, /site\.config\.js \(kept the site's nav \+ routes - the shell's default vocabulary differs\)/)

    const updated = cli(['update', dir], dir)
    assert.equal(updated.status, 0, updated.stdout + updated.stderr)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.doesNotMatch(cfg, /path: '\/why'/, 'the shell must not invent a route the tree does not serve')
    assert.doesNotMatch(cfg, /label: 'Why'/, 'the shell must not invent a nav entry the tree does not serve')
    assert.match(cfg, /release: \{ publishers: \[\], refuseZero: false \}/, 'every other shell change still lands')
    assert.doesNotMatch(readFileSync(join(dir, 'web/src/pages/routes.jsx'), 'utf8'), /'\/why'/, 'routes.jsx stays the site\'s')

    // The failure this fixes: the config and the site-owned router disagree.
    const routes = spawnSync(process.execPath, [join(ROOT, 'lib/gates/check-routes.cjs')], { cwd: dir, encoding: 'utf8' })
    assert.equal(routes.status, 0, routes.stdout + routes.stderr)

    // A fixed point: the receipt records the bytes update wrote, so the next run
    // does not re-splice (and cannot flip the vocabulary back).
    const second = cli(['update', dir], dir)
    assert.equal(second.status, 0, second.stdout + second.stderr)
    assert.doesNotMatch(second.stdout, /^updated: .*site\.config\.js/m)
    assert.equal(readFileSync(join(dir, 'site.config.js'), 'utf8'), cfg)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})

test('the span lexer reads through comments, spreads and template literals', async () => {
  const { keepSpans, valueSpan } = await import('../lib/config-span.mjs')
  const render = [
    'export default {',
    '  name: \'x\',',
    '  nav: [',
    '    { label: \'Home\', to: \'/\' },',
    '    ...(extra ? [{ label: \'npm\' }] : []),',
    '  ],',
    '  routes: [',
    '    { path: \'/\', title: `a ] b` },',
    '  ],',
    '  release: { publishers: [] },',
    '}',
  ].join('\n')
  const site = render
    .replace("    { label: 'Home', to: '/' },\n", '')
    .replace("    { path: '/', title: `a ] b` },\n", '')
  const nav = valueSpan(render, 'nav')
  assert.ok(nav, 'nav is found')
  assert.equal(render.slice(nav.start, nav.end), "[\n    { label: 'Home', to: '/' },\n    ...(extra ? [{ label: 'npm' }] : []),\n  ]")
  const { source, kept } = keepSpans(render, site, ['nav', 'routes'])
  assert.deepEqual(kept, ['nav', 'routes'])
  assert.doesNotMatch(source, /label: 'Home'/, 'the site\'s nav wins')
  assert.match(source, /release: \{ publishers: \[\] \}/, 'other keys are the render\'s')
  assert.equal(valueSpan('export default {\n  name: \'x\',\n}', 'nav'), null, 'an absent key has no span')
  const quoted = 'module.exports = {\n  "integrations": [\n    { "id": "one" },\n  ],\n}\n'
  const integrations = valueSpan(quoted, 'integrations')
  assert.ok(integrations, 'a quoted top-level key is found')
  assert.equal(quoted.slice(integrations.start, integrations.end), '[\n    { "id": "one" },\n  ]')
})
