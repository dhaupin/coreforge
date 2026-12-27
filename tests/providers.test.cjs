'use strict'

// The read-only half of the app-provider contract: one descriptor shape for a
// full platform, a one-capability package, and a local builder, and a plan that
// names the hooks/config/lock it would write without writing anything.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const http = require('node:http')

const ROOT = path.join(__dirname, '..')
const CLI = path.join(ROOT, 'bin', 'coreforge.mjs')
const providers = () => import('../lib/providers/plan.mjs')

const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `coreforge-provider-${name}-`))

const descriptor = (over = {}) => ({
  contract: 'coreforge.provider@1',
  id: 'demo',
  version: '1.2.3',
  roles: ['client'],
  capabilities: ['booking'],
  client: {
    type: 'react-islands',
    islands: [{ name: 'booking', entry: './client/Booking.jsx', load: 'visible' }],
  },
  requires: ['coreforge:islands'],
  ...over,
})

function providerDir(root, name = 'demo', over = {}) {
  const dir = path.join(root, 'providers', name)
  fs.mkdirSync(path.join(dir, 'client'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'coreforge.provider.json'), JSON.stringify(descriptor({ id: name, ...over }), null, 2))
  fs.writeFileSync(path.join(dir, 'client', 'Booking.jsx'), 'export default function Booking() { return null }\n')
  return dir
}

function siteFixture(name = 'demo') {
  const root = tmp(name)
  fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
  providerDir(root, name)
  const site = {
    web: { mode: 'shell' },
    routes: [{ path: '/' }, { path: '/about' }],
    integrations: [{ id: name, source: `./providers/${name}`, version: '1.2.3', capabilities: ['booking'] }],
  }
  fs.writeFileSync(path.join(root, 'site.config.js'), `module.exports = ${JSON.stringify(site, null, 2)}\n`)
  return { root, site }
}

