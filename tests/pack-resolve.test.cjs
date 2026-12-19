// The theme pack resolver and the check-pack gate (theme layer R9).
//
// The law: a pack NAME the site declares must resolve, or the battery refuses.
// Before this, `theme.pack` was never validated: sync's target returned null on
// a miss, so a typo shipped an unstyled site with every gate green. These tests
// build real temp trees (the gate resolves its root by walking up to
// site.config.js) and prove each layer of the search order, the manifest
// refusals, and the gate's exit code.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-pack-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

const write = (d, rel, body) => { const p = path.join(d, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body) }
const CSS = ':root { --paper: #0a1113; }\n'

// A temp tree the gate can run against: the config at the root, the tool under
// lib/, exactly how an adopter's repo looks.
function tree({ pack = 'default', kit = 'default' } = {}) {
  const d = tmp()
  write(d, 'site.config.js', `export default { name: 'Fixture', layout: { kit: ${JSON.stringify(kit)} }, theme: { pack: ${JSON.stringify(pack)} } }\n`)
  for (const f of ['lib/root.cjs', 'lib/root.mjs', 'lib/theme-pack.mjs']) {
    fs.mkdirSync(path.join(d, path.dirname(f)), { recursive: true })
    fs.copyFileSync(path.join(REPO, f), path.join(d, f))
  }
  fs.mkdirSync(path.join(d, 'lib', 'gates'), { recursive: true })
  fs.copyFileSync(path.join(REPO, 'lib', 'gates', 'check-pack.mjs'), path.join(d, 'lib', 'gates', 'check-pack.mjs'))
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(d, 'node_modules'), 'dir')
  return d
}
function runGate(d) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [path.join(d, 'lib', 'gates', 'check-pack.mjs')], { cwd: d, encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

const load = async () => import(path.join(REPO, 'lib', 'theme-pack.mjs'))

test('the search order is site file, then packs/public, then npm', async () => {
  const { resolveThemePack } = await load()
  const d = tree({ pack: 'alpha' })
  write(d, 'web/src/themes/alpha.css', CSS)
  write(d, 'packs/public/themes/alpha/theme.css', CSS)
  write(d, 'node_modules/alpha/theme.css', CSS)
  assert.equal(resolveThemePack(d, 'alpha').kind, 'site', 'the site file must win')
  fs.rmSync(path.join(d, 'web/src/themes/alpha.css'))
  assert.equal(resolveThemePack(d, 'alpha').kind, 'pack')
  fs.rmSync(path.join(d, 'packs/public/themes/alpha'), { recursive: true })
  assert.equal(resolveThemePack(d, 'alpha').kind, 'npm')
})

test('a pack directory resolves through its manifest entry', async () => {
  const { resolveThemePack } = await load()
  const d = tree({ pack: 'beta' })
  write(d, 'packs/public/themes/beta/pack.json', JSON.stringify({ schemaVersion: 1, name: 'beta', version: '1.0.0', entry: 'tokens.css' }))
  write(d, 'packs/public/themes/beta/tokens.css', CSS)
  const found = resolveThemePack(d, 'beta')
  assert.equal(found.kind, 'pack')
  assert.equal(found.problems.length, 0)
  assert.equal(found.manifest.version, '1.0.0')
  assert.match(found.file, /tokens\.css$/)
})

test('a manifest that lies is refused: name, version, entry', async () => {
  const { readPackManifest } = await load()
  const d = tree({ pack: 'gamma' })
  write(d, 'packs/public/themes/gamma/theme.css', CSS)
  const cases = [
    [{ schemaVersion: 1, name: 'other', version: '1.0.0', entry: 'theme.css' }, /must match its directory/],
    [{ schemaVersion: 1, name: 'gamma', version: '1.0', entry: 'theme.css' }, /dotted semver/],
    [{ schemaVersion: 2, name: 'gamma', version: '1.0.0', entry: 'theme.css' }, /schemaVersion must be 1/],
    [{ schemaVersion: 1, name: 'gamma', version: '1.0.0', entry: '../evil.css' }, /relative path inside the pack/],
    [{ schemaVersion: 1, name: 'gamma', version: '1.0.0', entry: 'gone.css' }, /does not exist in the pack/],
  ]
  for (const [spec, re] of cases) {
    write(d, 'packs/public/themes/gamma/pack.json', JSON.stringify(spec))
    const { problems } = readPackManifest(path.join(d, 'packs/public/themes/gamma'))
    assert.ok(problems.some((p) => re.test(p)), `${JSON.stringify(spec)} must refuse (${re}) - got ${JSON.stringify(problems)}`)
  }
})

test('check-pack refuses a name that resolves to nothing, and names every place it looked', () => {
  const d = tree({ pack: 'nope' })
  const r = runGate(d)
  assert.equal(r.code, 1)
  assert.match(r.out, /PACK: FAIL/)
  assert.match(r.out, /theme\.pack "nope" does not resolve/)
  assert.match(r.out, /web[\\/]src[\\/]themes[\\/]nope\.css/)
  assert.match(r.out, /packs[\\/]public[\\/]themes[\\/]nope/)
  assert.match(r.out, /node_modules[\\/]nope/)
})

test('check-pack passes a resolvable pack and names the layer', () => {
  const d = tree({ pack: 'beta' })
  write(d, 'packs/public/themes/beta/pack.json', JSON.stringify({ schemaVersion: 1, name: 'beta', version: '1.0.0', entry: 'theme.css' }))
  write(d, 'packs/public/themes/beta/theme.css', CSS)
  const r = runGate(d)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PACK: PASS \(theme\.pack "beta" resolves to packs[\\/]public[\\/]themes[\\/]beta \(pack\)/)
})

test('check-pack accepts a shipped non-theme pack with a JS entry', () => {
  const d = tree({ pack: 'default' })
  write(d, 'web/src/themes/default.css', CSS)
  write(d, 'packs/public/mycelium-content/pack.json', JSON.stringify({ schemaVersion: 1, name: 'mycelium-content', version: '1.0.0', entry: 'index.mjs' }))
  write(d, 'packs/public/mycelium-content/index.mjs', 'export default { checks: [] }\n')
  const r = runGate(d)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PACK: PASS .*1 shipped pack\(s\) valid/)
})

