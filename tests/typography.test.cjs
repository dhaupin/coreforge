'use strict'

// tests/typography.test.cjs - the shell's type is a token, and the face ships.
//
// The layout named `Inter` first in every stack and never loaded it, so each
// machine rendered its own fallback (DejaVu on Linux, Segoe on Windows) and the
// 800-weight display type came out wide and chunky. The fix is three-part and
// all three are held here: the pack declares the font tokens, the layout reads
// only those tokens, and both lanes ship the one face file.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, existsSync, statSync } = require('node:fs')
const { join, dirname, resolve } = require('node:path')
const { checkThemePack } = require('../lib/theme-pack.mjs')

const REPO = resolve(dirname(__filename), '..')
const read = (rel) => readFileSync(join(REPO, rel), 'utf8')

const FONT_TOKENS = ['--font-sans', '--font-display', '--font-mono', '--leading-display']
const PACKS = ['web/src/themes/default.css', 'packs/public/coreforge-ledger/theme.css']

test('every shipped pack declares the font tokens the layout reads', () => {
  for (const pack of PACKS) {
    const css = read(pack)
    for (const token of FONT_TOKENS) {
      assert.match(css, new RegExp(`${token}\\s*:`), `${pack} must declare ${token}`)
    }
  }
})

test('the pack gate refuses a pack that drops a font token', () => {
  const css = read(PACKS[0]).replace(/\n\s*--font-sans:[^;]+;/, '')
  const result = checkThemePack(css, { layoutCss: read('web/src/styles.css') })
  assert.equal(result.ok, false)
  assert.ok(result.problems.some((p) => p.includes('--font-sans')), result.problems.join('; '))
})

test('the layout names no face of its own: every font-family is a token or the @font-face', () => {
  const files = ['web/src/styles.css', 'web/src/content.css']
  for (const file of files) {
    const css = read(file)
    const raw = [...css.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1].trim())
    for (const value of raw) {
      const isToken = value.startsWith('var(--font-')
      const isFaceDecl = value === '"Inter Variable"'
      const isInherit = value === 'inherit'
      assert.ok(isToken || isFaceDecl || isInherit, `${file}: raw font-family "${value}" - ride a --font-* token`)
    }
  }
  // the docs lane resolves the same face through the baseurl, not a root path
  const layout = read('docs/_layouts/default.html')
  assert.match(layout, /font-family:\s*var\(--font-sans\)/)
  assert.match(layout, /font-family:\s*var\(--font-mono\)/)
  assert.match(layout, /font-family:\s*var\(--font-display\)/)
})

test('the face ships in both lanes, byte-identical, with its licence', () => {
  const web = join(REPO, 'web/public/fonts/inter-var-latin.woff2')
  const docs = join(REPO, 'docs/assets/fonts/inter-var-latin.woff2')
  for (const f of [web, docs, join(REPO, 'web/public/fonts/OFL.txt'), join(REPO, 'docs/assets/fonts/OFL.txt')]) {
    assert.ok(existsSync(f), `${f} must ship`)
    assert.ok(statSync(f).size > 1000, `${f} is a real file`)
  }
  assert.equal(readFileSync(web).compare(readFileSync(docs)), 0, 'the two lane copies must be the same bytes')
})

test('both lanes declare the face and preload it', () => {
  assert.match(read('web/src/styles.css'), /@font-face\s*\{[^}]*font-family:\s*"Inter Variable"/s)
  assert.match(read('web/src/styles.css'), /font-display:\s*swap/)
  assert.match(read('web/index.html'), /rel="preload"[^>]*fonts\/inter-var-latin\.woff2/)
  const layout = read('docs/_layouts/default.html')
  assert.match(layout, /@font-face\s*\{[^}]*"Inter Variable"/s)
  // the docs copy is baseurl-resolved, never a root-absolute /fonts/ path
  assert.match(layout, /url\('\{\{ "\/assets\/fonts\/inter-var-latin\.woff2" \| relative_url \}\}'\)/)
  assert.match(layout, /rel="preload"[^>]*fonts\/inter-var-latin\.woff2/)
})

test('the display scale is a headline, not a poster: no 800-weight display type', () => {
  const css = read('web/src/styles.css')
  const hero = /\.hero h1\s*\{([^}]*)\}/s.exec(css)[1]
  assert.match(hero, /font-family:\s*var\(--font-display\)/)
  assert.match(hero, /font-weight:\s*620/)
  assert.match(hero, /letter-spacing:\s*-0\.03em/)
  assert.match(hero, /text-wrap:\s*balance/)
  // the lander weight is gone from every display rule
  for (const sel of ['.hero h1', '.band-cta h2', '.band-line', '.section h2', '.nf h1']) {
    const body = new RegExp(`${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 's').exec(css)
    assert.ok(body, `${sel} must exist`)
    assert.doesNotMatch(body[1], /font-weight:\s*800/, `${sel} must not carry the poster weight`)
  }
  const layout = read('docs/_layouts/default.html')
  assert.doesNotMatch(layout, /font-weight:\s*800/, 'the docs lane must not carry the poster weight')
})
