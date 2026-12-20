'use strict'

// tests/create-from-tarball.test.cjs - create, from the package a consumer
// actually installs.
//
// The defect this pins: `create` validated the theme against `PKG_ROOT/web/src/
// themes/`, and `npm run check:pack` deliberately keeps `web/` out of the
// tarball. From a checkout the resolver found the theme and every test passed;
// from npm it found nothing and `create` refused its own default theme. A
// fixture that runs create in the repo cannot see that, so this one packs the
// package, extracts it, and stamps from there - the consumer's shape.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { npmPackEnv } = require('./pack-env.cjs')

const REPO = path.join(__dirname, '..')
const dirs = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-tarball-'))
  dirs.push(d)
  return d
}
test.after(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true })
})

const ANSWERS = ['--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme']

/**
 * Pack a snapshot, not the live tree. `npm pack` reads every file it ships, and
 * node:test runs test FILES in parallel - a sibling test planting a fixture
 * inside templates/site/ makes the pack read a half-written file and fail with
 * EOF (the same shape that killed CI on icon-512.png, house rule 10).
 */
function snapshotRepo() {
  const snap = tmp()
  fs.cpSync(REPO, snap, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(REPO, src)
      if (!rel) return true
      return !['node_modules', '.git'].includes(rel.split(path.sep)[0])
    },
  })
  return snap
}

/** Unpack the package the way npm would, minus the dependency install. */
function unpackedPackage() {
  const packDir = tmp()
  const snap = snapshotRepo()
  execFileSync('npm', ['pack', '--pack-destination', packDir, '--silent'], { cwd: snap, stdio: 'pipe', env: npmPackEnv() })
  const tgz = fs.readdirSync(packDir).find((f) => f.endsWith('.tgz'))
  assert.ok(tgz, 'npm pack must mint a tarball')
  const pkg = path.join(tmp(), 'pkg')
  fs.mkdirSync(pkg)
  execFileSync('tar', ['-xzf', path.join(packDir, tgz), '-C', pkg, '--strip-components=1'])
  // The pack is dependency-installed by npm; the repo's node_modules is the
  // same tree it was packed from, so link rather than fetch.
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(pkg, 'node_modules'), 'dir')
  return pkg
}

test('the tarball ships no web/ - the theme it needs lives in the template', () => {
  const pkg = unpackedPackage()
  assert.equal(fs.existsSync(path.join(pkg, 'web')), false, 'check:pack keeps web/ out of the tarball')
  assert.ok(fs.existsSync(path.join(pkg, 'templates/site/web/src/themes/default.css')), 'the template carries the theme')
})

test('create stamps from the packed tarball with its default theme', () => {
  const pkg = unpackedPackage()
  const site = path.join(tmp(), 'site')
  const out = execFileSync(process.execPath, [path.join(pkg, 'bin', 'coreforge.mjs'), 'create', site, ...ANSWERS], { encoding: 'utf8' })
  assert.match(out, /create: wrote \d+ file\(s\)/)
  assert.match(fs.readFileSync(path.join(site, 'site.config.js'), 'utf8'), /pack: 'default'/)
  assert.ok(fs.existsSync(path.join(site, 'web/src/themes/default.css')), 'the stamped site carries the theme it was validated against')
  assert.ok(fs.existsSync(path.join(site, 'web/src/themes/active.css')), 'the generated active.css exists')
})

test('a theme that resolves nowhere still refuses, naming every root it looked in', () => {
  const pkg = unpackedPackage()
  const site = path.join(tmp(), 'site')
  try {
    execFileSync(process.execPath, [path.join(pkg, 'bin', 'coreforge.mjs'), 'create', site, ...ANSWERS, '--theme', 'nope'], { encoding: 'utf8' })
    assert.fail('a theme that resolves to nothing must refuse')
  } catch (e) {
    const out = (e.stdout || '') + (e.stderr || '')
    assert.match(out, /theme "nope" does not resolve/)
    assert.match(out, /packs[\\/]public[\\/]themes[\\/]nope/, 'the package-root candidate is named')
    assert.match(out, /templates[\\/]site[\\/]web[\\/]src[\\/]themes[\\/]nope/, 'the template candidate is named too')
  }
  assert.equal(fs.existsSync(path.join(site, 'site.config.js')), false, 'no tree may be written on a refused choice')
})
