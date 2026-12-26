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
import { resolveRoot, loadSiteConfig } from '../root.mjs'
import { islandNames } from '../islands.mjs'
import { KIND, classifyContribution, parseContribution } from '../contributions.mjs'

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

const stripComments = (src) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

let site = null
let siteError = null
try {
  site = await loadSiteConfig(ROOT)
} catch (e) {
  if (!e || !e.code) throw e
  siteError = e.message
}

const registrySource = readFileSync(registryPath, 'utf8')
let names
try {
  names = islandNames(registrySource)
} catch (e) {
  console.error(`ISLANDS: FAIL (${REGISTRY}: ${e.message})`)
  process.exit(1)
}
const problems = []
if (siteError && existsSync(join(ROOT, 'site.config.js'))) problems.push(`site.config.js: ${siteError}`)
const registry = new Map()
for (const name of names) {
  const parsed = parseContribution(name, { kind: KIND.ISLAND, allowBare: true })
  if (!parsed.ok) {
    problems.push(`${REGISTRY}: ${parsed.error}`)
    continue
  }
  if (registry.has(parsed.id)) problems.push(`${REGISTRY}: island ${JSON.stringify(parsed.id)} is registered twice`)
  else registry.set(parsed.id, classifyContribution(parsed.id, { kind: KIND.ISLAND, site }))
}
for (const [id, contribution] of registry) {
  if (!contribution.ok) problems.push(`${REGISTRY}: ${contribution.error}`)
}

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    if (statSync(file).isDirectory()) out.push(...walk(file))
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
  const parsed = parseContribution(item.name, { kind: KIND.ISLAND, allowBare: true })
  if (!parsed.ok) {
    problems.push(`${item.file}: ${parsed.error}`)
    continue
  }
  const contribution = classifyContribution(parsed.id, { kind: KIND.ISLAND, site })
  if (!contribution.ok) {
    problems.push(`${item.file}: ${contribution.error}`)
    continue
  }
  if (!registry.has(parsed.id)) problems.push(`${item.file}: <pre-island> ${JSON.stringify(parsed.id)} has no ${REGISTRY} entry`)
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
const siteCount = [...registry.values()].filter((item) => item.layer === 'site').length
const providerCount = [...registry.values()].filter((item) => item.layer === 'provider').length
const dependencyCount = [...registry.values()].filter((item) => item.layer === 'dependency').length
const layers = [
  siteCount ? `site ${siteCount}` : null,
  providerCount ? `provider ${providerCount}` : null,
  dependencyCount ? `dependency ${dependencyCount}` : null,
].filter(Boolean)
console.log(
  `ISLANDS: PASS (${registry.size} registered, ${placeholders.length} placeholder(s)` +
    `${loads.length ? ', load strategies checked' : ''}${layers.length ? `; ${layers.join(', ')}` : ''})`,
)
