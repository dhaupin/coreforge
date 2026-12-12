'use strict'

// The static profile (#151): a stamped site whose build ships the prerendered
// HTML and no client runtime.
//
// The decision is made once, in the identity file, and everything else derives
// from it: `create --profile static` writes `profile: 'static'`, the ssr.config
// adapter turns that into `hydrate: false` for prestruct, and static-profile:check
// reads the shipped output to prove the promise held. Both directions are worth
// pinning: a landing site must still hydrate, or the flag has become a default.

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const CLI = path.join(REPO, 'bin', 'coreforge.mjs')
const GATE = path.join(REPO, 'lib', 'gates', 'check-static-profile.cjs')
const PROFILE_GATE = path.join(REPO, 'lib', 'gates', 'check-profile.cjs')

const dirs = []
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-static-')); dirs.push(d); return d }
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

const answers = ['--name', 'acme', '--url', 'https://acme.example.com', '--repo', 'https://github.com/acme/acme']

function create(extra = []) {
  const dir = path.join(tmp(), 'site')
  const out = execFileSync(process.execPath, [CLI, 'create', dir, ...answers, ...extra], { cwd: REPO, encoding: 'utf8' })
  return { dir, out }
}

function run(script, dir) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [script, '--root', dir], { encoding: 'utf8' }) }
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || '') }
  }
}

const adapter = (dir) => import(pathToFileURL(path.join(dir, 'web', 'ssr.config.js')).href).then((m) => m.default)

test('create --profile static stamps a site whose engine config ships no client runtime', async () => {
  const r = create(['--profile', 'static'])
  assert.match(fs.readFileSync(path.join(r.dir, 'site.config.js'), 'utf8'), /profile: 'static'/)
  const cfg = await adapter(r.dir)
  assert.equal(cfg.hydrate, false, 'the adapter must derive hydrate: false from the profile')
  assert.match(run(PROFILE_GATE, r.dir).out, /PROFILE: PASS \(static:/)
})

test('every other profile leaves the engine config untouched', async () => {
  const r = create()
  assert.match(fs.readFileSync(path.join(r.dir, 'site.config.js'), 'utf8'), /profile: 'landing'/)
  const cfg = await adapter(r.dir)
  assert.equal('hydrate' in cfg, false, 'a landing site must not carry the static key at all')
})

test('the gate is asleep on a site that is not static', () => {
  const r = create()
  fs.mkdirSync(path.join(r.dir, 'web', 'dist'), { recursive: true })
  fs.writeFileSync(path.join(r.dir, 'web', 'dist', 'index.html'), '<script type="module" src="/assets/index-abc.js"></script>')
  const out = run(GATE, r.dir)
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /gate is asleep/)
})

test('the gate fails a static site that ships a client entry, a bundle, or an island', () => {
  const r = create(['--profile', 'static'])
  const dist = path.join(r.dir, 'web', 'dist')
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true })
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><script type="module" src="/assets/index-abc.js"></script><pre-island data-x="1"></pre-island>')
  fs.writeFileSync(path.join(dist, 'assets', 'index-abc.js'), 'console.log(1)')
  const out = run(GATE, r.dir)
  assert.equal(out.code, 1, out.out)
  assert.match(out.out, /loads a client entry/)
  assert.match(out.out, /pre-island/)
  assert.match(out.out, /is a client bundle/)
})

test('the gate passes a static site whose build stripped the runtime', () => {
  const r = create(['--profile', 'static'])
  const dist = path.join(r.dir, 'web', 'dist')
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true })
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><script src="/theme-boot.js"></script><h1>hi</h1>')
  fs.writeFileSync(path.join(dist, 'assets', 'styles-abc.css'), 'body{color:#000}')
  const out = run(GATE, r.dir)
  assert.equal(out.code, 0, out.out)
  assert.match(out.out, /STATIC-PROFILE: PASS/)
})
