'use strict'

// tests/docs-tokens.test.cjs - the docs half's tokens resolve too.
//
// `check-tokens` and `check-theme-pack` prove the LANDING declares no values of
// its own and that every scale token its layout reads exists in the pack. The
// docs layout was outside both: it reads ~40 tokens (`--text-15`, `--space-17`,
// `--leading-tight`, ...), and a pack that dropped one would leave that
// declaration invalid - the browser drops it, the docs lane renders a fallback,
// and nothing says so. The layout's own aliases (`--header-height`,
// `--sidebar-width`, `--ink-light`) are declared in its `:root`, so they count
// as declared.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, readdirSync, statSync, existsSync } = require('node:fs')
const { join, dirname, resolve } = require('node:path')

const REPO = resolve(dirname(__filename), '..')
const LAYOUT = join(REPO, 'docs', '_layouts', 'default.html')

const refs = (css) => [...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1])
const decls = (css) => new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))

const packs = [
  ...readdirSync(join(REPO, 'web', 'src', 'themes'))
    .filter((f) => f.endsWith('.css'))
    .map((f) => join(REPO, 'web', 'src', 'themes', f)),
  ...readdirSync(join(REPO, 'packs', 'public'))
    .map((d) => join(REPO, 'packs', 'public', d))
    .filter((d) => statSync(d).isDirectory())
    .map((d) => join(d, 'theme.css'))
    .filter((f) => existsSync(f)),
]

test('every token the docs layout reads is declared by the layout or every pack', () => {
  const layout = readFileSync(LAYOUT, 'utf8')
  const own = decls(layout)
  const wanted = [...new Set(refs(layout))]
  assert.ok(wanted.length > 20, `the layout should read the pack scale, found ${wanted.length}`)
  for (const pack of packs) {
    const declared = new Set([...own, ...decls(readFileSync(pack, 'utf8'))])
    const missing = wanted.filter((t) => !declared.has(t))
    assert.deepEqual(missing, [], `${pack} does not declare: ${missing.join(', ')}`)
  }
})

test('the layout declares no colour of its own', () => {
  // Same rule as the landing (check-tokens): the palette is the pack's. The
  // layout may declare geometry and aliases, never a hex or rgb().
  const layout = readFileSync(LAYOUT, 'utf8')
  const hex = [...layout.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0])
  assert.deepEqual(hex, [], `the docs layout hardcodes colour(s): ${hex.join(', ')}`)
})
