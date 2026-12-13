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

// The tool's own install is present in this checkout, so the marker is the
// proof of precedence: the site-local binary is the one that ran.
test('the audit runs the poststruct the site installed, ahead of the tool\'s own', () => {
  const res = run(site())
  assert.equal(res.status, 0, res.stderr + res.stdout)
  assert.match(res.stdout, /POSTSTRUCT-FROM-SITE/, 'the site-local binary is the one that ran')
  assert.match(res.stdout, /SHIPPED: PASS/)
})
