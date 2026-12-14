// The ownership contract names files that exist (theme layer R10, T12).
//
// The dogfood listed web/src/fonts.css, consent.js, lexicon.js and four
// components the shell had stopped shipping. A dead entry reads as a promise
// the tree does not keep, so check-ownership refuses one.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')
const GATE = path.join(REPO, 'lib', 'gates', 'check-ownership.mjs')
const dirs = []
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }) })

test('the live ownership lists are all real paths', () => {
  const out = execFileSync(process.execPath, [GATE], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /OWNERSHIP: PASS \(\d+ site-owned \+ \d+ shell-owned path\(s\) exist\)/)
})

test('the retired hooks are gone from the list', () => {
  const src = fs.readFileSync(path.join(REPO, 'lib', 'ownership.mjs'), 'utf8')
  for (const dead of ['web/src/fonts.css', 'web/src/consent.js', 'web/src/lexicon.js',
    'ConsentBanner.jsx', 'Email.jsx', 'Inline.jsx', 'ShareButton.jsx']) {
    assert.equal(src.includes(dead), false, `${dead} must not be listed`)
  }
})

test('a dead entry bites', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-own-'))
  dirs.push(dir)
  // The whole lib/ tree, not a file list: a gate that grows a module should
  // not fail a fixture that predates it.
  fs.cpSync(path.join(REPO, 'lib'), path.join(dir, 'lib'), { recursive: true })
  const own = fs.readFileSync(path.join(REPO, 'lib', 'ownership.mjs'), 'utf8')
    .replace('export const SITE_OWNED_PREFIXES', "SITE_OWNED_EXACT.add('web/src/fonts.css')\nexport const SITE_OWNED_PREFIXES")
  fs.writeFileSync(path.join(dir, 'lib', 'ownership.mjs'), own)
  let code = 0, out = ''
  try { out = execFileSync(process.execPath, [path.join(dir, 'lib', 'gates', 'check-ownership.mjs'), '--root', REPO], { encoding: 'utf8' }) }
  catch (e) { code = e.status ?? 1; out = (e.stdout || '') + (e.stderr || '') }
  assert.equal(code, 1)
  assert.match(out, /site-owned path does not exist: web\/src\/fonts\.css/)
})

test('a .gitignore is the site\'s, so update never stages one', () => {
  const { ownership } = require('../lib/ownership.mjs')
  for (const rel of ['.gitignore', 'web/.gitignore', 'packs/.gitignore']) {
    assert.equal(ownership(rel), 'site', `${rel} is a per-repo fact`)
  }
})
