#!/usr/bin/env node
/**
 * check-apps - the suite launcher's order is declared, unique, and monotonic.
 *
 * The apps list is the one roster a site publishes to two surfaces (the React
 * popover and the docs menu), and its order was whatever the array happened to
 * be. That is fine until two lists have to agree: the org's projects folder and
 * a site's apps menu share a curated order, not a membership, and array
 * position cannot express "the same rank, a different subset".
 *
 * So an entry may declare `order`, a sparse integer (10, 20, 30) that leaves
 * room to insert without renumbering. The rules, once ANY entry declares one:
 * every entry must, no two may share a value, and the array must already read
 * in ascending order (so the file renders the way it is written and a diff
 * shows an insertion where it happens).
 *
 * Opt-in on purpose: a list with no `order` anywhere passes untouched, so an
 * adopter's existing roster is not broken by the shell adopting the rule.
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from '../root.mjs'

const ROOT = resolveRoot()
// A refusal carries a coreforge_* code and a one-line stack; uncaught at a
// gate's top level it printed `node:internal/modules/run_main` frames instead
// of the named cause.
const loadOrRefuse = async (label) => {
  try {
    return await loadSiteConfig(ROOT)
  } catch (e) {
    if (!e || !e.code) throw e
    console.error(`${label}: FAIL (${e.message})`)
    process.exit(1)
  }
}
const site = await loadOrRefuse('APPS')
const apps = Array.isArray(site.apps) ? site.apps : []
const problems = []
const declared = apps.filter((a) => a && a.order !== undefined)

if (declared.length && declared.length !== apps.length) {
  const missing = apps.filter((a) => !a || a.order === undefined).map((a) => a?.id || a?.name || '?')
  problems.push(`every app must declare order once any does (missing: ${missing.join(', ')})`)
}
for (const a of declared) {
  if (!Number.isInteger(a.order) || a.order < 0) problems.push(`app "${a.id}" order must be a non-negative integer (got ${JSON.stringify(a.order)})`)
}
const seen = new Map()
for (const a of declared) {
  if (seen.has(a.order)) problems.push(`order ${a.order} is claimed by both "${seen.get(a.order)}" and "${a.id}"`)
  else seen.set(a.order, a.id)
}
for (let i = 1; i < declared.length; i++) {
  if (declared[i - 1].order >= declared[i].order) {
    problems.push(`"${declared[i].id}" (order ${declared[i].order}) must come before "${declared[i - 1].id}" (order ${declared[i - 1].order})`)
  }
}

if (problems.length) {
  console.error('APPS: FAIL')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(declared.length
  ? `APPS: PASS (${apps.length} app(s), ordered ${declared[0].order}..${declared[declared.length - 1].order})`
  : 'APPS: PASS (no declared order - the list keeps its array order)')
