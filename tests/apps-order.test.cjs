// The apps roster's declared order (theme layer R10 side quest: one sort rule).
//
// Two lists can share a curated order without sharing a membership: the org's
// projects folder and a site's apps menu. Array position cannot express that,
// so an entry may declare a sparse `order`. Once one does, the list is a
// contract: all or nothing, unique, ascending, integer.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-apps.mjs')
const dirs = []
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

function run(apps) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-apps-'))
  dirs.push(dir)
  fs.writeFileSync(path.join(dir, 'site.config.js'), `export default { name: 'Fixture', apps: ${JSON.stringify(apps)} }\n`)
  try {
    return { code: 0, out: execFileSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}
const app = (id, order) => (order === undefined ? { id, name: id, url: `https://${id}.example` } : { order, id, name: id, url: `https://${id}.example` })

test('the live roster is ordered', () => {
  const out = execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /APPS: PASS \(20 app\(s\), ordered 10\.\.200\)/)
})

test('a declared, ascending, unique list passes', () => {
  const r = run([app('a', 10), app('b', 20), app('c', 30)])
  assert.equal(r.code, 0, r.out)
})

test('a list with no declared order passes untouched (opt-in)', () => {
  const r = run([app('a'), app('b')])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /no declared order/)
})

test('a duplicate order fails', () => {
  const r = run([app('a', 10), app('b', 10)])
  assert.equal(r.code, 1)
  assert.match(r.out, /order 10 is claimed by both "a" and "b"/)
})

test('an array that does not read in its own order fails', () => {
  const r = run([app('a', 20), app('b', 10)])
  assert.equal(r.code, 1)
  assert.match(r.out, /"b" \(order 10\) must come before "a" \(order 20\)/)
})

test('a half-ordered list fails', () => {
  const r = run([app('a', 10), app('b')])
  assert.equal(r.code, 1)
  assert.match(r.out, /every app must declare order once any does \(missing: b\)/)
})

test('a non-integer order fails', () => {
  const r = run([app('a', 10.5), app('b', 20)])
  assert.equal(r.code, 1)
  assert.match(r.out, /order must be a non-negative integer/)
})