test('check-pack still validates a non-theme pack manifest', () => {
  const d = tree({ pack: 'default' })
  write(d, 'web/src/themes/default.css', CSS)
  write(d, 'packs/public/mycelium-content/pack.json', JSON.stringify({ schemaVersion: 1, name: 'mycelium-content', version: '1.0.0', entry: 'gone.mjs' }))
  const r = runGate(d)
  assert.equal(r.code, 1)
  assert.match(r.out, /mycelium-content: entry "gone\.mjs" does not exist in the pack/)
})

test('check-pack refuses a named layout kit, but default is the shell built-in', () => {
  const ok = tree({ pack: 'default', kit: 'default' })
  write(ok, 'web/src/themes/default.css', CSS)
  assert.equal(runGate(ok).code, 0, 'default kit must resolve from the shell')
  const bad = tree({ pack: 'default', kit: 'ledger' })
  write(bad, 'web/src/themes/default.css', CSS)
  const r = runGate(bad)
  assert.equal(r.code, 1)
  assert.match(r.out, /layout\.kit "ledger" does not resolve/)
})

// A rename is a break with a signpost, not an alias: the gate refuses the old
// name and reads `renamedFrom` so the message says where the pack went.
test('check-pack refuses a renamed pack by name and names the new one', () => {
  const d = tree({ pack: 'ledger' })
  write(d, 'packs/public/coreforge-ledger/pack.json', JSON.stringify({
    schemaVersion: 1, name: 'coreforge-ledger', version: '1.0.0', entry: 'theme.css', renamedFrom: ['ledger'],
  }))
  write(d, 'packs/public/coreforge-ledger/theme.css', CSS)
  const r = runGate(d)
  assert.equal(r.code, 1)
  assert.match(r.out, /theme\.pack "ledger" does not resolve/)
  assert.match(r.out, /it was renamed "coreforge-ledger" - update theme\.pack/)
})

test('the live tree passes the gate', () => {
  const out = execFileSync(process.execPath, [path.join(REPO, 'lib', 'gates', 'check-pack.mjs')], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /PACK: PASS \(theme\.pack "default" resolves to web[\\/]src[\\/]themes[\\/]default\.css/)
})
