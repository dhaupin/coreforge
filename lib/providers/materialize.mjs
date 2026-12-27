// lib/providers/materialize.mjs - the write half of `app add` / `app remove`.
//
// It consumes the read-only plan: a refused plan writes nothing, and the two
// files it touches are the site's config and the generated provider lock. The
// provider's own source is never copied or edited.

import { existsSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { readJson } from '../read-json.cjs'
import { planIntegration } from './plan.mjs'
import { addIslandRegistration, islandNames, removeIslandRegistration } from '../islands.mjs'
import { resolveProvider } from './resolve.mjs'
import { isExternalWeb } from '../ownership.mjs'
import {
  addIntegrationToSource,
  readSiteConfigSource,
  removeIntegrationFromSource,
  siteConfigFile,
  updateIntegrationToSource,
  writeFileAtomic,
} from './config.mjs'

export const LOCK = 'coreforge.providers.lock.json'
export const LOCK_CONTRACT = 'coreforge.providers@1'

export const lockFile = (root) => join(root, LOCK)

const portable = (root, file) => (file ? relative(root, file).split(sep).join('/') : null)

export function readLock(root) {
  const file = lockFile(root)
  if (!existsSync(file)) return { contract: LOCK_CONTRACT, integrations: [] }
  const raw = readJson(file, LOCK)
  if (!raw || raw.contract !== LOCK_CONTRACT || !Array.isArray(raw.integrations)) {
    throw new Error(`${LOCK}: expected ${LOCK_CONTRACT} with an integrations array`)
  }
  return raw
}

function lockEntry(root, id, source, capabilities, resolved, islands = []) {
  const descriptor = resolved.descriptor
  return {
    id,
    source,
    version: descriptor.version,
    builtin: Boolean(resolved.builtin),
    descriptorPath: resolved.builtin ? `builtin:${descriptor.id}` : portable(root, resolved.descriptorPath),
    descriptorSha256: resolved.hash,
    roles: descriptor.roles || [],
    capabilities,
    files: resolved.files || [],
    hooks: resolved.hooks || descriptor.requires || [],
    env: (descriptor.env || []).map((entry) => entry.name),
    islands,
  }
}

const writeLock = (root, integrations) => {
  const body = { contract: LOCK_CONTRACT, integrations }
  writeFileAtomic(lockFile(root), `${JSON.stringify(body, null, 2)}\n`)
}

const configEntry = (id, source, version, capabilities) => ({ id, source, version, capabilities })

/**
 * Add or update one provider. `planIntegration` is the gate: any error in the
 * descriptor, hooks, capabilities, island collisions, or mounts refuses before
 * either file is touched.
 */
export function addIntegration(site, { root, request, capabilities = [] }) {
  const plan = planIntegration(site, { root, request, capabilities })
  if (!plan.ok) throw new Error(plan.errors.join('\n'))
  const action = plan.actions.find((a) => a.op === 'add' || a.op === 'update' || a.op === 'noop')
  if (!action) throw new Error(`${request}: no integration action was planned`)
  const source = action.source || request
  const resolved = resolveProvider(source, { root })
  if (!resolved.ok) throw new Error((resolved.errors || [`${source}: provider did not resolve`]).join('\n'))
  const entry = configEntry(action.id, source, resolved.descriptor.version, action.capabilities || [])
  const current = readLock(root)
  const prior = current.integrations.find((item) => item.id === action.id)
  const islandActions = plan.actions.filter((item) => item.section === 'islands')
  const external = isExternalWeb(site)
  const registeredIslands = external || resolved.builtin
    ? []
    : (resolved.descriptor.client?.islands || []).map((island) => ({
        id: `${action.id}:${island.name}`,
        name: island.name,
        importFrom: resolved.root ? relative(join(root, 'web', 'src'), resolve(resolved.root, island.entry)).split(sep).join('/') : null,
      }))
  const keep = new Set(registeredIslands.map((island) => island.id))
  const priorIslands = (Array.isArray(prior?.islands) ? prior.islands : [])
    .map((island) => island && (island.id || island.name))
    .filter(Boolean)
  const declaredEntry = (site.integrations || []).find((item) => item.id === action.id)
  const sourceChanged = Boolean(declaredEntry && (declaredEntry.source || declaredEntry.id) !== source)
  const refreshIslands = Boolean(
    prior ? prior.descriptorSha256 !== resolved.hash || prior.source !== source : sourceChanged,
  )
  const registryPath = join(root, 'web', 'src', 'AppIslands.jsx')
  const registrySource = existsSync(registryPath) ? readFileSync(registryPath, 'utf8') : null
  const removeIslands = refreshIslands && registrySource !== null
    ? islandNames(registrySource).filter((name) => name.startsWith(`${action.id}:`))
    : priorIslands.filter((id) => !keep.has(id))
  const addIslands = refreshIslands ? registeredIslands : islandActions
  let registrySrc = null
  if ((addIslands.length || removeIslands.length) && registrySource !== null) {
    registrySrc = registrySource
    for (const id of removeIslands) {
      try {
        registrySrc = removeIslandRegistration(registrySrc, id)
      } catch (e) {
        if (!/is not registered/.test(e.message)) throw e
      }
    }
    for (const island of addIslands) {
      const registration = island.localName !== undefined ? island.name : island.id
      registrySrc = addIslandRegistration(registrySrc, { name: registration, importFrom: island.importFrom })
    }
  }
  const next = current.integrations.filter((item) => item.id !== action.id)
  next.push(lockEntry(root, action.id, source, entry.capabilities, resolved, registeredIslands))
  next.sort((a, b) => a.id.localeCompare(b.id))

  let configSrc = null
  if (action.op !== 'noop') {
    const src = readSiteConfigSource(root)
    configSrc = declaredEntry
      ? updateIntegrationToSource(src, action.id, entry)
      : addIntegrationToSource(src, entry)
  }
  if (configSrc !== null) writeFileAtomic(siteConfigFile(root), configSrc)
  if (registrySrc !== null) writeFileAtomic(join(root, 'web', 'src', 'AppIslands.jsx'), registrySrc)
  writeLock(root, next)
  return { plan, entry, lock: lockFile(root) }
}

/** Remove one integration and its lock entry; every other integration stays. */
export function removeIntegration(site, { root, id }) {
  const declared = (site.integrations || []).some((item) => item.id === id)
  if (!declared) throw new Error(`site.config.js: integration ${JSON.stringify(id)} is not declared`)
  const src = readSiteConfigSource(root)
  const nextSrc = removeIntegrationFromSource(src, id)
  const current = readLock(root)
  const receipt = current.integrations.find((item) => item.id === id)
  const next = current.integrations.filter((item) => item.id !== id)
  let registrySrc = null
  const registryPath = join(root, 'web', 'src', 'AppIslands.jsx')
  if (existsSync(registryPath)) {
    registrySrc = readFileSync(registryPath, 'utf8')
    const names = new Set(islandNames(registrySrc).filter((name) => name.startsWith(`${id}:`)))
    for (const island of receipt?.islands || []) {
      const name = island && (island.id || island.name)
      if (name) names.add(name)
    }
    for (const name of names) {
      try {
        registrySrc = removeIslandRegistration(registrySrc, name)
      } catch (e) {
        if (!/is not registered/.test(e.message)) throw e
      }
    }
  }
  writeFileAtomic(siteConfigFile(root), nextSrc)
  if (registrySrc !== null) writeFileAtomic(registryPath, registrySrc)
  writeLock(root, next)
  return { id, lock: lockFile(root), removed: current.integrations.length - next.length }
}
