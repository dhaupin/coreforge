'use strict'

// tests/publish-verify-legs.test.cjs - the --pypi and --crates legs against a
// real HTTP server. No mocks: the script fetches, hashes, and refuses.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const execFileAsync = promisify(execFile)
const { createHash } = require('node:crypto')
const { createServer } = require('node:http')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const SCRIPT = resolve(__dirname, '..', 'lib', 'verify-release.cjs')
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const SDIST = Buffer.from('sdist bytes')
const WHEEL = Buffer.from('wheel bytes')
const CRATE = Buffer.from('crate bytes')

function serve(routes) {
  return new Promise((done) => {
    const server = createServer((req, res) => {
      const body = routes[req.url]
      if (!body) {
        res.statusCode = 404
        return res.end('{}')
      }
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(body))
    })
    server.listen(0, '127.0.0.1', () => done(server))
  })
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'coreforge-legs-'))
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '1.2.3' }))
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist', 'demo-1.2.3.tar.gz'), SDIST)
  writeFileSync(join(root, 'dist', 'demo-1.2.3-py3-none-any.whl'), WHEEL)
  writeFileSync(join(root, 'demo-1.2.3.crate'), CRATE)
  return root
}

// The server lives in this process, so the child must be spawned without
// blocking the loop - spawnSync would deadlock the request it is waiting on.
async function run(root, base, args) {
  try {
    const res = await execFileAsync(process.execPath, [SCRIPT, ...args], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, VERIFY_RELEASE_PYPI: base, VERIFY_RELEASE_CRATES: base },
    })
    return { status: 0, stdout: res.stdout, stderr: res.stderr }
  } catch (e) {
    return { status: e.code, stdout: e.stdout || '', stderr: e.stderr || '' }
  }
}

const pypiDoc = (over) => ({
  urls: [
    { filename: 'demo-1.2.3.tar.gz', digests: { sha256: sha(SDIST) } },
    { filename: 'demo-1.2.3-py3-none-any.whl', digests: { sha256: sha(WHEEL) } },
  ],
  ...over,
})

test('pypi: served files that match this build pass', async () => {
  const server = await serve({ '/pypi/demo/1.2.3/json': pypiDoc() })
  const root = fixture()
  try {
    const res = await run(root, `http://127.0.0.1:${server.address().port}`, ['--pypi', 'dist', '--name', 'demo', '--version', '1.2.3'])
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.match(res.stdout, /2 file\(s\) served and identical/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    server.closeAllConnections?.()
    server.close()
  }
})

test('pypi: a digest the registry disagrees with fails by name', async () => {
  const doc = pypiDoc()
  doc.urls[1].digests.sha256 = 'deadbeef'
  const server = await serve({ '/pypi/demo/1.2.3/json': doc })
  const root = fixture()
  try {
    const res = await run(root, `http://127.0.0.1:${server.address().port}`, ['--pypi', 'dist', '--name', 'demo', '--version', '1.2.3'])
    assert.equal(res.status, 1)
    assert.match(res.stdout + res.stderr, /demo-1\.2\.3-py3-none-any\.whl sha256 .* != served deadbeef/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    server.closeAllConnections?.()
    server.close()
  }
})

test('pypi: a served file this build did not produce fails by name', async () => {
  const doc = pypiDoc()
  doc.urls.push({ filename: 'demo-1.2.3-cp39-cp39-manylinux.whl', digests: { sha256: 'x' } })
  const server = await serve({ '/pypi/demo/1.2.3/json': doc })
  const root = fixture()
  try {
    const res = await run(root, `http://127.0.0.1:${server.address().port}`, ['--pypi', 'dist', '--name', 'demo', '--version', '1.2.3'])
    assert.equal(res.status, 1)
    assert.match(res.stdout + res.stderr, /carries demo-1\.2\.3-cp39-cp39-manylinux\.whl that this build did not produce/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    server.closeAllConnections?.()
    server.close()
  }
})

test('crates: the served checksum that matches passes', async () => {
  const server = await serve({ '/api/v1/crates/demo/1.2.3': { version: { checksum: sha(CRATE) } } })
  const root = fixture()
  try {
    const res = await run(root, `http://127.0.0.1:${server.address().port}`, ['--crates', 'demo-1.2.3.crate', '--name', 'demo', '--version', '1.2.3'])
    assert.equal(res.status, 0, res.stdout + res.stderr)
    assert.match(res.stdout, /crates ladder: demo-1\.2\.3\.crate sha256 matches/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    server.closeAllConnections?.()
    server.close()
  }
})

test('crates: a checksum the registry disagrees with fails by name', async () => {
  const server = await serve({ '/api/v1/crates/demo/1.2.3': { version: { checksum: 'deadbeef' } } })
  const root = fixture()
  try {
    const res = await run(root, `http://127.0.0.1:${server.address().port}`, ['--crates', 'demo-1.2.3.crate', '--name', 'demo', '--version', '1.2.3'])
    assert.equal(res.status, 1)
    assert.match(res.stdout + res.stderr, /demo-1\.2\.3\.crate sha256 .* != served deadbeef/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    server.closeAllConnections?.()
    server.close()
  }
})
