'use strict'

// tests/theme-scale.test.cjs - the R1 theme-layer battery: the scale is a
// contract, and each gate bites in both directions.
//
// theme:check now asks a second question - does the pack declare every scale
// token the layout reads? check-tokens asks whether the layout has values of
// its own at all. check-contrast asks whether the colors are readable. A theme
// that retunes the scale must change the rhythm the layout renders, not just
// its colors, and a fixture pack proves it.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const ROOT = resolve(dirname(__filename), '..')
const PACK_GATE = join(ROOT, 'lib', 'gates', 'check-theme-pack.cjs')
const CONTRAST_GATE = join(ROOT, 'lib', 'gates', 'check-contrast.cjs')
const TOKENS_GATE = join(ROOT, 'lib', 'gates', 'check-tokens.cjs')

const realPack = readFileSync(join(ROOT, 'web', 'src', 'themes', 'default.css'), 'utf8')
const realStyles = readFileSync(join(ROOT, 'web', 'src', 'styles.css'), 'utf8')

// A fixture site: the real layout and pack, so the gate sees the scale the
// shell actually reads.
function fixture({ pack = realPack, styles = realStyles } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-theme-'))
  mkdirSync(join(root, 'web', 'src', 'themes'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'styles.css'), styles)
  writeFileSync(join(root, 'web', 'src', 'pages.css'), '')
  writeFileSync(join(root, 'web', 'src', 'themes', 'default.css'), pack)
  return root
}

function run(gate, root) {
  const res = spawnSync(process.execPath, [gate, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the real pack passes theme:check, contrast, and the token sweep', () => {
  for (const gate of [PACK_GATE, CONTRAST_GATE, TOKENS_GATE]) {
    const res = spawnSync(process.execPath, [gate], { cwd: ROOT, encoding: 'utf8' })
    assert.equal(res.status, 0, `${gate}: ${res.stderr}`)
  }
})

test('a pack missing a scale token the layout reads fails by name', () => {
  const broken = realPack.replace(/\s*--space-7: 8px;/, '')
  assert.notEqual(broken, realPack)
  const res = run(PACK_GATE, fixture({ pack: broken }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /missing scale token --space-7 \(the layout reads it\)/)
})

test('a low-contrast color fails by name', () => {
  const broken = realPack.replace('--accent: #4353c9;', '--accent: #c9d6f4;')
  assert.notEqual(broken, realPack)
  const res = run(CONTRAST_GATE, fixture({ pack: broken }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /accent\/paper is .*below AA 4\.5:1/)
})

test('a hardcoded rhythm value fails by name', () => {
  const styles = realStyles.replace('.wrap { max-width: 960px;', '.wrap { padding: 9px; z-index: 10; font-size: 14px; line-height: 1.6; transition: opacity .25s ease; max-width: 960px;')
  assert.notEqual(styles, realStyles)
  const res = run(TOKENS_GATE, fixture({ styles }))
  assert.equal(res.status, 1)
  for (const expected of [/padding: 9px.*scale token/, /z-index: 10.*--z-\*/, /font-size: 14px.*scale token/, /line-height: 1\.6.*--leading-\*/, /transition: opacity \.25s ease.*--dur-\* and --ease-\*/]) {
    assert.match(res.stderr, expected)
  }
})

test('a fixture pack retunes the rhythm, not just the colors', async () => {
  const retuned = realPack
    .replace('--space-7: 8px;', '--space-7: 12px;')
    .replace('--text-10: 14px;', '--text-10: 18px;')
    .replace('--radius-4: 6px;', '--radius-4: 10px;')
  assert.notEqual(retuned, realPack)
  const root = fixture({ pack: retuned })
  const res = run(PACK_GATE, root)
  assert.equal(res.status, 0, res.stderr)

  const { checkThemePack, scaleRefs } = await import(pathToFileURL(join(ROOT, 'lib', 'theme-pack.mjs')).href)
  const refs = scaleRefs(realStyles)
  assert.ok(refs.includes('space-7') && refs.includes('text-10') && refs.includes('radius-4'), 'the layout must read the tokens the fixture retunes')
  const pick = (css, name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))[1].trim()
  for (const name of ['space-7', 'text-10', 'radius-4']) {
    assert.notEqual(pick(retuned, name), pick(realPack, name), `${name} must differ in the fixture pack`)
  }
  assert.equal(checkThemePack(retuned, { layoutCss: realStyles }).ok, true)
})
