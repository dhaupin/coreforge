// The pack contract is a design language, not a palette (theme layer R9).
//
// `packs/public/themes/ledger` ships as the second pack, and the law it proves
// is the PRD's acceptance line: a swap changes rhythm (space, type, radius,
// measure) as well as color, while keeping the token NAMES the shell reads. If
// a pack could only recolor, the scale would not belong in the pack.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-theme-pack.cjs')
const load = async () => import(path.join(REPO, 'lib', 'theme-pack.mjs'))

const decls = (css) => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const map = new Map()
  for (const m of bare.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) map.set(m[1], m[2].trim())
  return map
}
const rootBlock = (css) => css.slice(css.indexOf(':root'), css.indexOf('html[data-theme'))
const runGate = (args) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, [GATE, ...args], { encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

test('ledger resolves as a pack and its manifest is valid', async () => {
  const { resolveThemePack } = await load()
  const found = resolveThemePack(REPO, 'ledger')
  assert.ok(found, 'ledger must resolve')
  assert.equal(found.kind, 'pack')
  assert.equal(found.problems.length, 0, JSON.stringify(found.problems))
  assert.equal(found.manifest.name, 'ledger')
  assert.equal(found.manifest.version, '1.0.0')
})

test('both packs declare the same token names, so a swap keeps the contract', async () => {
  const { readThemePack } = await load()
  const a = decls(readThemePack(REPO, 'default'))
  const b = decls(readThemePack(REPO, 'ledger'))
  const onlyA = [...a.keys()].filter((k) => !b.has(k))
  const onlyB = [...b.keys()].filter((k) => !a.has(k))
  assert.deepEqual(onlyA, [], `default declares tokens ledger lacks: ${onlyA.join(', ')}`)
  assert.deepEqual(onlyB, [], `ledger declares tokens default lacks: ${onlyB.join(', ')}`)
})

test('the swap changes rhythm, not only color', async () => {
  const { readThemePack } = await load()
  const a = decls(rootBlock(readThemePack(REPO, 'default')))
  const b = decls(rootBlock(readThemePack(REPO, 'ledger')))
  const rhythm = [...a.keys()].filter((k) => /^--(space|radius|text|leading|measure|icon|dur)-/.test(k))
  const changed = rhythm.filter((k) => a.get(k) !== b.get(k))
  assert.ok(rhythm.length >= 30, `the rhythm census must see the scale (got ${rhythm.length})`)
  assert.ok(changed.length >= 15, `a pack must retune the rhythm, changed ${changed.length}/${rhythm.length}`)
  // ...and the color moves too, which is the half the old copies could do.
  assert.notEqual(a.get('--paper'), b.get('--paper'))
})

test('ledger passes the theme pack law, scale covered', () => {
  const r = runGate(['--pack', 'ledger'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /THEME PACK: PASS \(ledger: 4 scheme\(s\), 13 color token\(s\), scale covered\)/)
})

test('a pack that drops a scale token the layout reads is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-swap-'))
  try {
    const css = fs.readFileSync(path.join(REPO, 'packs', 'public', 'themes', 'ledger', 'theme.css'), 'utf8')
    fs.mkdirSync(path.join(dir, 'packs', 'public', 'themes', 'thin'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'packs', 'public', 'themes', 'thin', 'theme.css'), css.replace(/--space-7:[^;]+;/, ''))
    fs.mkdirSync(path.join(dir, 'web'), { recursive: true })
    fs.symlinkSync(path.join(REPO, 'web', 'src'), path.join(dir, 'web', 'src'), 'dir')
    const r = runGate(['--root', dir, '--pack', 'thin'])
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /missing scale token --space-7/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
