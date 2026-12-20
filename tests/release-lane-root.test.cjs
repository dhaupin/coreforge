'use strict'

// tests/release-lane-root.test.cjs - the release-lane gate grades the adopter's tree.
//
// The defect this pins: the gate resolved its root as `__dirname/../..`, which
// is the site root in a checkout and the PACKAGE directory once installed - so
// every adopter that ran the gate directly was told `.github/workflows/
// publish.yml: missing` about a file sitting in its own root. `coreforge check`
// hid it by passing --root, which is why nothing here noticed.
//
// The fixture is the packed tarball in a site's node_modules: the shape that
// broke, and the same unpack tests/build-from-tarball.test.cjs uses.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync, execFileSync } = require('node:child_process')
const { npmPackEnv } = require('./pack-env.cjs')

const REPO = path.join(__dirname, '..')
const GATE = path.join('lib', 'gates', 'check-release-lane.cjs')
const dirs = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-lane-'))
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
  const pkg = path.join(tmp(), 'coreforge')
  fs.mkdirSync(pkg)
  execFileSync('tar', ['-xzf', path.join(packDir, tgz), '-C', pkg, '--strip-components=1'])
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(pkg, 'node_modules'), 'dir')
  return pkg
}

/** An installed site: a stamped identity, a lane in its own root, the shell in node_modules. */
function installedSite() {
  const site = tmp()
  fs.writeFileSync(path.join(site, 'site.config.js'), "export default { name: 'laneprobe', url: 'https://laneprobe.example.com' }\n")
  fs.mkdirSync(path.join(site, '.github', 'workflows'), { recursive: true })
  // Deliberately not a lane: the point is that the gate FINDS it and judges it.
  fs.writeFileSync(path.join(site, '.github', 'workflows', 'publish.yml'), 'name: publish\non: {}\n')
  fs.mkdirSync(path.join(site, 'node_modules'))
  fs.renameSync(unpackedPackage(), path.join(site, 'node_modules', 'coreforge'))
  return site
}

test('an installed site is graded on its own publish.yml, not told it is missing', () => {
  const site = installedSite()
  const r = spawnSync(process.execPath, [path.join(site, 'node_modules', 'coreforge', GATE)], { cwd: site, encoding: 'utf8' })
  const out = r.stdout + r.stderr
  assert.doesNotMatch(out, /publish\.yml: missing/, `the gate must find the adopter's lane: ${out.slice(0, 400)}`)
  assert.match(out, /publish\.yml: job "publish" is missing/, 'and it must still judge what it found')
  assert.equal(r.status, 1, 'an empty lane is a failure')
})

test('the shell still grades its own lane', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, GATE)], { cwd: REPO, encoding: 'utf8' })
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`)
  assert.match(r.stdout, /RELEASE LANE: PASS/)
})