test('a provider descriptor validates structurally, including its island files', async () => {
  const { validateProviderSource } = await providers()
  const root = tmp('valid')
  try {
    const dir = providerDir(root, 'demo')
    const result = validateProviderSource('./providers/demo', { root })
    assert.equal(result.ok, true, result.errors.join('\n'))
    assert.equal(result.descriptor.id, 'demo')
    assert.deepEqual(result.files, ['client/Booking.jsx'])
    assert.deepEqual(result.hooks, ['coreforge:islands'])
    assert.match(result.hash, /^[0-9a-f]{64}$/)
    assert.equal(fs.existsSync(dir), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a descriptor refuses unknown roles, escaping paths, bad loads, and bad env names by name', async () => {
  const { validateProviderSource } = await providers()
  const root = tmp('invalid')
  try {
    providerDir(root, 'demo', {
      roles: ['wizard'],
      client: { type: 'react-islands', islands: [{ name: 'booking', entry: '../escape.jsx', load: 'soon' }] },
      env: [{ name: 'lowercase', public: 'yes' }],
      require: ['coreforge:islands'],
    })
    const result = validateProviderSource('./providers/demo', { root })
    assert.equal(result.ok, false)
    const all = result.errors.join('\n')
    assert.match(all, /unknown role "wizard"/)
    assert.match(all, /entry must stay inside its root/)
    assert.match(all, /load must be eager, visible, or idle/)
    assert.match(all, /env\[0\]\.name must be an uppercase environment name/)
    assert.match(all, /env\[0\]\.public must be true or false/)
    assert.match(all, /unknown key "require" - a provider carries contract, id, version/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a package resolves through package.json coreforge.provider, and a built-in id resolves without installing it', async () => {
  const { validateProviderSource } = await providers()
  const root = tmp('package')
  try {
    const pkg = path.join(root, 'node_modules', '@demo', 'provider')
    fs.mkdirSync(path.join(pkg, 'client'), { recursive: true })
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ name: '@demo/provider', version: '1.2.3', coreforge: { provider: 'hooks/provider.json' } }),
    )
    fs.mkdirSync(path.join(pkg, 'hooks'), { recursive: true })
    fs.writeFileSync(path.join(pkg, 'hooks', 'provider.json'), JSON.stringify(descriptor(), null, 2))
    fs.writeFileSync(path.join(pkg, 'client', 'Booking.jsx'), 'export default function Booking() { return null }\n')

    const installed = validateProviderSource('@demo/provider', { root })
    assert.equal(installed.ok, true, installed.errors.join('\n'))
    assert.equal(installed.installed, true)
    assert.equal(installed.builtin, false)

    const builtin = validateProviderSource('appstruct', { root: ROOT })
    assert.equal(builtin.ok, true, builtin.errors.join('\n'))
    assert.equal(builtin.builtin, true)
    assert.equal(builtin.installed, false)
    assert.match(builtin.warnings.join('\n'), /built-in descriptor only/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app list and app plan resolve a local provider and name the add/lock actions', async () => {
  const { listIntegrations, planIntegration } = await providers()
  const { root, site } = siteFixture()
  try {
    const list = listIntegrations(site, { root })
    assert.equal(list.ok, true, list.errors.join('\n'))
    assert.equal(list.integrations.length, 1)
    assert.equal(list.integrations[0].id, 'demo')
    assert.equal(list.integrations[0].installed, true)

    const plan = planIntegration(site, { root, request: './providers/demo', capabilities: ['booking'] })
    assert.equal(plan.ok, true, plan.errors.join('\n'))
    assert.equal(plan.actions.some((a) => a.op === 'update' || a.op === 'noop'), true)
    assert.equal(plan.actions.some((a) => a.target === 'coreforge.providers.lock.json'), true)

    const added = planIntegration({ web: { mode: 'shell' } }, { root, request: './providers/demo' })
    assert.equal(added.ok, true, added.errors.join('\n'))
    assert.equal(added.actions.find((a) => a.target === 'site.config.js').op, 'add')
    assert.equal(added.actions.some((a) => a.target === 'web/src/AppIslands.jsx' && a.name === 'demo:booking'), true)
    assert.equal(added.integrations.some((i) => i.id === 'demo'), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('a bare hook is refused with the namespace that owns it, and a dependency hook is not a shell file', async () => {
  const { validateProviderSource, listIntegrations, planIntegration } = await providers()
  const root = tmp('namespaces')
  try {
    providerDir(root, 'demo', { requires: ['islands'] })
    const bare = validateProviderSource('./providers/demo', { root })
    assert.equal(bare.ok, false)
    assert.match(bare.errors.join('\n'), /"islands" is not namespaced - use coreforge:islands/)

    providerDir(root, 'demo', { requires: ['prestruct:islands'] })
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), "export const islands = { 'demo:booking': () => null }\n")
    const site = { web: { mode: 'shell' }, integrations: [{ id: 'demo', source: './providers/demo' }] }
    const list = listIntegrations(site, { root })
    assert.equal(list.ok, true, list.errors.join('\n'))
    assert.match(list.warnings.join('\n'), /demo requires prestruct:islands, owned by prestruct/)
    const plan = planIntegration(site, { root, request: './providers/demo' })
    assert.equal(plan.ok, true, plan.errors.join('\n'))
    assert.equal(plan.needs.some((n) => n.hook === 'prestruct:islands' && n.status === 'dependency'), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app health refuses an invalid base instead of throwing out of URL', async () => {
  const { envReport } = await import('../lib/providers/health.mjs')
  const { root, site } = siteFixture('demo')
  try {
    providerDir(root, 'demo', { server: { kind: 'http', base: '/api', health: '/api/health' } })
    const report = envReport(site, { root, env: {}, base: 'not-a-url' })
    assert.equal(report.ok, false)
    assert.match(report.errors.join('\n'), /base "not-a-url" is not an absolute URL/)
    assert.equal(report.integrations[0].health.url, null)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a provider cannot take a namespace coreforge or a dependency already owns', async () => {
  const { validateProviderSource } = await providers()
  const root = tmp('reserved')
  try {
    providerDir(root, 'coreforge')
    const reserved = validateProviderSource('./providers/coreforge', { root })
    assert.equal(reserved.ok, false)
    assert.match(reserved.errors.join('\n'), /"coreforge" is a reserved namespace/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an integration id cannot shadow a layer namespace, even when a descriptor would resolve', async () => {
  const { resolveIntegrations } = await import('../lib/providers/resolve.mjs')
  const result = resolveIntegrations({ integrations: [{ id: 'coreforge', source: 'appstruct' }] }, { root: ROOT })
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /integrations\[0\]\.id "coreforge" is a reserved namespace/)
})

test('a plan can add a second provider whose local island name matches the first', async () => {
  const { planIntegration } = await providers()
  const root = tmp('plan-two')
  try {
    providerDir(root, 'one')
    providerDir(root, 'two')
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const site = {
      web: { mode: 'shell' },
      integrations: [{ id: 'one', source: './providers/one' }],
    }
    const plan = planIntegration(site, { root, request: './providers/two' })
    assert.equal(plan.ok, true, plan.errors.join('\n'))
    const island = plan.actions.find((action) => action.section === 'islands')
    assert.equal(island.name, 'two:booking')
    assert.equal(island.localName, 'booking')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('two providers may both offer a local booking island because the id is namespaced', async () => {
  const { listIntegrations } = await providers()
  const root = tmp('two')
  try {
    providerDir(root, 'one')
    providerDir(root, 'two')
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const site = {
      web: { mode: 'shell' },
      integrations: [
        { id: 'one', source: './providers/one' },
        { id: 'two', source: './providers/two' },
      ],
    }
    const list = listIntegrations(site, { root })
    assert.equal(list.ok, true, list.errors.join('\n'))
    assert.deepEqual(list.integrations.flatMap((i) => i.islands.map((island) => island.id)), ['one:booking', 'two:booking'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('app health reports env presence by name and probes a declared endpoint', async () => {
  const { envReport, probeHealth } = await import('../lib/providers/health.mjs')
  const { root, site } = siteFixture('demo')
  const server = http.createServer((req, res) => {
    res.statusCode = req.url === '/api/health' ? 200 : 404
    res.end('ok')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try {
    providerDir(root, 'demo', {
      env: [{ name: 'DEMO_TOKEN', public: false }],
      server: { kind: 'http', base: '/api', health: '/api/health' },
    })
    const missing = envReport(site, { root, env: {} })
    assert.equal(missing.ok, false)
    assert.match(missing.errors.join('\n'), /demo: DEMO_TOKEN is not set/)
    const set = envReport(site, { root, env: { DEMO_TOKEN: 'secret-value' }, base: `http://127.0.0.1:${port}` })
    assert.equal(set.ok, true, set.errors.join('\n'))
    assert.equal(set.integrations[0].env[0].present, true)
    assert.equal(set.integrations[0].env[0].name, 'DEMO_TOKEN')
    assert.doesNotMatch(JSON.stringify(set), /secret-value/)
    const probed = await probeHealth(set)
    assert.equal(probed.ok, true, probed.errors.join('\n'))
    assert.equal(probed.integrations[0].health.status, 'up')
  } finally {
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('the app health CLI reports env names without leaking values', () => {
  const { root } = siteFixture('demo')
  try {
    providerDir(root, 'demo', { env: [{ name: 'DEMO_TOKEN', public: false }] })
    const missing = spawnSync(process.execPath, [CLI, 'app', 'health', root, '--json'], {
      encoding: 'utf8',
      env: { ...process.env, DEMO_TOKEN: '' },
    })
    assert.equal(missing.status, 1, missing.stdout + missing.stderr)
    assert.match(missing.stdout, /DEMO_TOKEN/)
    const set = spawnSync(process.execPath, [CLI, 'app', 'health', root, '--json'], {
      encoding: 'utf8',
      env: { ...process.env, DEMO_TOKEN: 'secret-value' },
    })
    assert.equal(set.status, 0, set.stdout + set.stderr)
    assert.doesNotMatch(set.stdout, /secret-value/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a missing required hook and a capability the provider does not offer fail by name', async () => {
  const { listIntegrations, planIntegration } = await providers()
  const root = tmp('hooks')
  try {
    providerDir(root, 'demo')
    const site = { web: { mode: 'shell' }, integrations: [{ id: 'demo', source: './providers/demo' }] }
    const missing = listIntegrations(site, { root })
    assert.equal(missing.ok, false)
    assert.match(missing.errors.join('\n'), /demo requires the coreforge:islands hook at web\/src\/AppIslands\.jsx/)

    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const badCap = planIntegration(site, { root, request: 'demo', capabilities: ['payments'] })
    assert.equal(badCap.ok, false)
    assert.match(badCap.errors.join('\n'), /capabilities not provided: payments/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an external app owns its hooks, so a provider requirement is reported as external, not missing', async () => {
  const { listIntegrations } = await providers()
  const root = tmp('external')
  try {
    providerDir(root, 'demo')
    const result = listIntegrations(
      { web: { mode: 'external' }, integrations: [{ id: 'demo', source: './providers/demo' }] },
      { root },
    )
    assert.equal(result.ok, true, result.errors.join('\n'))
    assert.equal(result.needs.some((n) => n.hook === 'coreforge:islands' && n.status === 'external'), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


function bareSiteFixture(name = 'bare') {
  const root = tmp(name)
  fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
  providerDir(root, 'demo')
  const site = { web: { mode: 'shell' }, routes: [{ path: '/' }] }
  fs.writeFileSync(path.join(root, 'site.config.js'), `module.exports = ${JSON.stringify(site, null, 2)}\n`)
  return { root, site }
}

test('app add writes site.config.js and the provider lock, and app remove reverses both', async () => {
  const { addIntegration, removeIntegration } = await import('../lib/providers/materialize.mjs')
  const { loadSiteConfig } = require('../lib/root.cjs')
  const { root, site } = bareSiteFixture('materialize')
  try {
    const added = addIntegration(site, { root, request: './providers/demo', capabilities: ['booking'] })
    assert.equal(added.entry.id, 'demo')
    const loaded = await loadSiteConfig(root)
    assert.equal(loaded.integrations.length, 1)
    assert.equal(loaded.integrations[0].source, './providers/demo')
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.equal(lock.contract, 'coreforge.providers@1')
    assert.equal(lock.integrations[0].id, 'demo')
    assert.equal(lock.integrations[0].descriptorSha256, added.plan.actions.find((a) => a.target === 'coreforge.providers.lock.json').hash)
    assert.match(fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8'), /"demo:booking": \{ load: \(\) => import\("\.\.\/\.\.\/providers\/demo\/client\/Booking\.jsx"\) \}/)

    const removed = removeIntegration(loaded, { root, id: 'demo' })
    assert.equal(removed.removed, 1)
    // Node caches an ESM config per path, so assert against the source rather
    // than importing the same temp path twice in one process.
    const afterSrc = fs.readFileSync(path.join(root, 'site.config.js'), 'utf8')
    assert.doesNotMatch(afterSrc, /id['"]?\s*:\s*['"]demo['"]/)
    const lockAfter = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.deepEqual(lockAfter.integrations, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})



test('app remove clears a hand-declared provider registry entry without a lock receipt', async () => {
  const { removeIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('one')
  try {
    providerDir(root, 'one', { id: 'one' })
    fs.writeFileSync(
      path.join(root, 'web', 'src', 'AppIslands.jsx'),
      "export const islands = { 'one:booking': { load: () => import('../../providers/one/client/Booking.jsx') } }\n",
    )
    removeIntegration(site, { root, id: 'one' })
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.doesNotMatch(registry, /one:booking/)
    assert.match(registry, /export const islands = \{ \}/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app add refreshes a hand-declared provider whose source changed and has no lock', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('one')
  try {
    providerDir(root, 'two', { id: 'one' })
    fs.writeFileSync(
      path.join(root, 'web', 'src', 'AppIslands.jsx'),
      "export const islands = { 'one:booking': { load: () => import('../../providers/one/client/Booking.jsx') } }\n",
    )
    addIntegration(site, { root, request: './providers/two' })
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.match(registry, /providers\/two\/client\/Booking\.jsx/)
    assert.doesNotMatch(registry, /providers\/one\/client\/Booking\.jsx/)
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.deepEqual(lock.integrations[0].islands.map((island) => island.id), ['one:booking'])
    assert.match(lock.integrations[0].islands[0].importFrom, /providers\/two\/client\/Booking\.jsx/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app add can move an integration to a new source without renaming its id', async () => {
  const { planIntegration } = await providers()
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('one')
  try {
    providerDir(root, 'two', { id: 'one' })
    addIntegration(site, { root, request: './providers/one' })
    const plan = planIntegration(site, { root, request: './providers/two' })
    assert.equal(plan.ok, true, plan.errors.join('\n'))
    assert.equal(plan.actions.find((action) => action.target === 'site.config.js').op, 'update')
    addIntegration(site, { root, request: './providers/two' })
    const config = fs.readFileSync(path.join(root, 'site.config.js'), 'utf8')
    assert.match(config, /providers\/two/)
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.match(registry, /providers\/two/)
    assert.doesNotMatch(registry, /providers\/one/)
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.equal(lock.integrations[0].source, './providers/two')
    assert.match(lock.integrations[0].descriptorPath, /providers\/two/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app add refreshes a registered island import path when the descriptor changes', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('demo')
  try {
    addIntegration(site, { root, request: './providers/demo' })
    const providerFile = path.join(root, 'providers', 'demo', 'coreforge.provider.json')
    const descriptor = JSON.parse(fs.readFileSync(providerFile, 'utf8'))
    descriptor.version = '1.2.4'
    descriptor.client.islands = [{ name: 'booking', entry: './client/Booked.jsx', load: 'visible' }]
    fs.writeFileSync(providerFile, JSON.stringify(descriptor, null, 2))
    fs.writeFileSync(path.join(root, 'providers', 'demo', 'client', 'Booked.jsx'), 'export default function Booked() { return null }\n')
    const nextSite = { ...site, integrations: [{ ...site.integrations[0], version: '1.2.4' }] }
    addIntegration(nextSite, { root, request: './providers/demo' })
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.match(registry, /Booked\.jsx/)
    assert.doesNotMatch(registry, /Booking\.jsx/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app add reconciles a hand-declared provider that has no lock or registry entry', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('demo')
  try {
    addIntegration(site, { root, request: './providers/demo' })
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.match(registry, /demo:booking/)
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.deepEqual(lock.integrations[0].islands.map((island) => island.id), ['demo:booking'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('app add removes a provider island the descriptor dropped', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const { root, site } = siteFixture('demo')
  try {
    addIntegration(site, { root, request: './providers/demo' })
    const providerFile = path.join(root, 'providers', 'demo', 'coreforge.provider.json')
    const descriptor = JSON.parse(fs.readFileSync(providerFile, 'utf8'))
    descriptor.client.islands = [{ name: 'checkout', entry: './client/Checkout.jsx', load: 'visible' }]
    fs.writeFileSync(providerFile, JSON.stringify(descriptor, null, 2))
    fs.writeFileSync(path.join(root, 'providers', 'demo', 'client', 'Checkout.jsx'), 'export default function Checkout() { return null }\n')

    addIntegration(site, { root, request: './providers/demo' })
    const registry = fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8')
    assert.doesNotMatch(registry, /demo:booking/)
    assert.match(registry, /demo:checkout/)
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'coreforge.providers.lock.json'), 'utf8'))
    assert.deepEqual(lock.integrations[0].islands.map((island) => island.id), ['demo:checkout'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an external root app owns its island registration; app add writes no shell registry', async () => {
  const { planIntegration } = await providers()
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const root = tmp('external-add')
  try {
    providerDir(root, 'demo')
    const site = { web: { mode: 'external', root: '.', dist: 'dist' } }
    fs.writeFileSync(path.join(root, 'site.config.js'), `module.exports = ${JSON.stringify(site, null, 2)}\n`)
    const plan = planIntegration(site, { root, request: './providers/demo' })
    assert.equal(plan.ok, true, plan.errors.join('\n'))
    assert.equal(plan.actions.some((a) => a.target === 'web/src/AppIslands.jsx'), false)
    assert.match(plan.warnings.join('\n'), /external app owns its client island registration/)
    const added = addIntegration(site, { root, request: './providers/demo' })
    assert.equal(added.entry.id, 'demo')
    assert.equal(fs.existsSync(path.join(root, 'web', 'src', 'AppIslands.jsx')), false)
    assert.equal(fs.existsSync(path.join(root, 'coreforge.providers.lock.json')), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a provider island name that the site registry already owns refuses app add', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const root = tmp('collision')
  try {
    providerDir(root, 'demo')
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    const registry = "export const islands = {\n  'demo:booking': Existing,\n}\n"
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), registry)
    fs.writeFileSync(path.join(root, 'site.config.js'), 'module.exports = { web: { mode: "shell" } }\n')
    assert.throws(
      () => addIntegration({ web: { mode: 'shell' } }, { root, request: './providers/demo' }),
      /island "demo:booking" is already registered in web\/src\/AppIslands\.jsx/,
    )
    assert.equal(fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8'), registry)
    assert.equal(fs.existsSync(path.join(root, 'coreforge.providers.lock.json')), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a refused app add leaves site.config.js and the lock untouched', async () => {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  const root = tmp('refuse')
  try {
    providerDir(root, 'demo', { roles: ['wizard'] })
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const config = 'module.exports = { web: { mode: "shell" } }\n'
    fs.writeFileSync(path.join(root, 'site.config.js'), config)
    assert.throws(
      () => addIntegration({ web: { mode: 'shell' } }, { root, request: './providers/demo' }),
      /unknown role "wizard"/,
    )
    assert.equal(fs.readFileSync(path.join(root, 'site.config.js'), 'utf8'), config)
    assert.equal(fs.existsSync(path.join(root, 'coreforge.providers.lock.json')), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the app CLI adds and removes a provider without touching its source', () => {
  const { root } = bareSiteFixture('cli-write')
  try {
    const add = spawnSync(process.execPath, [CLI, 'app', 'add', './providers/demo', root, '--json'], { encoding: 'utf8' })
    assert.equal(add.status, 0, add.stdout + add.stderr)
    assert.match(fs.readFileSync(path.join(root, 'site.config.js'), 'utf8'), /integrations/)
    assert.equal(fs.existsSync(path.join(root, 'providers', 'demo', 'client', 'Booking.jsx')), true)
    assert.match(fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8'), /"demo:booking": \{ load:/)

    const remove = spawnSync(process.execPath, [CLI, 'app', 'remove', 'demo', root, '--json'], { encoding: 'utf8' })
    assert.equal(remove.status, 0, remove.stdout + remove.stderr)
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'site.config.js'), 'utf8'), /id: 'demo'|"id":"demo"/)
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'utf8'), /"demo:booking": \{ load:/)
    assert.equal(fs.existsSync(path.join(root, 'providers', 'demo', 'client', 'Booking.jsx')), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the app CLI exposes list, plan, and validate with a JSON shape and named failures', () => {
  const { root } = siteFixture('demo')
  try {
    const list = spawnSync(process.execPath, [CLI, 'app', 'list', root, '--json'], { encoding: 'utf8' })
    assert.equal(list.status, 0, list.stdout + list.stderr)
    const listJson = JSON.parse(list.stdout)
    assert.equal(listJson.contract, 'coreforge.providers@1')
    assert.equal(listJson.integrations[0].id, 'demo')

    const plan = spawnSync(process.execPath, [CLI, 'app', 'plan', './providers/demo', root, '--capabilities', 'booking', '--json'], {
      encoding: 'utf8',
    })
    assert.equal(plan.status, 0, plan.stdout + plan.stderr)
    const planJson = JSON.parse(plan.stdout)
    assert.equal(planJson.contract, 'coreforge.plan@1')
    assert.equal(planJson.actions.some((a) => a.target === 'coreforge.providers.lock.json'), true)

    const validate = spawnSync(process.execPath, [CLI, 'app', 'validate', './providers/demo', '--root', root, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(validate.status, 0, validate.stdout + validate.stderr)
    assert.equal(JSON.parse(validate.stdout).descriptor.id, 'demo')

    const missing = spawnSync(process.execPath, [CLI, 'app', 'plan', './providers/nope', root], { encoding: 'utf8' })
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /no provider/)
    assert.doesNotMatch(missing.stderr, /node:internal/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
