'use strict'

// Profile contract: the registry resolves, the live tree's profile passes, and
// the gate bites on an unknown profile or a docs mismatch.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-profile.cjs')

function run(script, cwd = REPO) {
  try {
    return { code: 0, out: execFileSync('node', [script], { cwd, encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

function tempTree(configSrc) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-profile-'))
  fs.mkdirSync(path.join(dir, 'lib', 'gates'), { recursive: true })
  fs.copyFileSync(path.join(REPO, 'lib', 'root.cjs'), path.join(dir, 'lib', 'root.cjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'profiles.mjs'), path.join(dir, 'lib', 'profiles.mjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'gates', 'check-profile.cjs'), path.join(dir, 'lib', 'gates', 'check-profile.cjs'))
  fs.writeFileSync(path.join(dir, 'site.config.js'), configSrc)
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
  return dir
}

test('profile:check passes on the live tree', () => {
  const r = run(GATE)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PROFILE: PASS/)
})

test('profile:check bites on an unknown profile', () => {
  const dir = tempTree("export default { profile: 'nope', routes: [{ path: '/' }], docs: { enabled: true } }\n")
  const r = run(path.join(dir, 'lib', 'gates', 'check-profile.cjs'), dir)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /unknown profile/)
  fs.rmSync(dir, { recursive: true, force: true })
})

// docs off is a config switch, not a site type: any profile may set it, so a
// landing tree with no docs half is a landing tree (the retired `app` profile
// used to be the only way to say it).
test('profile:check accepts docs.enabled: false under a landing profile', () => {
  const dir = tempTree(
    "export default { profile: 'landing', routes: [{ path: '/' }, { path: '/terms' }, { path: '/privacy' }], docs: { enabled: false } }\n",
  )
  const r = run(path.join(dir, 'lib', 'gates', 'check-profile.cjs'), dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PROFILE: PASS/)
  fs.rmSync(dir, { recursive: true, force: true })
})

// The retirement's receipt: `app` is gone, and the refusal names the registry.
test('the retired app profile is refused as unknown, naming the known set', () => {
  const dir = tempTree("export default { profile: 'app', routes: [{ path: '/' }] }\n")
  const r = run(path.join(dir, 'lib', 'gates', 'check-profile.cjs'), dir)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /unknown profile "app" \(known: landing, content, docs, static\)/)
  fs.rmSync(dir, { recursive: true, force: true })
})

// An external app owns its route table, usually in the app's own ssr.config.
// The profile name still has to be real, but the shell's required routes must
// not force the app to duplicate them in site.config.js.
test('profile:check does not require the shell routes for an external app', () => {
  const dir = tempTree(
    "export default { profile: 'landing', routes: [], web: { mode: 'external' }, docs: { enabled: false } }\n",
  )
  const r = run(path.join(dir, 'lib', 'gates', 'check-profile.cjs'), dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /PROFILE: PASS \(landing: Landing \+ docs; routes owned by the app\)/)
  fs.rmSync(dir, { recursive: true, force: true })
})
