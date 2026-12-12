#!/usr/bin/env node
'use strict'

// check-tokens - the layout reads the pack's scale, never a literal. A theme
// that can retune spacing, radius, type, and motion is only real if the
// layout has no values of its own: one `padding: 9px` left in a class is a
// piece of the design the theme cannot reach.
//
// The sweep covers the declarations a theme owns (spacing, radius, type,
// leading, stacking, motion). Component dimensions - widths, heights, icon
// sizes, breakpoints - are not rhythm and stay literal; CSS custom properties
// cannot cross into a media query anyway.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))

const FILES = ['web/src/styles.css', 'web/src/pages.css', 'web/src/content.css']

const SPACE = /^(padding|margin|gap|row-gap|column-gap|inset|top|right|bottom|left)(-(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?$/
const PROPS = (prop) => SPACE.test(prop) || prop === 'border-radius' || prop === 'font-size' || prop === 'line-height' || prop === 'z-index' || prop === 'transition'

const problems = []
let checked = 0
for (const rel of FILES) {
  const file = path.join(ROOT, rel)
  if (!fs.existsSync(file)) continue
  const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  for (const m of text.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)) {
    const prop = m[1]
    if (!PROPS(prop)) continue
    checked++
    const line = text.slice(0, m.index).split('\n').length
    const value = m[2].trim()
    const bare = value.replace(/var\([^)]*\)/g, '')
    const where = `${rel}:${line}: ${prop}: ${value}`
    if (bare.trim() === '' || /^0(\s|$)/.test(bare.trim())) continue
    if (SPACE.test(prop) || prop === 'border-radius' || prop === 'font-size') {
      if (/\d(px|rem|em)\b/.test(bare)) problems.push(`${where} - use a pack scale token`)
    } else if (prop === 'z-index') {
      if (/^-?\d+$/.test(bare.trim())) problems.push(`${where} - use a --z-* token`)
    } else if (prop === 'line-height') {
      if (/^\d+(\.\d+)?$/.test(bare.trim())) problems.push(`${where} - use a --leading-* token`)
    } else if (prop === 'transition') {
      if (/\d+(\.\d+)?m?s\b/.test(bare) || /\bease(-in|-out)?\b/.test(bare)) problems.push(`${where} - use --dur-* and --ease-* tokens`)
    }
  }
}

if (problems.length) {
  console.error(`TOKENS: FAIL (${problems.length} hardcoded value(s) the theme cannot reach)`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`TOKENS: PASS (${checked} scale declaration(s) across ${FILES.length} stylesheet(s), all tokenized)`)
