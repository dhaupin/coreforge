'use strict'

// tests/shipped.test.cjs - check-shipped, both ways, against the real tool.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, readFileSync, cpSync, copyFileSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-shipped.cjs')

function fixture(dist) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
  if (dist) {
    mkdirSync(join(root, 'web', 'dist'), { recursive: true })
    for (const [name, html] of Object.entries(dist)) writeFileSync(join(root, 'web', 'dist', name), html)
  }
  return root
}

function run(root, extra = []) {
  const res = spawnSync(process.execPath, [GATE, '--root', root, ...extra], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes once it has been built', (t) => {
  if (!existsSync(join(ROOT, 'web', 'dist', 'index.html'))) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /SHIPPED: PASS/)
})

test('a page with no head fails by the tool it names', () => {
  const res = run(fixture({ 'index.html': '<!doctype html><html><head></head><body><p>bare</p></body></html>' }))
  assert.equal(res.status, 1)
  assert.match(res.stdout, /FAIL index\.html: missing <title>/)
  assert.match(res.stderr, /SHIPPED: FAIL \(poststruct refused the baked tree\)/)
})

test('a tree with no build skips instead of failing', () => {
  const res = run(fixture(null))
  assert.equal(res.status, 0)
  assert.match(res.stdout, /SHIPPED: SKIP \(no web\/dist/)
})

test('the poststruct pin belongs to the audited tree, not the installed tool', () => {
  const tool = mkdtempSync(join(tmpdir(), 'coreforge-shipped-tool-'))
  mkdirSync(join(tool, 'lib', 'gates'), { recursive: true })
  copyFileSync(join(ROOT, 'lib', 'gates', 'check-shipped.cjs'), join(tool, 'lib', 'gates', 'check-shipped.cjs'))
  copyFileSync(join(ROOT, 'lib', 'root.cjs'), join(tool, 'lib', 'root.cjs'))
  writeFileSync(join(tool, 'package.json'), JSON.stringify({
    name: 'coreforge-fixture',
    devDependencies: { poststruct: '1.5.0' },
  }))
  const root = fixture({ 'index.html': '<!doctype html><html><head></head><body></body></html>' })
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'adopter' }))
  const res = spawnSync(process.execPath, [join(tool, 'lib', 'gates', 'check-shipped.cjs'), '--root', root], {
    encoding: 'utf8',
    env: { ...process.env, PATH: '/usr/bin:/bin' },
  })
  rmSync(root, { recursive: true, force: true })
  rmSync(tool, { recursive: true, force: true })
  assert.equal(res.status, 0, res.stdout + res.stderr)
  assert.match(res.stdout, /SHIPPED: SKIP/)
})

// The budget is the whole point of the pin: the prose pack reports at warn, so
// without a budget a filler word is a green build. The fixture is the live
// page with one sentence added, which is exactly the regression the gate is
// supposed to catch, and the second run proves the budget is a knob and not a
// second refusal.
test('a filler word fails at the default budget and passes when the budget allows it', (t) => {
  const live = join(ROOT, 'web', 'dist', 'index.html')
  if (!existsSync(live)) {
    t.skip('no web/dist - the build has not run in this checkout')
    return
  }
  // A copy of the live tree, not a lone page: a fixture with no sitemap or
  // 404 fails for reasons that have nothing to do with the budget.
  const copy = () => {
    const root = mkdtempSync(join(tmpdir(), 'coreforge-shipped-'))
    cpSync(join(ROOT, 'web', 'dist'), join(root, 'web', 'dist'), { recursive: true })
    const page = readFileSync(join(root, 'web', 'dist', 'index.html'), 'utf8').replace('</body>', '<p>We actually shipped it.</p></body>')
    writeFileSync(join(root, 'web', 'dist', 'index.html'), page)
    return root
  }
  const strict = run(copy())
  assert.equal(strict.status, 1, strict.stdout + strict.stderr)
  assert.match(strict.stdout, /WARN index\.html: 1 filler word: "actually"/)
  assert.match(strict.stderr, /1 warning\(s\) over the --max-warnings budget of 0/)
  assert.match(strict.stderr, /SHIPPED: FAIL \(poststruct refused the baked tree\)/)

  const lenient = run(copy(), ['--max-warnings', '1'])
  assert.equal(lenient.status, 0, lenient.stdout + lenient.stderr)
  assert.match(lenient.stdout, /max-warnings 1/)
})
