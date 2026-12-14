'use strict'

// The identity file's module shape belongs to the tree, not to the shell.
//
// A module tree writes `export default`; a commonjs tree writes
// `module.exports` (eyestruct's tool half is CJS, so its root is commonjs and
// its web lane is a module). Node picks the loader from the nearest
// package.json `type`, so the wrong shape is a parse error at import - and
// before this reader existed, `sync` died on a raw stack and `check` reported
// `MOUNT: FAIL (Unexpected token 'export')`, naming neither the file nor the
// fix (coreforge#218).
//
// Also pinned: `--root <dir>` reaches the tree it names. The dispatcher used
// to resolve the target from the positional only, so `check --root <tree>`
// silently checked the cwd.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const REPO_ROOT = resolve(dirname(__filename), '..')
const CLI = join(REPO_ROOT, 'bin', 'coreforge.mjs')
const { loadSiteConfig } = require('../lib/root.cjs')

const dirs = []
test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }) })

function tree(name, type, body) {
  const dir = mkdtempSync(join(tmpdir(), `coreforge-${name}-`))
  dirs.push(dir)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, type }))
  writeFileSync(join(dir, 'site.config.js'), body)
  return dir
}

const ESM = 'export default { name: "shaped", url: "https://shaped.example" }\n'
const CJS = 'module.exports = { name: "shaped", url: "https://shaped.example" }\n'

test('a module tree loads its export default', async () => {
  const dir = tree('esm', 'module', ESM)
  assert.equal((await loadSiteConfig(dir)).name, 'shaped')
})

test('a commonjs tree loads its module.exports', async () => {
  const dir = tree('cjs', 'commonjs', CJS)
  assert.equal((await loadSiteConfig(dir)).name, 'shaped')
})

test('an ESM config in a commonjs tree refuses by name, with the fix', async () => {
  const dir = tree('cjs-esm', 'commonjs', ESM)
  await assert.rejects(() => loadSiteConfig(dir), (e) => {
    assert.match(e.message, /coreforge_config_esm_in_cjs_tree/)
    assert.ok(e.message.includes(join(dir, 'site.config.js')), 'names the file')
    assert.match(e.message, /module\.exports/)
    return true
  })
})

test('a CJS config in a module tree refuses by name, with the fix', async () => {
  const dir = tree('esm-cjs', 'module', CJS)
  await assert.rejects(() => loadSiteConfig(dir), (e) => {
    assert.match(e.message, /coreforge_config_cjs_in_esm_tree/)
    assert.match(e.message, /export default/)
    return true
  })
})

test('--root reaches the tree it names, not the cwd', () => {
  const dir = tree('cjs-esm-cli', 'commonjs', ESM)
  const out = spawnSync(process.execPath, [CLI, 'check', '--root', dir], {
    cwd: REPO_ROOT, encoding: 'utf8',
  })
  assert.notEqual(out.status, 0, 'a tree the shell cannot load is not green')
  assert.match(out.stdout + out.stderr, /coreforge_config_esm_in_cjs_tree/)
  assert.ok((out.stdout + out.stderr).includes(join(dir, 'site.config.js')),
    'the gate read the tree --root named, not the dogfood')
})

test('create shapes the identity file for the commonjs tree it lands in', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-create-cjs-'))
  dirs.push(dir)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'cjs-host', type: 'commonjs' }))
  writeFileSync(join(dir, 'site.json'), JSON.stringify({
    name: 'cjs-host', url: 'https://cjs-host.example', repo: 'https://github.com/example/cjs-host',
  }))
  const out = spawnSync(process.execPath, [CLI, 'create', dir], { encoding: 'utf8' })
  assert.equal(out.status, 0, out.stdout + out.stderr)

  const cfg = readFileSync(join(dir, 'site.config.js'), 'utf8')
  assert.match(cfg, /module\.exports = \{/, 'the file matches the tree package.json says commonjs')
  assert.ok(!cfg.includes('export default {'), 'no ESM export in a commonjs tree')
  assert.equal((await loadSiteConfig(dir)).name, 'cjs-host')
})
