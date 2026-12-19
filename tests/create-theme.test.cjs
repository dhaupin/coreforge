// `create --theme/--layout/--profile` (theme layer R9, slice 3).
//
// The flags are only worth having if the site they stamp is born consistent:
// the chosen pack is vendored into the site's own slot, the config names it,
// the generated surfaces carry it, and the battery passes before the first
// edit. The refusals matter as much: a name that resolves to nothing must fail
// before a file is written, not on the adopter's first `npm run check`.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-create-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

const answers = ['--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme']
function create(extra = []) {
  const dir = path.join(tmp(), 'site')
  try {
    const out = execFileSync(process.execPath, [CLI, 'create', dir, ...answers, ...extra], { cwd: REPO, encoding: 'utf8' })
    return { dir, code: 0, out }
  } catch (e) {
    return { dir, code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}
const cfg = (dir) => fs.readFileSync(path.join(dir, 'site.config.js'), 'utf8')

test('create --theme coreforge-ledger vendors the pack and the site is born consistent', () => {
  const r = create(['--theme', 'coreforge-ledger'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /create: vendored packs\/public\/coreforge-ledger\/ \(2 file\(s\)\)/)
  assert.ok(fs.existsSync(path.join(r.dir, 'packs/public/coreforge-ledger/pack.json')), 'the pack is the site\'s own copy')
  assert.match(cfg(r.dir), /pack: 'coreforge-ledger'/)
  const active = fs.readFileSync(path.join(r.dir, 'web/src/themes/active.css'), 'utf8')
  assert.match(active, /#141310/, 'the generated active.css must carry the chosen pack')
  const docsTheme = fs.readFileSync(path.join(r.dir, 'docs/assets/docs-theme.css'), 'utf8')
  assert.match(docsTheme, /#141310/, 'the docs lane must follow the pack too')
  const gate = execFileSync(process.execPath, [path.join(REPO, 'lib', 'gates', 'check-pack.mjs'), '--root', r.dir], { encoding: 'utf8' })
  assert.match(gate, /PACK: PASS \(theme\.pack "coreforge-ledger" resolves to packs[\\/]public[\\/]coreforge-ledger \(pack\)/)
})

// A rename is a break, not an alias: the old name refuses and names the new
// one, so nobody keeps writing the old name into a fresh tree (packstruct#150).
test('create --theme ledger (the pre-rename name) refuses, naming coreforge-ledger', () => {
  const r = create(['--theme', 'ledger'])
  assert.equal(r.code, 1)
  assert.match(r.out, /theme "ledger" does not resolve/)
  assert.match(r.out, /it was renamed "coreforge-ledger" - pass --theme coreforge-ledger/)
  assert.ok(!fs.existsSync(path.join(r.dir, 'packs/public/ledger')), 'nothing is stamped under the old name')
  assert.ok(!fs.existsSync(path.join(r.dir, 'packs/public/coreforge-ledger')), 'and the new name is not stamped either')
})

test('create with no flags stays on the default pack and vendors nothing', () => {
  const r = create()
  assert.equal(r.code, 0, r.out)
  assert.match(cfg(r.dir), /pack: 'default'/)
  assert.equal(fs.existsSync(path.join(r.dir, 'packs/public/default')), false)
  const active = fs.readFileSync(path.join(r.dir, 'web/src/themes/active.css'), 'utf8')
  assert.doesNotMatch(active, /#141310/)
})

test('create --theme with a name that resolves to nothing refuses before writing', () => {
  const r = create(['--theme', 'nope'])
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /create: FAIL \(the site choices do not resolve/)
  assert.match(r.out, /theme "nope" does not resolve/)
  assert.match(r.out, /packs[\\/]public[\\/]themes[\\/]nope/)
  assert.equal(fs.existsSync(path.join(r.dir, 'site.config.js')), false, 'no tree may be written on a refused choice')
})

test('create --layout with a kit that resolves to nothing refuses', () => {
  const r = create(['--layout', 'ledger'])
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /layout "ledger" does not resolve: packs\/public\/ledger\/layout\.jsx is not there/)
})

test('create --profile refuses an unknown profile, naming the registry once', () => {
  const bad = create(['--profile', 'app'])
  assert.equal(bad.code, 1, bad.out)
  // `app` was retired (docs off is `docs.enabled: false`, a switch any profile
  // sets), and one "known:" list is enough: checkProfile already names it.
  assert.match(bad.out, /unknown profile "app" \(known: landing, content, docs, static\)/)
  assert.equal((bad.out.match(/\(known:/g) || []).length, 1)
  const ok = create(['--profile', 'content'])
  assert.equal(ok.code, 0, ok.out)
  assert.match(cfg(ok.dir), /profile: 'content'/)
})

test('create --profile docs implies docs-only (the profile is the declaration)', () => {
  const ok = create(['--profile', 'docs'])
  assert.equal(ok.code, 0, ok.out)
  assert.match(cfg(ok.dir), /profile: 'docs'/)
  assert.match(cfg(ok.dir), /docsOnly: true/)
})

test('create --profile app is refused as retired, not as a docs mismatch', () => {
  const bad = create(['--profile', 'app'])
  assert.equal(bad.code, 1, bad.out)
  assert.doesNotMatch(bad.out, /requires docs\.enabled/)
  assert.match(bad.out, /unknown profile "app"/)
})
