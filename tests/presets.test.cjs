// tests/presets.test.cjs - the preset frame and the packs that name a recipe.
//
// Three layers, one validator (coreforge#287): the frame in lib/presets.mjs,
// the shipped preset packs, and a site's own recipe. A pack may narrow the
// frame and never widen it, so these fixtures prove the refusal (an invented
// switch, a relative route, an empty recipe) as hard as the happy path.

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve, dirname } = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')

const frame = () => import(join(REPO, 'lib', 'presets.mjs'))

test('the frame refuses a switch it does not carry, and names the ones it does', async () => {
  const { normalizePreset } = await frame()
  assert.throws(
    () => normalizePreset({ routes: ['/'], carrier: { hooks: true } }, 'pack "x"'),
    (e) => e.code === 'coreforge_preset' && /unknown key "carrier"/.test(e.message) && /routes, docsOnly, hydrate, theme, layout/.test(e.message),
  )
})

test('a route must be absolute, and an empty recipe is a typo', async () => {
  const { normalizePreset } = await frame()
  assert.throws(() => normalizePreset({ routes: ['terms'] }, 'pack "x"'), /no leading slash/)
  assert.throws(() => normalizePreset({}, 'pack "x"'), /empty/)
  assert.throws(() => normalizePreset(['/', 'x'], 'pack "x"'), /plain object/)
})

test('an explicit answer wins over the recipe it would fill', async () => {
  const { applyPreset } = await frame()
  const answers = { theme: 'coreforge-ledger' }
  const applied = applyPreset({ routes: ['/'], hydrate: false, theme: 'default' }, answers)
  assert.equal(answers.theme, 'coreforge-ledger', 'the caller said the theme')
  assert.equal(answers.profile, 'static', 'the recipe filled the profile')
  assert.ok(applied.some((l) => l.startsWith('hydrate: false')), applied.join(' | '))
  assert.ok(!applied.some((l) => l.startsWith('theme:')), 'the preset did not claim the theme')
})

test('resolvePreset reads a private pack, and tells a bare directory from a missing one', async () => {
  const { resolvePreset } = await frame()
  const root = mkdtempSync(join(tmpdir(), 'coreforge-preset-root-'))
  try {
    mkdirSync(join(root, 'packs', 'local', 'mine'), { recursive: true })
    writeFileSync(join(root, 'packs', 'local', 'mine', 'preset.mjs'), "export default { routes: ['/'] }\n")
    mkdirSync(join(root, 'packs', 'public', 'bare'), { recursive: true })
    const hit = resolvePreset('mine', [root])
    assert.ok(hit.file, 'the private pack resolves')
    assert.equal(hit.visibility, 'local')
    const bare = resolvePreset('bare', [root])
    assert.equal(bare.file, null)
    assert.deepEqual(bare.bare, [join(root, 'packs', 'public', 'bare')])
    const missing = resolvePreset('nope', [root])
    assert.equal(missing.file, null)
    assert.deepEqual(missing.bare, [])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('create --preset stamps the recipe the pack names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-preset-stamp-'))
  rmSync(dir, { recursive: true, force: true })
  try {
    const r = spawnSync(process.execPath, [CLI, 'create', '--dir', dir, '--name', 'presprobe', '--url', 'https://presprobe.example.com', '--repo', 'dhaupin/presprobe', '--preset', 'coreforge-preset-static'], { encoding: 'utf8' })
    const out = r.stdout + r.stderr
    assert.equal(r.status, 0, out)
    assert.match(out, /preset: coreforge-preset-static - .*hydrate: false/, out)
    const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
    assert.match(cfg, /profile: 'static'/, cfg)
  } finally {
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
  }
})

test('create --preset refuses a name that resolves to nothing, and writes nothing', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-preset-miss-')), 'tree')
  try {
    const r = spawnSync(process.execPath, [CLI, 'create', '--dir', dir, '--name', 'missprobe', '--url', 'https://missprobe.example.com', '--repo', 'dhaupin/missprobe', '--preset', 'nope'], { encoding: 'utf8' })
    const out = r.stdout + r.stderr
    assert.equal(r.status, 1, out)
    assert.match(out, /preset "nope" does not resolve/)
    assert.match(out, /packs\/public\/nope\/preset\.mjs/)
    assert.equal(existsSync(join(dir, 'site.config.js')), false, 'a refused create leaves no tree')
  } finally {
    rmSync(dirname(dir), { recursive: true, force: true })
  }
})

test('presets:check fails a pack the frame cannot read, and passes a tree with none', () => {
  const GATE = join(REPO, 'lib', 'gates', 'check-presets.cjs')
  const root = mkdtempSync(join(tmpdir(), 'coreforge-preset-gate-'))
  try {
    const empty = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    assert.equal(empty.status, 0, empty.stdout + empty.stderr)
    assert.match(empty.stdout, /PRESETS: PASS \(0 preset packs\)/)

    mkdirSync(join(root, 'packs', 'public', 'broken'), { recursive: true })
    writeFileSync(join(root, 'packs', 'public', 'broken', 'pack.json'), JSON.stringify({ schemaVersion: 1, name: 'broken', version: '1.0.0', entry: 'preset.mjs' }))
    writeFileSync(join(root, 'packs', 'public', 'broken', 'preset.mjs'), "export default { carrier: { hooks: true } }\n")
    const bad = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
    const out = bad.stdout + bad.stderr
    assert.equal(bad.status, 1, out)
    assert.match(out, /PRESETS: FAIL/, out)
    assert.match(out, /unknown key "carrier"/, out)
    assert.match(out, /packs\/public\/broken\/preset\.mjs/, out)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
