// check-sync - the derived surfaces, as the first leg of `check`.
//
// `check` is the verb a CI lane copies. The stamped lane also runs
// `sync --check`, so the drift class was covered there, but a hand-rolled lane
// that copied only the documented verb graded a stale tree green: the web
// bundle imports `web/src/site.config.js`, so an identity edited without
// `coreforge sync` renders the OLD site in silence. These legs run the gate
// over a real stamp, once stale and once current.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const GATE = path.join(REPO, 'lib', 'gates', 'check-sync.mjs')
const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-sync-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

function run(args, root) {
  try {
    const out = execFileSync(process.execPath, args, { encoding: 'utf8', cwd: root })
    return { code: 0, out }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

function stamp() {
  const root = tmp()
  const r = run([CLI, 'create', root, '--name', 'Sync Leg', '--url', 'https://sync-leg.test', '--repo', 'dhaupin/sync-leg'])
  assert.equal(r.code, 0, r.out)
  return root
}

test('a freshly stamped tree is current', () => {
  const root = stamp()
  const { code, out } = run([GATE, '--root', root])
  assert.equal(code, 0, out)
  assert.match(out, /SYNC: PASS \(the derived surfaces match site\.config\.js\)/)
})

test('an identity edited without a sync is refused by name, with the fix', () => {
  const root = stamp()
  const cfg = path.join(root, 'site.config.js')
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace("name: 'Sync Leg'", "name: 'Sync Legged'"))
  const { code, out } = run([GATE, '--root', root])
  assert.equal(code, 1, out)
  assert.match(out, /SYNC: FAIL \(\d+ drifted file\(s\) - run `coreforge sync`\)/)
  assert.match(out, /web\/src\/site\.config\.js has DRIFTED from site\.config\.js/)
})

test('the fix it names is the fix that works', () => {
  const root = stamp()
  const cfg = path.join(root, 'site.config.js')
  fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace("name: 'Sync Leg'", "name: 'Sync Legged'"))
  assert.equal(run([GATE, '--root', root]).code, 1)
  assert.equal(run([CLI, 'sync', '--root', root]).code, 0)
  const { code, out } = run([GATE, '--root', root])
  assert.equal(code, 0, out)
})
