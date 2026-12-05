#!/usr/bin/env node
'use strict'

// check-icons - one registry, and no nameless drawing.
//
// Two legs, both cheap and both real:
//   1. a name a surface asks `<Icon>` for must exist in the registry, so a
//      typo is a red build instead of an invisible icon;
//   2. a raw `<svg>` on a surface carries `aria-hidden` or `role="img"`, so a
//      decoration cannot announce itself as an unlabelled image.

const fs = require('node:fs')
const path = require('node:path')

const flag = (name) => {
  const i = process.argv.indexOf(name)
  return i === -1 ? null : process.argv[i + 1]
}
const ROOT = path.resolve(flag('--root') || path.join(__dirname, '..', '..'))
const SRC = path.join(ROOT, 'web', 'src')
const REGISTRY = path.join(SRC, 'components', 'Icon.jsx')

const problems = []
if (!fs.existsSync(REGISTRY)) {
  console.error('ICONS: FAIL (1 problem(s))')
  console.error('  web/src/components/Icon.jsx is missing')
  process.exit(1)
}

const registrySrc = fs.readFileSync(REGISTRY, 'utf8')
const names = new Set()
const block = registrySrc.slice(registrySrc.indexOf('const ICONS = {'), registrySrc.indexOf('\nexport const ICON_NAMES'))
for (const m of block.matchAll(/^  ([a-z][a-z0-9-]*): \{/gm)) names.add(m[1])

if (!names.size) problems.push('web/src/components/Icon.jsx: the registry is empty')

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p)
    else if (entry.name.endsWith('.jsx')) {
      const src = fs.readFileSync(p, 'utf8')
      const rel = path.relative(ROOT, p)
      for (const m of src.matchAll(/<Icon\s+name="([^"]+)"/g)) {
        if (!names.has(m[1])) problems.push(`${rel}: <Icon name="${m[1]}"> is not in the registry`)
      }
      if (p === REGISTRY) continue
      for (const m of src.matchAll(/<svg\b[^>]*>/g)) {
        if (!/aria-hidden|role="img"/.test(m[0])) {
          problems.push(`${rel}: a raw <svg> with no aria-hidden and no role="img"`)
        }
      }
    }
  }
}
if (fs.existsSync(SRC)) walk(SRC)

if (problems.length) {
  console.error(`ICONS: FAIL (${problems.length} problem(s))`)
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`ICONS: PASS (${names.size} registered name(s); every raw svg is hidden or named)`)
