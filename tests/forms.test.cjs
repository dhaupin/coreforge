'use strict'

// tests/forms.test.cjs - the field system's gate, both ways.
//
// R2's contract is that a control opts into the shell's styling: the field
// system, or a bespoke class `styles.css` declares. The failure it refuses is
// naked browser chrome, which no theme can reach.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')

const ROOT = resolve(dirname(__filename), '..')
const GATE = join(ROOT, 'lib', 'gates', 'check-forms.cjs')

function run({ styles = '.control { color: var(--ink); }\n', jsx }) {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-forms-'))
  mkdirSync(join(root, 'web', 'src', 'pages'), { recursive: true })
  writeFileSync(join(root, 'web', 'src', 'styles.css'), styles)
  writeFileSync(join(root, 'web', 'src', 'pages', 'Form.jsx'), jsx)
  const res = spawnSync(process.execPath, [GATE, '--root', root], { encoding: 'utf8' })
  rmSync(root, { recursive: true, force: true })
  return res
}

test('the live tree passes (every control opts in)', () => {
  const res = spawnSync(process.execPath, [GATE], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(res.status, 0, res.stderr)
  assert.match(res.stdout, /FORMS: PASS/)
})

test('a bare input fails by name', () => {
  const res = run({ jsx: 'export default function F() { return <input type="email" /> }\n' })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /Form\.jsx:1: bare <input> - wrap it in \.field/)
})

test('a control carrying a class styles.css declares passes', () => {
  const res = run({ jsx: 'export default function F() { return <textarea className="control" rows={4} /> }\n' })
  assert.equal(res.status, 0, res.stderr)
})

test('a control carrying a class nothing declares fails by name', () => {
  const res = run({ jsx: 'export default function F() { return <select className="mystery"><option>a</option></select> }\n' })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /<select> carries no class styles\.css declares/)
})

test('a hidden input is exempt (it renders nothing)', () => {
  const res = run({ jsx: 'export default function F() { return <input type="hidden" name="token" /> }\n' })
  assert.equal(res.status, 0, res.stderr)
})

test('a control rule with width:100% and no border-box fails by name', () => {
  const res = run({
    styles: '.control { width: 100%; padding: 12px; border: 1px solid var(--line); }\n',
    jsx: 'export default function F() { return <input className="control" /> }\n',
  })
  assert.equal(res.status, 1)
  assert.match(res.stderr, /sets width:100% without box-sizing: border-box/)
})

test('the same rule with border-box passes', () => {
  const res = run({
    styles: '.control { box-sizing: border-box; width: 100%; padding: 12px; }\n',
    jsx: 'export default function F() { return <input className="control" /> }\n',
  })
  assert.equal(res.status, 0, res.stderr)
})
