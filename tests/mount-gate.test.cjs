'use strict'

// The mount gate, run as a gate. contracts.test.cjs asserted only that
// lib/gates/check-mount.cjs EXISTS, so the rule itself - a root-absolute asset
// reference breaks under a subpath - could have stopped firing with every leg
// green. That is the shape tests/gate-reach.test.cjs now refuses for every
// gate: a file is not a rule.

const test = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const GATE = path.join(__dirname, '..', 'lib', 'gates', 'check-mount.cjs')

function fixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-mount-'))
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, body)
  }
  return dir
}

const config = (mount = "mount: { path: '/acme/', mode: 'path' }") =>
  `export default {\n  name: 'Acme',\n  ${mount},\n}\n`

// resolveRoot() falls back to the gate's OWN tree, so the gate is told which
// tree to audit - the same `--root` the battery passes.
function run(dir) {
  const r = spawnSync(process.execPath, [GATE, '--root', dir], { encoding: 'utf8' })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

test('a %BASE_URL% asset reference passes under any mount', () => {
  const dir = fixture({
    'site.config.js': config(),
    'web/vite.config.js': 'export default { base: "/acme/" }\n',
    'web/index.html': '<link href="%BASE_URL%icon.svg" rel="icon">\n',
  })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /MOUNT: PASS \(\/acme\//)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a root-absolute asset reference is refused by file and url', () => {
  const dir = fixture({
    'site.config.js': config(),
    'web/vite.config.js': 'export default { base: "/acme/" }\n',
    'web/index.html': '<link href="/icon.svg" rel="icon">\n',
  })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /MOUNT: FAIL/)
    assert.match(r.out, /web\/index\.html: root-absolute \/icon\.svg \(use %BASE_URL% or the mount\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a protocol-relative asset is the CDN, not the mount', () => {
  const dir = fixture({
    'site.config.js': config(),
    'web/vite.config.js': 'export default { base: "/acme/" }\n',
    'web/index.html': '<script src="//cdn.example/x.js"></script>\n',
  })
  try {
    const r = run(dir)
    assert.equal(r.code, 0, r.out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a missing mount and a vite config with no base are both named', () => {
  const dir = fixture({
    'site.config.js': config('mount: {}'),
    'web/vite.config.js': 'export default {}\n',
  })
  try {
    const r = run(dir)
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, /site\.config\.mount\.path is required/)
    assert.match(r.out, /web\/vite\.config\.js has no base \(the mount\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
