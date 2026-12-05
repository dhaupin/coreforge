#!/usr/bin/env node
'use strict'

// check-media - a surface never embeds bare.
//
// The failure this refuses is the one a screenshot cannot show: an iframe with
// no title is a hole in the a11y tree, and an embed with no frame shoves the
// page when its bytes land. So the classes must exist in the themed
// stylesheet, and a surface uses `Media.jsx` - which carries the frame and the
// title - rather than writing the tag itself.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const SRC = path.join(ROOT, 'web', 'src')
const CSS = path.join(SRC, 'styles.css')
const PRIMITIVE = path.join(SRC, 'components', 'Media.jsx')

const problems = []
const css = fs.existsSync(CSS) ? fs.readFileSync(CSS, 'utf8') : ''

for (const cls of ['.media {', '.media--16x9', '.media__frame', '.media__audio', '.fig__caption']) {
  if (!css.includes(cls)) problems.push(`web/src/styles.css: no ${cls.replace(' {', '')} class`)
}
if (!fs.existsSync(PRIMITIVE)) problems.push('web/src/components/Media.jsx is missing')

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.jsx') && p !== PRIMITIVE) {
      const src = fs.readFileSync(p, 'utf8')
      const rel = path.relative(ROOT, p)
      for (const tag of ['iframe', 'video', 'audio']) {
        if (new RegExp(`<${tag}[\\s>]`).test(src)) {
          problems.push(`${rel}: bare <${tag}> - use Media.jsx (it carries the frame and the title)`)
        }
      }
    }
  }
}
if (fs.existsSync(SRC)) walk(SRC)

if (problems.length) {
  console.error(`MEDIA: FAIL (${problems.length} problem(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log('MEDIA: PASS (frame classes present; no surface embeds bare)')
