'use strict'

// A railyard recipe is data; coreforge resolves it without writing. The two
// example shapes are the real layouts 1.11 must ingest: a root-level app and
// several nested roots under web/.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { readRecipe } = require('../lib/providers/recipe.mjs')

const ROOT = path.join(__dirname, '..')
const EXAMPLES = path.join(ROOT, 'examples', 'app-shapes')
const loadSiteConfig = require('../lib/root.cjs').loadSiteConfig

test('the gistory root recipe resolves with a repo-root external app', async () => {
  const dir = path.join(EXAMPLES, 'gistory-root')
  const result = await readRecipe(path.join(dir, 'recipe.json'), { root: dir })
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.site.web.mode, 'external')
  assert.equal(result.site.web.root, '.')
  const { webApps } = await import('../lib/ownership.mjs')
  assert.equal(webApps(result.site)[0].root, '')
  assert.equal(webApps(result.site)[0].dist, 'dist')
})

test('the vant nested recipe resolves every app root and keeps identity views distinct', async () => {
  const dir = path.join(EXAMPLES, 'vant-nested')
  const result = await readRecipe(path.join(dir, 'recipe.json'), { root: dir })
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.deepEqual(result.site.web.apps.map((app) => app.root), ['web/home', 'web/dashboard'])
  const { webApps, webDist, identityView, themeView } = await import('../lib/ownership.mjs')
  assert.deepEqual(webApps(result.site).map((app) => app.dist), ['web/home/dist', 'web/dashboard/dist'])
  assert.equal(webDist(result.site), 'web/home/dist')
  assert.equal(identityView(result.site), 'web/home/src/site.config.js')
  assert.equal(themeView(result.site), 'web/home/src/themes/active.css')
})

test('the example site configs are the same shapes the recipes declare', async () => {
  for (const name of ['gistory-root', 'vant-nested']) {
    const site = await loadSiteConfig(path.join(EXAMPLES, name))
    const recipe = await readRecipe(path.join(EXAMPLES, name, 'recipe.json'), { root: path.join(EXAMPLES, name) })
    assert.equal(recipe.ok, true, recipe.errors.join('\n'))
    assert.deepEqual(site.web, recipe.site.web)
  }
})

test('ownership follows the declared roots and leaves shell files alone', async () => {
  const { classify, isExternalWebOwned } = await import('../lib/ownership.mjs')
  const root = await loadSiteConfig(path.join(EXAMPLES, 'gistory-root'))
  assert.equal(isExternalWebOwned('src/main.jsx', root), true)
  assert.equal(isExternalWebOwned('index.html', root), true)
  assert.equal(isExternalWebOwned('docs/index.md', root), false)
  assert.equal(classify('docs/index.md', root), 'site')
  const nested = await loadSiteConfig(path.join(EXAMPLES, 'vant-nested'))
  assert.equal(isExternalWebOwned('web/home/src/main.jsx', nested), true)
  assert.equal(isExternalWebOwned('web/dashboard/index.html', nested), true)
  assert.equal(isExternalWebOwned('src/main.jsx', nested), false)
})


test('the app recipe CLI returns the resolved plan and writes nothing', () => {
  const { spawnSync } = require('node:child_process')
  const dir = path.join(EXAMPLES, 'gistory-root')
  const result = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'coreforge.mjs'), 'app', 'recipe', path.join(dir, 'recipe.json'), dir, '--json'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const body = JSON.parse(result.stdout)
  assert.equal(body.ok, true)
  assert.equal(body.recipe.name, 'gistory-root')
  assert.equal(body.plan.mode, 'external')
})

test('a recipe plan may name a provider before the host tree exists', async () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'coreforge-recipe-provider-'))
  try {
    const provider = path.join(dir, 'providers', 'demo')
    fs.mkdirSync(path.join(provider, 'client'), { recursive: true })
    fs.writeFileSync(path.join(provider, 'coreforge.provider.json'), JSON.stringify({
      contract: 'coreforge.provider@1',
      id: 'demo',
      version: '1.0.0',
      roles: ['client'],
      capabilities: ['booking'],
      client: { type: 'react-islands', islands: [{ name: 'booking', entry: './client/Booking.jsx', load: 'visible' }] },
      requires: ['coreforge:islands'],
    }, null, 2))
    fs.writeFileSync(path.join(provider, 'client', 'Booking.jsx'), 'export default function Booking() { return null }\n')
    const file = path.join(dir, 'recipe.json')
    fs.writeFileSync(file, JSON.stringify({
      contract: 'coreforge.recipe@1',
      name: 'provider-plan',
      answers: {
        name: 'Demo',
        url: 'https://demo.example',
        repo: 'https://github.com/dhaupin/demo',
        description: 'A demo site with enough description text to satisfy the meta gate window here.',
        tagline: 'Demo',
        author: 'dhaupin',
        keywords: 'demo',
      },
      integrations: [{ source: './providers/demo', capabilities: ['booking'] }],
    }, null, 2))
    const result = await readRecipe(file, { root: dir })
    assert.equal(result.ok, true, result.errors.join('\n'))
    assert.equal(result.plan.integrations[0].id, 'demo')
    assert.equal(result.plan.needs[0].hook, 'coreforge:islands')
    assert.equal(result.plan.needs[0].status, 'missing')
    assert.equal(fs.existsSync(path.join(dir, 'site.config.js')), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a malformed recipe names the field and writes nothing', async () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'coreforge-recipe-'))
  try {
    const file = path.join(dir, 'recipe.json')
    fs.writeFileSync(file, JSON.stringify({ contract: 'coreforge.recipe@1', name: 'bad', answers: {}, extra: true }))
    const result = await readRecipe(file, { root: dir })
    assert.equal(result.ok, false)
    assert.match(result.errors.join('\n'), /answers/)
    assert.equal(fs.existsSync(path.join(dir, 'site.config.js')), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
