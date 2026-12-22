'use strict'

// tests/shipped-root.test.cjs - the shipped gate audits with the site's own
// poststruct, not the tool's.
//
// The defect this pins: `resolveTool` looked only at TOOL_ROOT/node_modules,
// which is a dependency of a dependency - npm never installs it - so a site
// that followed the gate's own advice ("npm install") stayed red. The site's
// install is the one the site declared, so it wins; the tool's is the fallback
// for a checkout that carries its own devDependency.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-shipped.cjs')
const dirs = []
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-shipped-'))
  dirs.push(d)
  return d
}
test.after(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true })
})

/** A site root with a baked tree and a poststruct the test can identify. */
function site({ withPoststruct = true, marker = 'POSTSTRUCT-FROM-SITE' } = {}) {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'web', 'dist'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'dist', 'index.html'), '<!doctype html><html lang="en"><title>t</title></html>\n')
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'site', devDependencies: { poststruct: '1.5.0' } }, null, 2))
  if (withPoststruct) {
    fs.mkdirSync(path.join(root, 'node_modules', '.bin'), { recursive: true })
    const bin = path.join(root, 'node_modules', '.bin', 'poststruct')
    fs.writeFileSync(bin, `#!/usr/bin/env node\nconsole.log(${JSON.stringify(marker)})\n`)
    fs.chmodSync(bin, 0o755)
  }
  return root
}

const run = (root) => spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })

// The gate falls back to `which poststruct`, and `npm test` puts this repo's
// node_modules/.bin on PATH - so the not-installed branch is only reachable
// with a scrubbed PATH. Without this the test passes alone and fails in the
// suite, which is the worst shape a fixture can have.
const NO_PATH = { ...process.env, PATH: '' }
const runBare = (gate, root) => spawnSync(process.execPath, [gate, '--root', root], { encoding: 'utf8', env: NO_PATH })

// The tool's own install is present in this checkout, so the marker is the
// proof of precedence: the site-local binary is the one that ran.
test('the audit runs the poststruct the site installed, ahead of the tool\'s own', () => {
  const res = run(site())
  assert.equal(res.status, 0, res.stderr + res.stdout)
  assert.match(res.stdout, /POSTSTRUCT-FROM-SITE/, 'the site-local binary is the one that ran')
  assert.match(res.stdout, /SHIPPED: PASS/)
})

// The shell ships its own poststruct pin in devDependencies, and npm publishes
// that field. Reading it as the site's declaration made every fresh stamp fail
// its first build ("declared but not installed") for a package the site never
// asked for.
//
// These two cases run a COPY of the gate from a shell directory with no
// node_modules, which is the installed shape: a checkout always has poststruct
// installed, so the not-installed branch cannot be reached from the repo.
function gateCopy() {
  const tool = path.join(tmp(), 'tool')
  fs.mkdirSync(path.join(tool, 'lib', 'gates'), { recursive: true })
  const copy = path.join(tool, 'lib', 'gates', 'check-shipped.cjs')
  fs.copyFileSync(GATE, copy)
  // the gate reads its flags through the shared reader, so the copy needs the
  // tool's layout, not just the one file
  fs.copyFileSync(path.join(REPO, 'lib', 'gate-flags.cjs'), path.join(tool, 'lib', 'gate-flags.cjs'))
  fs.writeFileSync(path.join(tool, 'package.json'), JSON.stringify({ name: 'coreforge', devDependencies: { poststruct: '1.5.0' } }, null, 2))
  return copy
}

function bakedSite(devDependencies) {
  const root = tmp()
  fs.mkdirSync(path.join(root, 'web', 'dist'), { recursive: true })
  fs.writeFileSync(path.join(root, 'web', 'dist', 'index.html'), '<!doctype html><html lang="en"><title>t</title></html>\n')
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'site', devDependencies }, null, 2))
  return root
}

test('a site that never declared poststruct skips the audit instead of failing', () => {
  const gate = gateCopy()
  const res = runBare(gate, bakedSite({ coreforge: '1.4.0' }))
  assert.equal(res.status, 0, res.stderr + res.stdout)
  assert.match(res.stdout, /SHIPPED: SKIP \(this site does not declare poststruct - npm i -D poststruct@1\.5\.0/)
})

test('a site that declares poststruct and has not installed it still fails, naming it', () => {
  const gate = gateCopy()
  const res = runBare(gate, bakedSite({ poststruct: '1.5.0' }))
  assert.equal(res.status, 1)
  assert.match(res.stderr, /poststruct 1\.5\.0 is declared in this site's package\.json but not installed/)
})
