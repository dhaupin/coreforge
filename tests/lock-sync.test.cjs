'use strict'

// A manifest and its lockfile are one claim (issue #203). `update` moves the
// shell's pins in `web/package.json`; nothing in the local loop read the lock
// afterwards, so poststruct's migration built green locally and failed on a
// clean `npm ci` at the host. Two mechanisms answer it: the gate refuses a tree
// that has already drifted, and `update` refreshes the lock when it moves a pin.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve, dirname } = require('node:path')
require('./npm-env.cjs') // a nested npm must not inherit a rehearsal

const REPO = resolve(dirname(__filename), '..')
const GATE = join(REPO, 'lib', 'gates', 'check-lock.cjs')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const dirs = []
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'cf-lock-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }) })

// A tree with one package and one lock: the smallest shape the gate reads.
function pair({ manifest, locked }) {
  const dir = tmp()
  mkdirSync(join(dir, 'web'))
  writeFileSync(join(dir, 'web', 'package.json'), JSON.stringify({ name: 's', version: '1.0.0', devDependencies: manifest }, null, 2))
  writeFileSync(join(dir, 'web', 'package-lock.json'), JSON.stringify({
    name: 's', version: '1.0.0', lockfileVersion: 3, requires: true,
    packages: { '': { name: 's', version: '1.0.0', devDependencies: manifest }, ...locked },
  }, null, 2))
  return dir
}
const lockedAt = (name, version) => ({ [`node_modules/${name}`]: { version } })
const gate = (dir) => {
  const r = spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' })
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }
}

test('the gate refuses a pin the lock never moved', () => {
  const r = gate(pair({ manifest: { prestruct: '1.7.0' }, locked: lockedAt('prestruct', '1.6.0') }))
  assert.equal(r.code, 1)
  assert.match(r.out, /LOCK: FAIL/)
  assert.match(r.out, /web\/package\.json: prestruct wants 1\.7\.0, web\/package-lock\.json holds 1\.6\.0/)
})

test('the gate refuses a pin the lock has no entry for', () => {
  const r = gate(pair({ manifest: { prestruct: '1.7.0' }, locked: {} }))
  assert.equal(r.code, 1)
  assert.match(r.out, /prestruct wants 1\.7\.0, web\/package-lock\.json has no entry/)
})

test('the gate passes a pair that agrees, and reads a range as a range', () => {
  const exact = gate(pair({ manifest: { prestruct: '1.7.0' }, locked: lockedAt('prestruct', '1.7.0') }))
  assert.equal(exact.code, 0, exact.out)
  assert.match(exact.out, /LOCK: PASS \(1 pin\(s\) agree with their lock\)/)

  const inside = gate(pair({ manifest: { vite: '^8.4.2' }, locked: lockedAt('vite', '8.4.9') }))
  assert.equal(inside.code, 0, inside.out)

  const below = gate(pair({ manifest: { vite: '^8.4.2' }, locked: lockedAt('vite', '8.4.1') }))
  assert.equal(below.code, 1, below.out)

  const major = gate(pair({ manifest: { vite: '^8.4.2' }, locked: lockedAt('vite', '9.0.0') }))
  assert.equal(major.code, 1, major.out)
})

test('the gate names the pairs it graded (coreforge#480)', () => {
  const r = gate(pair({ manifest: { prestruct: '1.7.0' }, locked: lockedAt('prestruct', '1.7.0') }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /^ {2}graded: web\/package\.json \+ web\/package-lock\.json$/m)
})

test('a root package with no lock is named, never silently passed (coreforge#480)', () => {
  // The silent green: `package.json` declaring a dependency, no lock beside it,
  // and a PASS line reading "0 pin(s) agree with their lock" - which reads as
  // agreement rather than as nothing compared.
  const dir = tmp()
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: { 'left-pad': '^1.3.0' } }, null, 2))
  const r = gate(dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /LOCK: PASS \(nothing to grade - no manifest here has a lock beside it\)/)
  assert.match(r.out, /skipped: package\.json has no package-lock\.json - not graded/)
  assert.doesNotMatch(r.out, /0 pin\(s\) agree/)
})

test('a root pair is graded when both halves exist, and refuses drift (coreforge#480)', () => {
  const dir = tmp()
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: { 'left-pad': '^1.3.0' } }, null, 2))
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({
    name: 'app', version: '1.0.0', lockfileVersion: 3, requires: true,
    packages: { '': { name: 'app', version: '1.0.0', dependencies: { 'left-pad': '^1.3.0' } }, 'node_modules/left-pad': { version: '1.3.0' } },
  }, null, 2))
  const ok = gate(dir)
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /graded: package\.json \+ package-lock\.json/)

  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', dependencies: { 'left-pad': '^2.0.0' } }, null, 2))
  const stale = gate(dir)
  assert.equal(stale.code, 1, stale.out)
  assert.match(stale.out, /package\.json: left-pad wants \^2\.0\.0, package-lock\.json holds 1\.3\.0/)
})

