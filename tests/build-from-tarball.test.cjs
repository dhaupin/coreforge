'use strict'

// tests/build-from-tarball.test.cjs - `build` locates its own gates.
//
// The defect this pins: build.mjs ran `node lib/gates/check-head.cjs` with the
// site as the cwd. In a checkout that path exists (the shell IS the site); in
// an installed site it does not, so `coreforge build` died with
// MODULE_NOT_FOUND immediately after a clean web build - the one verb an
// adopter runs first, failing for every npm consumer and for no test here.
//
// The fixture stamps from the packed tarball so the shell's gates live in
// node_modules, which is the shape that broke.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync, execFileSync } = require('node:child_process')
const { npmPackEnv } = require('./pack-env.cjs')

const REPO = path.join(__dirname, '..')
const dirs = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-build-'))
  dirs.push(d)
  return d
}
test.after(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true })
})

function unpackedPackage() {
  const packDir = tmp()
  execFileSync('npm', ['pack', '--pack-destination', packDir, '--silent'], { cwd: REPO, stdio: 'pipe', env: npmPackEnv() })
  const tgz = fs.readdirSync(packDir).find((f) => f.endsWith('.tgz'))
  assert.ok(tgz, 'npm pack must mint a tarball')
  const pkg = path.join(tmp(), 'pkg')
  fs.mkdirSync(pkg)
  execFileSync('tar', ['-xzf', path.join(packDir, tgz), '-C', pkg, '--strip-components=1'])
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(pkg, 'node_modules'), 'dir')
  return pkg
}

/** A site with no engine work of its own: the web build is a no-op. */
function bareSite() {
  const site = path.join(tmp(), 'site')
  fs.mkdirSync(site)
  fs.writeFileSync(path.join(site, 'site.config.js'), 'export default { name: "acme", url: "https://acme.example.com", build: {} }\n')
  fs.writeFileSync(path.join(site, 'package.json'), JSON.stringify({ name: 'acme', private: true, scripts: { 'build:web': 'node -e ""' } }, null, 2))
  // The build verb refuses a tree with no web/ half before it runs anything.
  fs.mkdirSync(path.join(site, 'web'))
  fs.writeFileSync(path.join(site, 'web', 'package.json'), JSON.stringify({ name: 'acme-site', private: true }, null, 2))
  return site
}

test('build runs the shell\'s gates by absolute path, rooted at the site', () => {
  const pkg = unpackedPackage()
  const site = bareSite()
  const res = spawnSync(process.execPath, [path.join(pkg, 'bin', 'coreforge.mjs'), 'build'], { cwd: site, encoding: 'utf8' })
  const out = (res.stdout || '') + (res.stderr || '')
  assert.doesNotMatch(out, /Cannot find module/, 'the gates must resolve from the shell, not from the site')
  assert.match(out, new RegExp(`build: node "${path.join(pkg, 'lib', 'gates').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), 'the gate path is the shell\'s own')
  assert.match(out, new RegExp(`--root "${site.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`), 'the gate is told which tree to audit')
})
