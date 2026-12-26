// lib/providers/plan.mjs - the read-only answer for `coreforge app`.
//
// `app list` reports what a site already declares. `app plan` answers what a
// provider would add, without writing it. The materializer (later) consumes the
// same plan shape, so the thing a user reviews is the thing that runs.

import { existsSync, readFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { isExternalWeb } from '../ownership.mjs'
import { HOOKS, providerError, requestedCapabilities } from './contract.mjs'
import { KIND, classifyContribution, contributionId } from '../contributions.mjs'
import { resolveIntegrations, resolveProvider } from './resolve.mjs'
import { islandNames } from '../islands.mjs'

const hookExists = (root, hook) => {
  const path = HOOKS[hook]
  if (!path || path.includes('#')) return Boolean(path)
  const abs = join(root, path)
  if (existsSync(abs)) return true
  // A shell app may keep functions under web/functions/ (the stamped shape);
  // the root functions/ directory is the app-adopter shape.
  return hook === 'functions' && existsSync(join(root, 'web', 'functions'))
}

const hookNeed = (root, external, token, id) => {
  const contribution = classifyContribution(token, { kind: KIND.HOOK })
  if (!contribution.ok) {
    return { hook: token, path: null, status: 'invalid', provider: id, message: contribution.error }
  }
  if (contribution.layer === 'dependency') {
    return {
      hook: token,
      path: null,
      status: 'dependency',
      owner: contribution.owner,
      provider: id,
      message: `${id} requires ${token}, owned by ${contribution.owner} (${contribution.package}); coreforge does not provide it`,
    }
  }
  const hook = contribution.name
  const path = HOOKS[hook]
  if (external) {
    return { hook: token, path, status: 'external', provider: id, message: `external app must provide the ${token} hook` }
  }
  if (hook === 'build') {
    return { hook: token, path, status: 'missing', provider: id, message: `${id} requires the site's build hooks (site.config.js build)` }
  }
  if (hookExists(root, hook)) return null
  return { hook: token, path, status: 'missing', provider: id, message: `${id} requires the ${token} hook at ${path}` }
}

const view = (entry) => ({
  id: entry.id,
  namespace: entry.id,
  source: entry.source,
  version: entry.resolved.descriptor.version,
  builtin: Boolean(entry.resolved.builtin),
  installed: entry.resolved.installed !== false,
  descriptorPath: entry.resolved.descriptorPath,
  roles: entry.resolved.descriptor.roles || [],
  capabilities: entry.capabilities || [],
  islands: (entry.resolved.descriptor.client?.islands || []).map((island) => ({
    id: contributionId(entry.id, island.name),
    name: island.name,
    load: island.load,
  })),
})

function collectHooks(entries, root, external, errors, needs, warnings, checkHost = true) {
  for (const entry of entries) {
    for (const hook of entry.resolved.hooks || entry.resolved.descriptor.requires || []) {
      const need = hookNeed(root, external, hook, entry.id)
      if (!need) continue
      needs.push(need)
      if (!checkHost && need.status === 'missing') continue
      if (need.status === 'missing' || need.status === 'invalid') errors.push(`${entry.id}: ${need.message}`)
      else if (need.status === 'dependency') warnings.push(`${entry.id}: ${need.message}`)
    }
  }
}

function collectIslandNames(entries) {
  const seen = new Map()
  const errors = []
  for (const entry of entries) {
    for (const island of entry.resolved.descriptor.client?.islands || []) {
      const id = contributionId(entry.id, island.name)
      if (seen.has(id)) {
        errors.push(`island ${JSON.stringify(id)} is declared by both ${seen.get(id)} and ${entry.id}`)
      } else {
        seen.set(id, entry.id)
      }
    }
  }
  return errors
}

function collectMounts(entries) {
  const seen = new Map()
  const errors = []
  for (const entry of entries) {
    const base = entry.resolved.descriptor.server?.base
    if (!base) continue
    if (seen.has(base)) errors.push(`server mount ${base} is declared by both ${seen.get(base)} and ${entry.id}`)
    else seen.set(base, entry.id)
  }
  return errors
}

/**
 * @param {object} site loaded site.config.js
 * @param {{ root: string, request?: string|null, capabilities?: string[] }} options
 */
export function listIntegrations(site, { root, checkFiles = true, checkHost = true } = {}) {
  const resolved = resolveIntegrations(site, { root, checkFiles })
  const errors = [...resolved.errors]
  const warnings = [...resolved.warnings]
  const external = isExternalWeb(site)
  const needs = []
  collectHooks(resolved.integrations, root, external, errors, needs, warnings, checkHost)
  errors.push(...collectIslandNames(resolved.integrations))
  errors.push(...collectMounts(resolved.integrations))
  return {
    contract: 'coreforge.providers@1',
    ok: errors.length === 0,
    root,
    mode: external ? 'external' : 'shell',
    integrations: resolved.integrations.map(view),
    needs,
    errors,
    warnings,
  }
}

/**
 * Plan adding or updating one provider. With no `request`, it is a plan for the
 * site's current declarations (useful as a read-only doctor for the config).
 *
 * @param {object} site
 * @param {{ root: string, request?: string|null, capabilities?: string[] }} options
 */
export function planIntegration(site, { root, request = null, capabilities = [] } = {}) {
  const current = resolveIntegrations(site, { root })
  const errors = [...current.errors]
  const warnings = [...current.warnings]
  const external = isExternalWeb(site)
  const needs = []
  collectHooks(current.integrations, root, external, errors, needs, warnings)
  errors.push(...collectIslandNames(current.integrations))
  errors.push(...collectMounts(current.integrations))
  const integrations = current.integrations.map(view)
  const actions = []

  if (request) {
    let existing = current.integrations.find((entry) => entry.id === request || entry.source === request)
    if (!existing) {
      // A path request can name a provider the site already declares by id;
      // plan must update it, not add a second copy under the same descriptor.
      const probe = resolveProvider(request, { root })
      if (probe.ok) existing = current.integrations.find((entry) => entry.id === probe.descriptor.id)
    }
    const source = existing ? existing.source : request
    const resolved = resolveProvider(source, { root })
    warnings.push(...(resolved.warnings || []))
    if (!resolved.ok) {
      errors.push(...(resolved.errors || [`${request}: provider did not resolve`]))
    } else {
      const id = existing ? existing.id : resolved.descriptor.id
      if (existing && resolved.descriptor.id !== existing.id) {
        errors.push(`${request}: resolves to ${resolved.descriptor.id}, but the declared integration is ${existing.id}`)
      }
      const wanted = capabilities.length ? capabilities : existing?.capabilities || resolved.descriptor.capabilities || []
      const capCheck = requestedCapabilities(resolved.descriptor, wanted)
      if (!capCheck.ok) errors.push(`${id}: ${capCheck.error}`)
      const hooks = []
      for (const hook of resolved.hooks || resolved.descriptor.requires || []) {
        const need = hookNeed(root, external, hook, id)
        if (need) {
          needs.push(need)
          if (need.status === 'missing' || need.status === 'invalid') errors.push(`${id}: ${need.message}`)
          else if (need.status === 'dependency') warnings.push(`${id}: ${need.message}`)
        } else hooks.push(hook)
      }
      for (const island of resolved.descriptor.client?.islands || []) {
        const islandId = contributionId(id, island.name)
        const other = current.integrations.find(
          (entry) =>
            entry.id !== id &&
            (entry.resolved.descriptor.client?.islands || []).some((x) => x.name === island.name),
        )
        if (other) errors.push(`island ${JSON.stringify(islandId)} is already declared by ${other.id}`)
      }
      // A new provider's client islands have to land in the site-owned
      // registry. Refuse a collision before add writes anything; the action is
      // data the materializer consumes.
      if (!existing && !resolved.builtin && external && (resolved.descriptor.client?.islands || []).length) {
        warnings.push(`${id}: external app owns its client island registration; coreforge writes no web/src/AppIslands.jsx entry`)
      } else if (!existing && !resolved.builtin) {
        const registryPath = join(root, 'web', 'src', 'AppIslands.jsx')
        const registryRel = 'web/src/AppIslands.jsx'
        let names = []
        if (existsSync(registryPath)) {
          try {
            names = islandNames(readFileSync(registryPath, 'utf8'))
          } catch (e) {
            errors.push(`${id}: ${registryRel}: ${e.message}`)
          }
        } else {
          errors.push(`${id}: client islands require ${registryRel}`)
        }
        for (const island of resolved.descriptor.client?.islands || []) {
          const islandId = contributionId(id, island.name)
          if (names.includes(islandId)) {
            errors.push(`${id}: island ${JSON.stringify(islandId)} is already registered in ${registryRel}`)
            continue
          }
          actions.push({
            op: 'write',
            target: registryRel,
            section: 'islands',
            id,
            name: islandId,
            localName: island.name,
            importFrom: resolved.root ? relative(join(root, 'web', 'src'), resolve(resolved.root, island.entry)).split(sep).join('/') : null,
          })
        }
      }
      const added = {
        id,
        source,
        version: existing?.version,
        capabilities: wanted,
        resolved,
      }
      if (existing) {
        const changed =
          JSON.stringify(existing.capabilities) !== JSON.stringify(wanted) ||
          existing.version !== resolved.descriptor.version
        actions.push({
          op: changed ? 'update' : 'noop',
          target: 'site.config.js',
          section: 'integrations',
          id,
          source,
          version: resolved.descriptor.version,
          capabilities: wanted,
        })
      } else {
        actions.push({
          op: 'add',
          target: 'site.config.js',
          section: 'integrations',
          id,
          source,
          version: resolved.descriptor.version,
          capabilities: wanted,
        })
      }
      actions.push({
        op: 'write',
        target: 'coreforge.providers.lock.json',
        section: 'integrations',
        id,
        descriptorPath: resolved.descriptorPath,
        hash: resolved.hash,
      })
      if (!existing) integrations.push(view(added))
    }
  }

  return {
    contract: 'coreforge.plan@1',
    ok: errors.length === 0,
    root,
    mode: external ? 'external' : 'shell',
    integrations,
    actions,
    needs,
    errors,
    warnings,
  }
}

export function validateProviderSource(source, { root = null, checkFiles = true } = {}) {
  const resolved = resolveProvider(source, { root, checkFiles })
  return {
    contract: 'coreforge.provider@1',
    ok: resolved.ok,
    source,
    builtin: Boolean(resolved.builtin),
    installed: resolved.installed !== false,
    descriptorPath: resolved.descriptorPath || null,
    hash: resolved.hash || null,
    descriptor: resolved.descriptor || null,
    files: resolved.files || [],
    hooks: resolved.hooks || [],
    errors: resolved.errors || [],
    warnings: resolved.warnings || [],
  }
}

export { providerError }
