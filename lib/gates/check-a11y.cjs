#!/usr/bin/env node
'use strict'

// check-a11y - the things a page must never forget, answered once in the
// shell: a way past the nav, a way to speak without drawing, and the three
// environments a design usually breaks in (reduced motion, forced colors,
// print).
//
// A surface can forget any of these; the shell cannot. That is the rule this
// gate holds: the skip link and `#main` live in the layout, the guards live in
// the stylesheet, and neither may go missing.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const CSS = path.join(ROOT, 'web', 'src', 'styles.css')
const LAYOUT = path.join(ROOT, 'web', 'src', 'AppLayout.jsx')

const problems = []
const css = fs.existsSync(CSS) ? fs.readFileSync(CSS, 'utf8') : ''
const layout = fs.existsSync(LAYOUT) ? fs.readFileSync(LAYOUT, 'utf8') : ''

if (!css) problems.push('web/src/styles.css is missing')
else {
  if (!/\.sr-only\s*\{/.test(css)) problems.push('styles.css: no .sr-only utility')
  if (!/\.skip-link\s*\{/.test(css)) problems.push('styles.css: no .skip-link style')
  const guards = [...css.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?)\n\}/g)].map((m) => m[1])
  if (!guards.length) problems.push('styles.css: no prefers-reduced-motion guard')
  else if (!guards.some((g) => /animation-duration/.test(g) && /transition-duration/.test(g))) {
    problems.push('styles.css: no reduced-motion guard resets both animation-duration and transition-duration')
  }
  if (!/@media\s*\(forced-colors:\s*active\)/.test(css)) problems.push('styles.css: no forced-colors block')
  if (!/@media\s*print/.test(css)) problems.push('styles.css: no print block')
}

if (!layout) problems.push('web/src/AppLayout.jsx is missing')
else {
  if (!/skip-link/.test(layout)) problems.push('AppLayout.jsx: no skip link')
  if (!/href="#main"/.test(layout)) problems.push('AppLayout.jsx: the skip link does not target #main')
  if (!/<main\s+id="main"/.test(layout)) problems.push('AppLayout.jsx: <main> has no id="main"')
}

if (problems.length) {
  console.error(`A11Y: FAIL (${problems.length} problem(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log('A11Y: PASS (skip link -> #main, .sr-only, reduced motion, forced colors, print)')
