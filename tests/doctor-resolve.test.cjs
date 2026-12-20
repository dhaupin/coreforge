'use strict'

// tests/doctor-resolve.test.cjs - `doctor --resolve` probes docs.url (coreforge#322).
//
// Every gate reads docs.url for CONSISTENCY: is it an origin, does it agree
// with docs.host, do the links carry the mount. None of them ask whether the
// host serves anything, so a stamped site shipped a 404 docs link with the
// whole battery green - found on backstruct, by visiting the URL. The probe is
// opt-in (the family keeps the network out of a battery by default) and lives
// in doctor, the verb that answers "is this tree actually OK".
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn, spawnSync } = require('node:child_process')
const { createServer } = require('node:http')
const { mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')

const ROOT = resolve(__dirname, '..')
const CLI = join(ROOT, 'bin/coreforge.mjs')

function stamp(dir, docsUrl) {
  return spawnSync(process.execPath, [
    CLI, 'create', '--dir', dir, '--name', 'qasite', '--url', 'https://qasite.example.com', '--repo', 'qasite/qasite',
    '--author', 'QA Bot', '--npm', 'qasite', '--tagline', 'A QA site',
    '--description', 'A QA site stamped from the shell template to prove the whole ladder runs end to end.',
    '--docsHost', docsUrl, '--docsUrl', docsUrl, '--docsBaseurl', '', '--docs-only',
  ], { encoding: 'utf8' })
}

// The server lives in THIS process, so the CLI has to be spawned
// asynchronously: spawnSync would block the event loop that accepts the
// connection, and the probe would time out against its own test.
function runAsync(args, cwd) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd })
    let out = ''
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { out += d })
    child.on('close', (status) => done({ status, out }))
  })
}

// A one-route server on an ephemeral port: the docs URL a stamp would carry if
// the host were real. `status` decides what the probe sees.
async function serve(status, body = 'ok') {
  const server = createServer((req, res) => { res.writeHead(status); res.end(body) })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { server, url: `http://127.0.0.1:${server.address().port}` }
}

for (const [label, status, expectPass] of [
  ['a host that serves the path', 200, true],
  ['a host that answers 404 on every path', 404, false],
]) {
  test(`doctor --resolve reports ${label}`, async () => {
    const { server, url } = await serve(status)
    const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-resolve-')), 'site')
    try {
      const created = stamp(dir, url)
      assert.equal(created.status, 0, created.stdout + created.stderr)
      const doc = await runAsync([CLI, 'doctor', '--resolve', dir], dir)
      const out = doc.out
      if (expectPass) {
        assert.match(out, /DOCS RESOLVE: PASS \(200 /, out)
        assert.equal(doc.status, 0, out)
      } else {
        assert.match(out, /FAIL docs\.url http:\/\/127\.0\.0\.1:\d+ answered 404 - the docs lane must serve this path/, out)
        assert.equal(doc.status, 1, out)
      }
    } finally {
      server.close()
      rmSync(join(dir, '..'), { recursive: true, force: true })
    }
  })
}

test('without --resolve the probe is a named skip, not a silent pass', () => {
  const dir = join(mkdtempSync(join(tmpdir(), 'coreforge-resolve-')), 'site')
  try {
    const created = stamp(dir, 'https://docs.qasite.example.com')
    assert.equal(created.status, 0, created.stdout + created.stderr)
    const doc = spawnSync(process.execPath, [CLI, 'doctor', dir], { cwd: dir, encoding: 'utf8' })
    const out = doc.stdout + doc.stderr
    assert.doesNotMatch(out, /DOCS RESOLVE/, out)
    assert.match(out, /doctor: 0 fail\(s\) - PASS/, out)
  } finally {
    rmSync(join(dir, '..'), { recursive: true, force: true })
  }
})
