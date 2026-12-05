#!/usr/bin/env node
'use strict'

// check-contrast - the theme pack's colors must be readable, not just present.
// theme:check proves a token exists and both halves ship; it never asked
// whether ink on paper is legible. This gate asserts WCAG AA (4.5:1) for the
// four text pairs the layout actually renders, in every surface: the base
// dark and light, plus each scheme's two halves, resolved the way the cascade
// resolves them (a scheme inherits the half it does not override).
//
// It found a real violation on its first run: golden hour's light accent was
// 4.09:1 on its paper and its button text 3.91:1 on the accent. Both are fixed
// in the pack; the gate is why they cannot come back.

const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const PACK = flag('--pack') || 'default'
const MIN = 4.5

const PAIRS = [
  ['ink', 'paper'],
  ['ink-soft', 'paper'],
  ['accent', 'paper'],
  ['accent-contrast', 'accent'],
]

function channel(x) {
  return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}
function luminance(hex) {
  const h = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`not a 6-digit hex: ${hex}`)
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16) / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function ratio(fg, bg) {
  const a = luminance(fg)
  const b = luminance(bg)
  const [hi, lo] = a > b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}

function tokensOf(body) {
  const out = {}
  for (const m of body.matchAll(/--([a-z-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  return out
}

// Resolve the pack into the surfaces a visitor can actually see: the base
// pair plus every scheme, each with the light half layered over the base
// light (and the dark half over the base dark) - the cascade's own rule.
function surfaces(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let base = {}
  let light = {}
  const schemes = new Map()
  for (const m of bare.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sel = m[1].trim()
    const toks = tokensOf(m[2])
    if (sel === ':root') Object.assign(base, toks)
    else if (sel === 'html[data-theme="light"]') Object.assign(light, toks)
    else {
      const s = sel.match(/html\[data-scheme="([a-z0-9-]+)"\](?:\[data-theme="light"\])?/)
      if (!s) continue
      const isLight = sel.includes('data-theme="light"')
      const key = `${s[1]}-${isLight ? 'light' : 'dark'}`
      schemes.set(key, { ...(schemes.get(key) || {}), ...toks, __light: isLight, __name: s[1] })
    }
  }
  const out = { 'base-dark': { ...base }, 'base-light': { ...base, ...light } }
  for (const [key, toks] of schemes) {
    const { __light, __name, ...own } = toks
    out[key] = { ...(__light ? light : base), ...own }
  }
  return out
}

import('../theme-pack.mjs')
  .then(({ readThemePack }) => {
    const all = surfaces(readThemePack(ROOT, PACK))
    const problems = []
    let lowest = { ratio: Infinity }
    for (const [surface, toks] of Object.entries(all)) {
      for (const [fg, bg] of PAIRS) {
        if (!toks[fg] || !toks[bg]) {
          problems.push(`${surface}: missing --${fg} or --${bg}`)
          continue
        }
        const r = ratio(toks[fg], toks[bg])
        if (r < lowest.ratio) lowest = { ratio: r, surface, pair: `${fg}/${bg}` }
        if (r < MIN) problems.push(`${surface}: ${fg}/${bg} is ${r.toFixed(2)}:1, below AA ${MIN}:1`)
      }
    }
    if (problems.length) {
      console.error(`CONTRAST: FAIL (${PACK}: ${problems.length} pair(s) below AA)`)
      for (const p of problems) console.error('  ' + p)
      process.exit(1)
    }
    console.log(`CONTRAST: PASS (${PACK}: ${Object.keys(all).length} surface(s), ${PAIRS.length} pairs each, lowest ${lowest.ratio.toFixed(2)}:1 (${lowest.surface} ${lowest.pair}))`)
  })
  .catch((e) => {
    console.error(`CONTRAST: FAIL (${e.message})`)
    process.exit(1)
  })
