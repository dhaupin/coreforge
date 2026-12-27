'use strict'

// Island placeholders and the site-owned registry are one contract: a hole in
// the HTML with no component leaves the fallback visible forever.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const GATE = path.join(ROOT, 'lib', 'gates', 'check-islands.mjs')
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-islands-'))
const run = (root) => spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })

function fixture(registry, page) {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'web', 'src', 'pages'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'src', 'AppIslands.jsx'), registry)
  if (page) fs.writeFileSync(path.join(root, 'web', 'src', 'pages', 'Home.jsx'), page)
  return root
}

test('an empty registry and no placeholders pass', () => {
  const root = fixture('export const islands = {\n}\n')
  try {
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /ISLANDS: PASS \(0 registered, 0 placeholder/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a registered island with a page placeholder passes, including a lazy loader', () => {
  const root = fixture(
    "export const islands = {\n  booking: { load: () => import('./islands/Booking.jsx') },\n}\n",
    "export default function Home() { return <pre-island data-pre-island=\"booking\" data-pre-load=\"visible\" /> }\n",
  )
  try {
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /ISLANDS: PASS \(1 registered, 1 placeholder/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a placeholder with no registry entry fails by file and name', () => {
  const root = fixture(
    'export const islands = {\n}\n',
    "export default function Home() { return <pre-island data-pre-island=\"booking\" /> }\n",
  )
  try {
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /web\/src\/pages\/Home\.jsx: <pre-island> "site:booking" has no web\/src\/AppIslands\.jsx entry/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an unknown load strategy fails by name', () => {
  const root = fixture(
    'export const islands = {\n  booking: Booking,\n}\n',
    "export default function Home() { return <pre-island data-pre-island=\"booking\" data-pre-load=\"soon\" /> }\n",
  )
  try {
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /data-pre-load "soon" is not eager, visible, or idle/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a duplicate registry key fails by name', () => {
  const root = fixture("export const islands = {\n  booking: A,\n  'booking': B,\n}\n")
  try {
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /island "site:booking" is registered twice/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('a commented-out or nested loader does not invent or lose a registry name', () => {
  const root = fixture(
    "export const islands = {\n  // 'ghost': Ghost,\n  /* 'phantom': Phantom, */\n  booking: { load: () => import(/* webpackChunkName: \"booking\" */ './islands/Booking.jsx') },\n}\n",
    "export default function Home() { return <pre-island data-pre-island=\"booking\" /> }\n",
  )
  try {
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /ISLANDS: PASS \(1 registered, 1 placeholder/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})


test('a provider island is namespaced and must belong to a declared integration', () => {
  const root = fixture(
    "export const islands = {\n  'demo:booking': { load: () => import('./islands/Booking.jsx') },\n}\n",
    "export default function Home() { return <pre-island data-pre-island=\"demo:booking\" /> }\n",
  )
  try {
    fs.writeFileSync(path.join(root, 'site.config.js'), "module.exports = { integrations: [{ id: 'demo', source: 'demo' }] }\n")
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /provider 1/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('an island with an undeclared namespace fails by name', () => {
  const root = fixture("export const islands = {\n  'other:booking': Booking,\n}\n")
  try {
    const result = run(root)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /unknown namespace "other"/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a tree without the registry is skipped, not failed', () => {
  const root = tmp()
  try {
    const result = run(root)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    assert.match(result.stdout, /ISLANDS: SKIP \(no web\/src\/AppIslands\.jsx\)/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
