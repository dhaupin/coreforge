'use strict'

// The route table gate: site.config.routes (the sitemap) and
// web/src/pages/routes.jsx (the client table) must agree - and each path must be
// one a request can reach. The comparison alone reported a malformed path as
// "missing from routes.jsx", which sends the reader to add a route that can
// never work, and it could not see a path listed twice.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-routes.cjs')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')

function stamp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-routes-'))
  const r = spawnSync(process.execPath, [CLI, 'create', dir, '--name', 'Route Probe', '--url', 'https://route.test', '--repo', 'dhaupin/route-probe'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
  return dir
}

// Insert a route at the head of the config's own list: the stamp's routes stay,
// so the gate still has a table to compare.
function addRoute(dir, line) {
  const file = path.join(dir, 'site.config.js')
  const text = fs.readFileSync(file, 'utf8')
  const at = text.indexOf('  routes: [\n') + '  routes: [\n'.length
  fs.writeFileSync(file, text.slice(0, at) + line + text.slice(at))
}

const run = (dir) => spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' })

test('a stamped tree agrees with itself', () => {
  const dir = stamp()
  try {
    const r = run(dir)
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /ROUTE TABLE: PASS/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a path that is not root-absolute fails at cause, not at the registry', () => {
  const dir = stamp()
  try {
    addRoute(dir, "    { path: 'kit', meta: { title: 'Kit' } },\n")
    const r = run(dir)
    assert.equal(r.status, 1)
    // The old message sent the reader to routes.jsx to add a route that cannot
    // match: the router only ever serves `/kit`.
    assert.match(r.stderr, /site\.config\.js: route path "kit" must be root-absolute/)
    assert.doesNotMatch(r.stderr, /missing from routes\.jsx/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a path listed twice is one page and two sitemap entries', () => {
  const dir = stamp()
  try {
    addRoute(dir, "    { path: '/kit', meta: { title: 'Kit' } },\n    { path: '/kit', meta: { title: 'Kit again' } },\n")
    const r = run(dir)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /site\.config\.js: \/kit is listed twice/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