test('a nested web.root is where the second pair lives (#477)', () => {
  const dir = tmp()
  writeFileSync(join(dir, 'site.config.js'), "module.exports = { web: { mode: 'external', root: 'app' } }\n")
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', devDependencies: { prestruct: '1.8.0' } }, null, 2))
  writeFileSync(join(dir, 'app', 'package-lock.json'), JSON.stringify({
    name: 'app', version: '1.0.0', lockfileVersion: 3, requires: true,
    packages: { '': { name: 'app', version: '1.0.0', devDependencies: { prestruct: '1.8.0' } }, 'node_modules/prestruct': { version: '1.8.0' } },
  }, null, 2))
  const r = gate(dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /graded: app\/package\.json \+ app\/package-lock\.json/)
  assert.doesNotMatch(r.out, /graded: web\/package/)
})


test('a lock with no manifest is named too (coreforge#480)', () => {
  const dir = tmp()
  mkdirSync(join(dir, 'web'))
  writeFileSync(join(dir, 'web', 'package-lock.json'), JSON.stringify({ name: 's', version: '1.0.0', lockfileVersion: 3, packages: {} }, null, 2))
  const r = gate(dir)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /skipped: web\/package-lock\.json has no web\/package\.json - not graded/)
})

test('a spec the gate cannot read is named as unchecked, not passed as checked', () => {
  const r = gate(pair({ manifest: { dep: 'file:../dep' }, locked: {} }))
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /LOCK: PASS \(0 pin\(s\) agree with their lock; 1 spec\(s\) not read \(web\/package\.json: dep@file:\.\.\/dep\)\)/)
})

// The 1.1.x shape: a manifest one pin behind the shell, with a lock that
// agrees with the manifest - so nothing local notices the drift until a clean
// install reads the pair.
function behindTheShell() {
  const dir = join(tmp(), 'site')
  const created = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'locksite', '--url', 'https://locksite.example', '--repo', 'https://github.com/example/locksite'], { cwd: REPO, encoding: 'utf8' })
  assert.equal(created.status, 0, created.stdout + created.stderr)
  const webPkgPath = join(dir, 'web', 'package.json')
  const webPkg = JSON.parse(readFileSync(webPkgPath, 'utf8'))
  webPkg.devDependencies = { prestruct: '1.6.0' }
  writeFileSync(webPkgPath, JSON.stringify(webPkg, null, 2) + '\n')
  const lockOf = spawnSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: join(dir, 'web'), encoding: 'utf8' })
  assert.equal(lockOf.status, 0, lockOf.stdout + lockOf.stderr)
  const stale = JSON.parse(readFileSync(join(dir, 'web', 'package-lock.json'), 'utf8'))
  assert.equal(stale.packages['node_modules/prestruct'].version, '1.6.0')
  assert.equal(gate(dir).code, 0, 'the fixture starts consistent: manifest and lock agree')
  return { dir, webPkgPath }
}

test('update refreshes the lock when it moves a pin', () => {
  const { dir, webPkgPath } = behindTheShell()
  const updated = spawnSync(process.execPath, [CLI, 'update', dir], { cwd: REPO, encoding: 'utf8' })
  assert.equal(updated.status, 0, updated.stdout + updated.stderr)
  assert.match(updated.stdout, /merged: web\/package\.json: .*devDependencies\.prestruct=1\.8\.0/)
  assert.match(updated.stdout, /lockRefreshed: web\/package\.json/)

  const lock = JSON.parse(readFileSync(join(dir, 'web', 'package-lock.json'), 'utf8'))
  assert.equal(lock.packages['node_modules/prestruct'].version, '1.8.0', 'the lock moved with the pin')
  assert.equal(JSON.parse(readFileSync(webPkgPath, 'utf8')).devDependencies.prestruct, '1.8.0')
  assert.equal(gate(dir).code, 0, 'a clean npm ci would accept the tree the update left behind')
})

test('a lock that cannot be refreshed is named, never silently skipped', () => {
  const { dir } = behindTheShell()
  // npm absent: an empty PATH is the real shape of a tree built without it.
  const noNpm = join(tmp(), 'bin')
  mkdirSync(noNpm)
  const updated = spawnSync(process.execPath, [CLI, 'update', dir], { cwd: REPO, encoding: 'utf8', env: { ...process.env, PATH: noNpm } })
  assert.equal(updated.status, 0, updated.stdout + updated.stderr)
  assert.match(updated.stdout, /lockStale: web\/package\.json \(ENOENT\)/)
  assert.match(updated.stdout, /next: a pin moved but its lock could not be refreshed/)
  const lock = JSON.parse(readFileSync(join(dir, 'web', 'package-lock.json'), 'utf8'))
  assert.equal(lock.packages['node_modules/prestruct'].version, '1.6.0', 'the lock is untouched, not half-written')
  assert.equal(gate(dir).code, 1, 'and the gate refuses the pair the update left behind')
})
