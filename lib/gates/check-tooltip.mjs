#!/usr/bin/env node
/**
 * check-tooltip - the tooltip describes, and it survives a keyboard.
 *
 * WCAG 1.4.13 (content on hover or focus) has three clauses a tooltip can
 * break quietly: it must be dismissible (Escape), it must be persistent (the
 * bubble stays in the DOM, so `aria-describedby` always resolves), and it must
 * not become the trigger's only name. A native `title=` attribute breaks all
 * three and cannot be themed, so an interactive element may not carry one.
 *
 * The hidden state is CSS (`visibility`/`opacity`), never `display: none`:
 * a display:none bubble is dropped from the accessibility tree, which takes
 * the description with it.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { resolveRoot } from '../root.mjs'

const ROOT = resolveRoot()
const SRC = join(ROOT, 'web', 'src')
const TOOLTIP = join(SRC, 'components', 'Tooltip.jsx')
const CSS = join(SRC, 'styles.css')
const problems = []

if (!existsSync(TOOLTIP)) {
  console.error('TOOLTIP: FAIL\n  web/src/components/Tooltip.jsx is missing')
  process.exit(1)
}
// Comments describe the contract, so a check against raw source can pass on
// prose alone (the first version did: the docblock says "Escape dismisses it").
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const jsx = code(readFileSync(TOOLTIP, 'utf8'))
const need = (re, msg) => { if (!re.test(jsx)) problems.push(`Tooltip.jsx: ${msg}`) }
need(/'aria-describedby'/, 'the trigger must be DESCRIBED by the bubble, not labelled (set aria-describedby)')
need(/Escape/, 'Escape must dismiss the bubble (WCAG 1.4.13 dismissible)')
need(/onMouseEnter/, 'the bubble must open on hover')
need(/onFocus/, 'the bubble must open on keyboard focus')
need(/data-open/, 'the open state must be a data attribute the stylesheet can style')
if (/aria-label/.test(jsx)) problems.push('Tooltip.jsx: aria-label on the trigger would replace its own name - describe, do not label')
if (/open\s*&&/.test(jsx)) problems.push('Tooltip.jsx: the bubble must stay in the DOM (a conditional render breaks aria-describedby)')

const css = readFileSync(CSS, 'utf8')
const bubble = css.match(/\.tooltip__bubble\s*\{[^}]*\}/)?.[0] || ''
if (!bubble) problems.push('styles.css: no .tooltip__bubble block')
if (/display:\s*none/.test(bubble)) problems.push('styles.css: .tooltip__bubble hides with display:none (that drops the description from the accessibility tree); use visibility/opacity')
if (!/visibility:\s*hidden/.test(bubble) && !/opacity:\s*0/.test(bubble)) problems.push('styles.css: .tooltip__bubble has no CSS-only hidden state')
if (!/\.tooltip\[data-open\]/.test(css)) problems.push('styles.css: no .tooltip[data-open] open state')
for (const side of ['top', 'bottom', 'left', 'right']) {
  if (!new RegExp(`\\.tooltip__bubble--${side}\\b`).test(css)) problems.push(`styles.css: no .tooltip__bubble--${side} placement (the prop accepts four)`)
}

const walk = (dir) => readdirSync(dir).flatMap((e) => {
  const p = join(dir, e)
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.jsx') ? [p] : []
})
const native = /<(button|a|input|select|textarea)\b[^>]*\stitle=/
for (const file of walk(SRC)) {
  if (file.endsWith('Tooltip.jsx')) continue
  const src = code(readFileSync(file, 'utf8'))
  if (native.test(src)) problems.push(`${file.slice(ROOT.length + 1)}: a native title= on an interactive element is not a tooltip (use <Tooltip>)`)
}

if (problems.length) {
  console.error('TOOLTIP: FAIL')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log('TOOLTIP: PASS (described, dismissible, persistent, CSS-hidden; no native title= on a control)')
