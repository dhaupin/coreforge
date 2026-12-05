'use strict'

// tests/media-icons.test.cjs - R5 and R6's gates, both ways.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const MEDIA = join(ROOT, 'lib', 'gates', 'check-media.cjs')
const ICONS = join(ROOT, 'lib', 'gates', 'check-icons.cjs')
const CSS = readFileSync(join(ROOT, 'web', 'src', 'styles.css'), 'utf8')
const ICON_SRC = readFileSync(join(ROOT, 'web', 'src', 'components', 'Icon.jsx'), 'utf8')
const MEDIA_SRC = readFileSync(join(ROOT, 'web', 'src', 'components', 'Media.jsx'), 'utf8')

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-media-'))
  mkdirSync(join(root, 'web', 'src', 'components'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'styles.css'), files.css ?? CSS)
  writeFileSync(join(root, 'web', 'src', 'components', 'Media.jsx'), files.media ?? MEDIA_SRC)
  writeFileSync(join(root, 'web', 'src', 'components', 'Icon.jsx'), files.icon ?? ICON_SRC)
  for (const [rel, src] of Object.entries(files.extra || {})) {
    const dest = join(root, 'web', 'src', rel)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, src)
  }
  return root
}

function run(gate, root) {
  const res = spawnSync(process.execPath, [gate, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes both gates', () => {
  const m = spawnSync(process.execPath, [MEDIA], { cwd: ROOT, encoding: 'utf8' })
  const i = spawnSync(process.execPath, [ICONS], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(m.status, 0, m.stderr)
  assert.equal(i.status, 0, i.stderr)
})

test('a bare iframe on a surface fails by name', () => {
  const res = run(MEDIA, tree({ extra: { 'pages/Home.jsx': 'export default () => <iframe src="x" />\n' } }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /bare <iframe> - use Media\.jsx/)
})

test('a missing frame class fails by name', () => {
  const res = run(MEDIA, tree({ css: CSS.replace('.media--16x9 { aspect-ratio: 16 / 9; }', '') }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /no \.media--16x9 class/)
})

test('an icon name the registry does not hold fails by name', () => {
  const res = run(ICONS, tree({ extra: { 'pages/Home.jsx': '<Icon name="rocket" />\n' } }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /<Icon name="rocket"> is not in the registry/)
})

test('a registered icon name passes', () => {
  const res = run(ICONS, tree({ extra: { 'pages/Home.jsx': '<Icon name="github" />\n' } }))
  assert.equal(res.status, 0, res.stderr)
})

test('a raw svg with no a11y attribute fails by name', () => {
  const res = run(ICONS, tree({ extra: { 'pages/Home.jsx': '<svg viewBox="0 0 1 1"><path d="M0 0" /></svg>\n' } }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /raw <svg> with no aria-hidden and no role="img"/)
})

test('a raw svg that hides itself passes', () => {
  const res = run(ICONS, tree({ extra: { 'pages/Home.jsx': '<svg aria-hidden="true" viewBox="0 0 1 1" />\n' } }))
  assert.equal(res.status, 0, res.stderr)
})
