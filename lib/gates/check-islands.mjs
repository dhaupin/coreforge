#!/usr/bin/env node
/**
 * check-islands - every <pre-island> a page declares has a registry entry.
 *
 * The island engine fails soft in the browser (it leaves the fallback visible
 * and logs), which is right at runtime and invisible in CI. This gate reads the
 * site's own source: the registry names and the page placeholders must agree,
 * and a load strategy must be one the engine ships. A static/empty registry is
 * the normal state and passes.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { resolveRoot } from '../root.mjs'

const require = createRequire(import.meta.url)
const { flag, rejectUnknown } = require('../gate-flags.cjs')
rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? resolveRoot(process.cwd()) : resolveRoot()
const REGISTRY = 'web/src/AppIslands.jsx'
const registryPath = join(ROOT, REGISTRY)

const SKIP = (why) => {
  console.log(`ISLANDS: SKIP (${why})`)
  process.exit(0)
}

if (!existsSync(registryPath)) SKIP(`no ${REGISTRY}`)

const QUOTES = new Set(["'", '"', '`'])
const skipLine = (src, i) => {
  const nl = src.indexOf('\n', i)
  return nl === -1 ? src.length : nl
}
const skipBlock = (src, i) => {
  const close = src.indexOf('*/', i + 2)
  return close === -1 ? -1 : close + 2
}
const skipString = (src, i) => {
  const q = src[i]
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') { j++; continue }
    if (src[j] === q) return j
    if (q !== '`' && src[j] === '\n') return -1
  }
  return -1
}
const matchBrace = (src, i) => {
  let depth = 0
  for (let j = i; j < src.length; j++) {
    const c = src[j]
    if (c === '/' && src[j + 1] === '/') { j = skipLine(src, j); continue }
    if (c === '/' && src[j + 1] === '*') { j = skipBlock(src, j); if (j === -1) return -1; j--; continue }
    if (QUOTES.has(c)) { j = skipString(src, j); if (j === -1) return -1; continue }
    if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

const stripComments = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

const registrySource = readFileSync(registryPath, 'utf8')
const exportAt = /export\s+const\s+islands\s*=\s*\{/.exec(registrySource)
if (!exportAt) {
  console.error(`ISLANDS: FAIL (${REGISTRY}: expected \`export const islands = { ... }\`)`)
  process.exit(1)
}
const brace = exportAt.index + exportAt[0].lastIndexOf('{')
const close = matchBrace(registrySource, brace)
if (close === -1) {
  console.error(`ISLANDS: FAIL (${REGISTRY}: the islands object has no closing brace)`)
  process.exit(1)
}
const body = stripComments(registrySource.slice(brace + 1, close))
const registry = new Map()
const problems = []
const keyRe = /(?:^|\n)\s*(?:['"]([a-z][a-z0-9-]*)['"]|([a-z][a-z0-9-]*))\s*:/g
for (const match of body.matchAll(keyRe)) {
  const name = match[1] || match[2]
  if (registry.has(name)) problems.push(`${REGISTRY}: island ${JSON.stringify(name)} is registered twice`)
  else registry.set(name, true)
}

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    const stat = statSync(file)
    if (stat.isDirectory()) out.push(...walk(file))
    else if (/\.(?:jsx?|tsx?)$/.test(name)) out.push(file)
  }
  return out
}

const files = existsSync(join(ROOT, 'web', 'src')) ? walk(join(ROOT, 'web', 'src')) : []
const placeholders = []
const loads = []
for (const file of files) {
  const rel = relative(ROOT, file).split('\\').join('/')
  if (rel === REGISTRY || rel === 'web/src/islands.js') continue
  const src = stripComments(readFileSync(file, 'utf8'))
  for (const match of src.matchAll(/data-pre-island\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) {
    placeholders.push({ name: match[1] || match[2], file: rel })
  }
  for (const match of src.matchAll(/data-pre-load\s*=\s*(?:"([^"]+)"|'([^']+)')/g)) {
    loads.push({ name: match[1] || match[2], file: rel })
  }
}

for (const item of placeholders) {
  if (!/^[a-z][a-z0-9-]*$/.test(item.name)) problems.push(`${item.file}: ${JSON.stringify(item.name)} is not a lowercase island name`)
  else if (!registry.has(item.name)) problems.push(`${item.file}: <pre-island> ${JSON.stringify(item.name)} has no ${REGISTRY} entry`)
}
for (const item of loads) {
  if (!['eager', 'visible', 'idle'].includes(item.name)) {
    problems.push(`${item.file}: data-pre-load ${JSON.stringify(item.name)} is not eager, visible, or idle`)
  }
}

if (problems.length) {
  console.error('ISLANDS: FAIL')
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}
console.log(
  `ISLANDS: PASS (${registry.size} registered, ${placeholders.length} placeholder(s)` +
    `${loads.length ? `, load strategies checked` : ''})`,
)
