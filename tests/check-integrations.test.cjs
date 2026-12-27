'use strict'

// The app-provider gate: an optional integration, once declared, must have a
// descriptor that resolves and a lock that names exactly what the descriptor
// promised.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const GATE = path.join(ROOT, 'lib', 'gates', 'check-integrations.mjs')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-integrations-'))
const run = (root) => spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })

const descriptor = () => ({
  contract: 'coreforge.provider@1',
  id: 'demo',
  version: '1.2.3',
  roles: ['client'],
  capabilities: ['booking'],
  client: { type: 'react-islands', islands: [{ name: 'booking', entry: './client/Booking.jsx', load: 'visible' }] },
  requires: ['coreforge:islands'],
})

function fixture() {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
  const provider = path.join(root, 'providers', 'demo')
  fs.mkdirSync(path.join(provider, 'client'), { recursive: true })
  fs.writeFileSync(path.join(provider, 'coreforge.provider.json'), JSON.stringify(descriptor(), null, 2))
  fs.writeFileSync(path.join(provider, 'client', 'Booking.jsx'), 'export default function Booking() { return null }\n')
  const site = { web: { mode: 'shell' }, integrations: [{ id: 'demo', source: './providers/demo', version: '1.2.3', capabilities: ['booking'] }] }
  fs.writeFileSync(path.join(root, 'site.config.js'), `module.exports = ${JSON.stringify(site, null, 2)}\n`)
  return { root, site, provider }
}

async function materialize(root, site) {
  const { addIntegration } = await import('../lib/providers/materialize.mjs')
  return addIntegration(site, { root, request: './providers/demo', capabilities: ['booking'] })
}

test('a static tree with no integration passes', () => {
  const root = tmp()
  try {
    fs.writeFileSync(path.join(root, 'site.config.js'), 'module.exports = { web: { mode: "shell" } }\n')
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /INTEGRATIONS: PASS \(no integrations/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a declared integration with a matching lock passes', async () => {
  const { root, site } = fixture()
  try {
    await materialize(root, site)
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /INTEGRATIONS: PASS \(1 integration/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a missing lock fails by name', () => {
  const { root } = fixture()
  try {
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /coreforge\.providers\.lock\.json is missing/)
    assert.match(result.stderr, /run `coreforge app add <id>`/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('descriptor drift fails against the lock hash', async () => {
  const { root, site, provider } = fixture()
  try {
    await materialize(root, site)
    const changed = descriptor()
    changed.version = '1.2.4'
    fs.writeFileSync(path.join(provider, 'coreforge.provider.json'), JSON.stringify(changed, null, 2))
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /site\.config\.js: integrations\[0\]\.version is "1\.2\.3", but \.\/providers\/demo describes "1\.2\.4"/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a malformed lock is named, not a JSON stack', () => {
  const { root } = fixture()
  try {
    fs.writeFileSync(path.join(root, 'coreforge.providers.lock.json'), '{ nope\n')
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /coreforge\.providers\.lock\.json:1: not valid JSON/)
    assert.doesNotMatch(result.stderr, /node:internal/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a lock entry with no matching declaration fails by name', async () => {
  const { root, site } = fixture()
  try {
    await materialize(root, site)
    const lockPath = path.join(root, 'coreforge.providers.lock.json')
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    lock.integrations.push({ id: 'ghost', source: 'ghost', version: '0.0.0' })
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2))
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /ghost is not declared in site\.config\.js/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a lock island receipt that drifts from the descriptor fails by name', async () => {
  const { root, site } = fixture()
  try {
    await materialize(root, site)
    const lockPath = path.join(root, 'coreforge.providers.lock.json')
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    lock.integrations[0].islands = []
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2))
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /demo: coreforge\.providers\.lock\.json islands are \[\], expected \["demo:booking"\]/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a lock island receipt with the wrong import path fails by name', async () => {
  const { root, site } = fixture()
  try {
    await materialize(root, site)
    const lockPath = path.join(root, 'coreforge.providers.lock.json')
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    lock.integrations[0].islands[0].importFrom = '../../providers/old/client/Booking.jsx'
    fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2))
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /island receipts do not match the descriptor/)
    assert.match(result.stderr, /providers\/old\/client\/Booking\.jsx/)
    assert.match(result.stderr, /providers\/demo\/client\/Booking\.jsx/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a lock island that the site registry no longer carries fails by name', async () => {
  const { root, site } = fixture()
  try {
    await materialize(root, site)
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /demo records island "demo:booking", but web\/src\/AppIslands\.jsx has no entry/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the built-in appstruct descriptor is allowed as a seed, with a warning', async () => {
  const root = tmp()
  try {
    fs.mkdirSync(path.join(root, 'web', 'src'), { recursive: true })
    fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), 'export const islands = {}\n')
    const site = { web: { mode: 'shell' } }
    fs.writeFileSync(path.join(root, 'site.config.js'), `module.exports = ${JSON.stringify(site)}\n`)
    const { addIntegration } = await import('../lib/providers/materialize.mjs')
    addIntegration(site, { root, request: 'appstruct', capabilities: ['booking'] })
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /built-in descriptor; install @appstruct\/coreforge-provider/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
