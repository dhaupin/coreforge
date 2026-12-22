'use strict'

// tests/web-external.test.cjs - issue #464: an app that brings its own web half.
//
// Gistory is an app, not a landing page: `src/App.tsx` + `AppLayout`, hash routes
// beside prerendered ones, its own `ssr.config.js` (appLayoutPath, a JSON-LD
// builder), a service worker, and `functions/`. `web: { mode: 'external' }` is
// the switch: the shell keeps the identity, the docs lane, the publish/release
// lanes and the output audits, and stops writing or judging the web source.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join, dirname, resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const { classify, ownership } = require('../lib/ownership.mjs')

const REPO = resolve(dirname(__filename), '..')
const CLI = join(REPO, 'bin', 'coreforge.mjs')
const run = (args) => spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' })

const APP_HTML = '<!doctype html>\n<html lang="en"><head><title>App</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n'
const APP_SSR = "import site from './src/site.config.js'\nexport default { siteUrl: site.url, appLayoutPath: './src/AppLayout.tsx', routes: [], buildJsonLd: () => ({}) }\n"
const APP_VITE = "import { defineConfig } from 'vite'\nexport default defineConfig({ build: { outDir: 'dist' } })\n"

function stamp() {
  const dir = mkdtempSync(join(tmpdir(), 'coreforge-web-external-'))
  const r = run([CLI, 'create', '--dir', dir, '--name', 'appprobe', '--url', 'https://appprobe.example.com', '--repo', 'dhaupin/appprobe'])
  assert.equal(r.status, 0, `create failed: ${r.stderr || r.stdout}`)
  return dir
}

function externalize(dir) {
  const cfg = join(dir, 'site.config.js')
  const src = readFileSync(cfg, 'utf8')
  const next = src.replace(/web:\s*\{\s*mode:\s*'shell',?\s*\}/, "web: {\n    mode: 'external',\n  }")
  assert.notEqual(next, src, 'fixture could not flip web.mode')
  writeFileSync(cfg, next)
  writeFileSync(join(dir, 'web', 'index.html'), APP_HTML)
  writeFileSync(join(dir, 'web', 'ssr.config.js'), APP_SSR)
  writeFileSync(join(dir, 'web', 'vite.config.ts'), APP_VITE)
  mkdirSync(join(dir, 'web', 'src', 'app'), { recursive: true })
  writeFileSync(join(dir, 'web', 'src', 'App.tsx'), 'export default function App() { return null }\n')
  const s = run([CLI, 'sync', dir])
  assert.equal(s.status, 0, `sync failed: ${s.stdout}${s.stderr}`)
}

test('the classifier: an external web owns web/ but not the generated views it imports', () => {
  const external = { web: { mode: 'external' } }
  assert.equal(classify('web/index.html', external), 'site')
  assert.equal(classify('web/vite.config.ts', external), 'site')
  assert.equal(classify('web/ssr.config.js', external), 'site')
  assert.equal(classify('web/src/App.tsx', external), 'site')
  // the app imports both, so sync keeps writing them
  assert.equal(classify('web/src/site.config.js', external), 'generated')
  assert.equal(classify('web/src/themes/active.css', external), 'generated')
  // the shell's own mode is unchanged
  assert.equal(classify('web/index.html', { web: { mode: 'shell' } }), 'shell')
  assert.equal(ownership('web/index.html'), 'shell')
})

test('update reports no conflict for the app entry, layout, vite config or ssr adapter', () => {
  const dir = stamp()
  try {
    externalize(dir)
    const r = run([CLI, 'update', dir, '--check'])
    const out = `${r.stdout}${r.stderr}`
    assert.doesNotMatch(out, /conflicts:/, `update must not claim the app's web files:\n${out}`)
    for (const f of ['web/index.html', 'web/ssr.config.js', 'web/vite.config.ts', 'web/src/App.tsx']) {
      assert.ok(!out.includes(f), `${f} must not appear in the update report:\n${out}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('sync leaves the app paper, boot and manifest alone and still writes the identity view', () => {
  const dir = stamp()
  try {
    externalize(dir)
    // the app owns these three; a byte that differs must not be called drift
    writeFileSync(join(dir, 'web', 'src', 'theme-paper.js'), 'export const paper = { app: true }\n')
    writeFileSync(join(dir, 'web', 'public', 'theme-boot.js'), '// the app boots itself\n')
    writeFileSync(join(dir, 'web', 'public', 'site.webmanifest'), '{"name":"app"}\n')
    const r = run([CLI, 'sync', '--check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, `sync --check must pass on an external web:\n${out}`)
    assert.doesNotMatch(out, /theme-paper\.js|theme-boot\.js|site\.webmanifest/)
    assert.equal(readFileSync(join(dir, 'web', 'src', 'theme-paper.js'), 'utf8'), 'export const paper = { app: true }\n')
    // the identity view the app imports is still the shell's projection
    const view = readFileSync(join(dir, 'web', 'src', 'site.config.js'), 'utf8')
    assert.match(view, /appprobe/, 'the identity view still carries the site identity')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('check names the skip and stays green: the app tree is complete', () => {
  const dir = stamp()
  try {
    externalize(dir)
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.equal(r.status, 0, `an external web tree must pass its gates:\n${out}`)
    assert.match(out, /web\.mode is external - the web-source gates are skipped/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a web.mode that is neither shell nor external is refused by name', () => {
  const dir = stamp()
  try {
    const cfg = join(dir, 'site.config.js')
    writeFileSync(cfg, readFileSync(cfg, 'utf8').replace(/mode:\s*'shell'/, "mode: 'app'"))
    const r = run([CLI, 'check', dir])
    const out = `${r.stdout}${r.stderr}`
    assert.notEqual(r.status, 0)
    assert.match(out, /web\.mode must be 'shell' or 'external', got "app"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
