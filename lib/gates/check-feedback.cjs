#!/usr/bin/env node
'use strict'

// check-feedback - a busy region must say it is busy, and a page must not
// hand-roll the primitives. Two failures this catches:
//
//   1. a feedback primitive that renders silently (no role="status" /
//      role="progressbar" / aria-live / aria-busy), so a screen reader hears
//      nothing while the page waits;
//   2. a page that writes `className="spinner"` itself instead of importing
//      components/Feedback.jsx - the announcement is the primitive's job, and
//      a copy of the class is a copy that forgot it.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const SRC = path.join(ROOT, 'web', 'src')
const PRIMITIVES = path.join(SRC, 'components', 'Feedback.jsx')
const ANNOUNCES = /role\s*=\s*["'](status|progressbar|alert)["']|aria-live|aria-busy/
const FEEDBACK_CLASS = /\b(spinner|skeleton|progress|empty)\b/

const problems = []
let primitives = 0
let checked = 0

if (!fs.existsSync(PRIMITIVES)) {
  problems.push('web/src/components/Feedback.jsx is missing - the shell ships Spinner/Skeleton/Progress/Empty')
} else {
  const text = fs.readFileSync(PRIMITIVES, 'utf8')
  const starts = [...text.matchAll(/export function (\w+)/g)]
  for (let i = 0; i < starts.length; i++) {
    const name = starts[i][1]
    const body = text.slice(starts[i].index, i + 1 < starts.length ? starts[i + 1].index : text.length)
    primitives++
    if (!ANNOUNCES.test(body)) problems.push(`components/Feedback.jsx: ${name} renders with no announcement (role="status", aria-live, or aria-busy)`)
  }
}

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.jsx') && p !== PRIMITIVES) sweep(p)
  }
}

function sweep(file) {
  const text = fs.readFileSync(file, 'utf8')
  const rel = path.relative(ROOT, file)
  const uses = [...text.matchAll(/className\s*=\s*(\{[^}]*\}|"[^"]*"|'[^']*')/g)]
  const hit = uses.find((m) => FEEDBACK_CLASS.test(m[1]))
  if (!hit) return
  checked++
  if (!/from\s+['"][^'"]*components\/Feedback(\.jsx)?['"]/.test(text)) {
    const line = text.slice(0, hit.index).split('\n').length
    problems.push(`${rel}:${line}: hand-rolled feedback class - import the primitive from components/Feedback.jsx`)
  }
}

if (fs.existsSync(SRC)) walk(SRC)

if (problems.length) {
  console.error(`FEEDBACK: FAIL (${problems.length} problem(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`FEEDBACK: PASS (${primitives} primitive(s) announce, ${checked} page use(s) import the registry)`)
