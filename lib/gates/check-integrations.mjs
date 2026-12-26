#!/usr/bin/env node
/**
 * check-integrations - the site's provider declarations and their lock agree.
 *
 * A provider is optional, so a static tree passes. Once a site declares one,
 * the lock is the receipt that says which descriptor was read and what it
 * promised: source, version, roles, capabilities, hooks, env names, files, and
 * hash. A hand edit to either side is drift, and an uninstalled local package
 * or a missing required hook is named here rather than at runtime.
 */
import { existsSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createRequire } from 'node:module'
import { resolveRoot, loadSiteConfig } from '../root.mjs'
import { readJson } from '../read-json.cjs'
import { listIntegrations } from '../providers/plan.mjs'
import { resolveIntegrations } from '../providers/resolve.mjs'
import { LOCK } from '../providers/materialize.mjs'

const require = createRequire(import.meta.url)
const { flag, rejectUnknown } = require('../gate-flags.cjs')
rejectUnknown(['--root'])
const rootFlag = flag('--root')
const ROOT = rootFlag ? resolveRoot(process.cwd()) : resolveRoot()

let site
try {
  site = await loadSiteConfig(ROOT)
} catch (e) {
  if (!e || !e.code) throw e
  console.error(`INTEGRATIONS: FAIL (${e.message})`)
  process.exit(1)
}

const declared = site.integrations
const lockFile = join(ROOT, LOCK)
const problems = []
const warnings = []
const list = listIntegrations(site, { root: ROOT })
problems.push(...list.errors)
warnings.push(...list.warnings)

const lockExists = existsSync(lockFile)
let lock
if (lockExists) {
  try {
    lock = readJson(lockFile, LOCK)
  } catch (e) {
    console.error(`INTEGRATIONS: FAIL (${e.message})`)
    process.exit(1)
  }
  if (!lock || lock.contract !== 'coreforge.providers@1' || !Array.isArray(lock.integrations)) {
    console.error(`INTEGRATIONS: FAIL (${LOCK}: expected coreforge.providers@1 with an integrations array)`)
    process.exit(1)
  }
}

if (declared !== undefined && !Array.isArray(declared)) {
  // listIntegrations already names this; keep going only far enough to print.
  console.error('INTEGRATIONS: FAIL')
  for (const problem of problems) console.error(`  ${problem}`)
  process.exit(1)
}

const entries = Array.isArray(declared) ? declared : []
if (entries.length && !lockExists) {
  problems.push(`${LOCK} is missing - run \`coreforge app add <id>\` for each declared integration`)
}
if (!entries.length && lock && lock.integrations.length) {
  problems.push(`${LOCK} declares ${lock.integrations.length} integration(s), but site.config.js declares none - remove the stale lock or re-add the providers`)
}

const resolved = resolveIntegrations(site, { root: ROOT })
const byId = new Map()
for (const entry of resolved.integrations) byId.set(entry.id, entry)

const portable = (file) => (file ? relative(ROOT, file).split(sep).join('/') : null)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

if (lock) {
  const seen = new Set()
  for (const entry of entries) {
    if (!entry || typeof entry.id !== 'string') continue
    const actual = byId.get(entry.id)
    if (!actual) continue
    const receipt = lock.integrations.find((item) => item.id === entry.id)
    if (!receipt) {
      problems.push(`${LOCK} has no entry for ${entry.id} - run \`coreforge app add ${entry.id}\``)
      continue
    }
    seen.add(entry.id)
    if (actual.resolved.installed === false && !actual.resolved.builtin) {
      problems.push(`${entry.id}: provider ${actual.source} is not installed`)
    }
    const expected = {
      source: entry.source === undefined ? entry.id : entry.source,
      version: actual.resolved.descriptor.version,
      roles: actual.resolved.descriptor.roles || [],
      capabilities: actual.capabilities || [],
      files: actual.resolved.files || [],
      hooks: actual.resolved.hooks || [],
      env: (actual.resolved.descriptor.env || []).map((item) => item.name),
      descriptorPath: actual.resolved.builtin ? `builtin:${actual.resolved.descriptor.id}` : portable(actual.resolved.descriptorPath),
      descriptorSha256: actual.resolved.hash,
    }
    for (const [key, value] of Object.entries(expected)) {
      if (!same(receipt[key], value)) {
        problems.push(`${entry.id}: ${LOCK} ${key} is ${JSON.stringify(receipt[key])}, expected ${JSON.stringify(value)} - run \`coreforge app add ${entry.id}\``)
      }
    }
  }
  for (const receipt of lock.integrations) {
    if (!receipt || typeof receipt.id !== 'string') {
      problems.push(`${LOCK}: every integration needs a string id`)
    } else if (!seen.has(receipt.id)) {
      problems.push(`${LOCK}: ${receipt.id} is not declared in site.config.js`)
    }
  }
}

if (problems.length) {
  console.error('INTEGRATIONS: FAIL')
  for (const problem of problems) console.error(`  ${problem}`)
  if (warnings.length) for (const warning of warnings) console.error(`  WARN ${warning}`)
  process.exit(1)
}
console.log(
  entries.length
    ? `INTEGRATIONS: PASS (${entries.length} integration(s); lock ${lock ? 'matches' : 'not needed'})`
    : `INTEGRATIONS: PASS (no integrations; lock ${lockExists ? 'empty' : 'absent'})`,
)
for (const warning of warnings) console.log(`  WARN ${warning}`)
