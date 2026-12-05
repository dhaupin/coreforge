'use strict'

// Layout-slot behavior: the shell honors the site's layout.jsx, the gate passes
// on the live tree, and it bites on a string slot or a theme-less custom Nav.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-layout.cjs')

function run(script, cwd = REPO) {
  try {
    return { code: 0, out: execFileSync('node', [script], { cwd, encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

function tempTree(layoutSrc) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-layout-'))
  fs.mkdirSync(path.join(dir, 'lib', 'gates'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'web', 'src', 'pages'), { recursive: true })
  fs.copyFileSync(path.join(REPO, 'site.config.js'), path.join(dir, 'site.config.js'))
  fs.copyFileSync(path.join(REPO, 'lib', 'root.cjs'), path.join(dir, 'lib', 'root.cjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'layout-kit.mjs'), path.join(dir, 'lib', 'layout-kit.mjs'))
  fs.copyFileSync(path.join(REPO, 'lib', 'gates', 'check-layout.cjs'), path.join(dir, 'lib', 'gates', 'check-layout.cjs'))
  fs.writeFileSync(path.join(dir, 'web', 'src', 'pages', 'layout.jsx'), layoutSrc)
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
  return dir
}

test('the shell honors the site layout slots', () => {
  assert.match(fs.readFileSync(path.join(REPO, 'web/src/AppLayout.jsx'), 'utf8'), /siteSlots/)
  assert.match(fs.readFileSync(path.join(REPO, 'web/src/pages/layout.jsx'), 'utf8'), /export const slots/)
})

test('layout:check passes on the live tree', () => {
  const r = run(GATE)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /LAYOUT: PASS/)
})

test('layout:check bites on a string slot', () => {
  const dir = tempTree("export const slots = { Nav: 'not-a-component' }\n")
  const r = run(path.join(dir, 'lib', 'gates', 'check-layout.cjs'), dir)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /LAYOUT: FAIL/)
  fs.rmSync(dir, { recursive: true, force: true })
})

test('layout:check bites on a custom Nav that drops the theme axis', () => {
  const dir = tempTree("import Nav from './x.jsx'\nexport const slots = { Nav: Nav }\n")
  const r = run(path.join(dir, 'lib', 'gates', 'check-layout.cjs'), dir)
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /theme axis/)
  fs.rmSync(dir, { recursive: true, force: true })
})
