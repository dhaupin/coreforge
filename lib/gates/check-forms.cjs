#!/usr/bin/env node
'use strict'

// check-forms - a control in a site surface must opt into the shell's styling.
// Naked browser chrome is the failure this catches: an `<input>` with no shell
// class renders with the OS's own padding, radius, and focus ring, and no
// theme can reach it. The field system (`.field` + `.field__control`) is the
// opt-in; a bespoke control that the shell styles (the paint-scheme select) is
// the other. Either way the class must be one `styles.css` actually declares.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))

const styles = path.join(ROOT, 'web', 'src', 'styles.css')
const declared = new Set()
if (fs.existsSync(styles)) {
  for (const m of fs.readFileSync(styles, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][a-z0-9_-]*)/g)) declared.add(m[1])
}

const problems = []
let checked = 0
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.jsx')) sweep(p)
  }
}

function sweep(file) {
  const text = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file)
  for (const m of text.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const attrs = m[2]
    if (/type\s*=\s*["']hidden["']/.test(attrs)) continue
    checked++
    const line = text.slice(0, m.index).split('\n').length
    const cls = attrs.match(/className\s*=\s*(\{[^}]*\}|"[^"]*"|'[^']*')/)
    if (!cls) {
      problems.push(`${rel}:${line}: bare <${m[1]}> - wrap it in .field or give it a shell class`)
      continue
    }
    const names = [...cls[1].matchAll(/[a-zA-Z][a-zA-Z0-9_-]*/g)].map((x) => x[0])
    if (!names.some((n) => declared.has(n))) {
      problems.push(`${rel}:${line}: <${m[1]}> carries no class styles.css declares (${cls[1]})`)
    }
  }
}

if (fs.existsSync(path.join(ROOT, 'web', 'src'))) walk(path.join(ROOT, 'web', 'src'))

if (problems.length) {
  console.error(`FORMS: FAIL (${problems.length} unstyled control(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`FORMS: PASS (${checked} control(s) in site surfaces, all opted into the shell's styling)`)
