// lib/providers/contract.mjs - the data-only provider descriptor.
//
// A provider is not a template and not a second site config. It is a package
// or directory that says what it can do (roles, capabilities, islands, server,
// build, env) and what the host must provide (hooks). Coreforge validates that
// declaration before it plans anything; nothing here executes provider code.

import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { CORE_HOOKS, KIND, classifyContribution, providerIdError } from '../contributions.mjs'

export const CONTRACT = 'coreforge.provider@1'
export const ROLES = new Set(['platform', 'client', 'server', 'build', 'template'])
export const LOADS = new Set(['eager', 'visible', 'idle'])
export const SERVER_KINDS = new Set(['http', 'pages-functions', 'external'])

// The slots a provider may require. The paths are relative to the site root;
// a provider never writes them itself - the site owns the hook. The table lives
// in lib/contributions.mjs with the namespace classifier, so `coreforge:islands`
// and `prestruct:islands` cannot be confused by two different readers.
export const HOOKS = CORE_HOOKS

const ID = /^[a-z][a-z0-9-]*$/
const CAPABILITY = /^[a-z][a-z0-9-]*$/
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/
const SCRIPT = /^[A-Za-z0-9:_-]+$/

export const providerError = (message, code = 'coreforge_provider') =>
  Object.assign(new Error(message), { code, stack: message })

const DESCRIPTOR_KEYS = new Set(['contract', 'id', 'version', 'package', 'roles', 'capabilities', 'requires', 'env', 'client', 'server', 'build'])
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** A path that stays inside the provider/site root. `allowRoot` permits `.`. */
export function relativePath(value, { allowRoot = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return 'must be a non-empty relative path'
  const raw = value.replace(/\\/g, '/')
  if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return `must be relative to its root, got ${JSON.stringify(value)}`
  if (raw.split('/').includes('..')) return `must stay inside its root, got ${JSON.stringify(value)}`
  if (!allowRoot && !raw.split('/').filter((s) => s && s !== '.').length) return `must name a path below its root, not '.'`
  return null
}

export const normalizeRelative = (value) =>
  String(value).replace(/\\/g, '/').split('/').filter((s) => s && s !== '.').join('/')

/** A stable fingerprint for a descriptor, used by the future provider lock. */
export function descriptorHash(raw) {
  return createHash('sha256').update(JSON.stringify(raw)).digest('hex')
}

/**
 * Validate a descriptor object. Returns `{ ok, errors, warnings, descriptor, files, hooks }`
 * rather than throwing, so a gate and a plan can report every bad field at once.
 *
 * @param {object} raw
 * @param {{ label?: string, root?: string|null, checkFiles?: boolean }} options
 */
export function validateDescriptor(raw, { label = 'provider', root = null, checkFiles = true } = {}) {
  const errors = []
  const warnings = []
  const files = []
  const hooks = []
  if (!isObject(raw)) {
    return { ok: false, errors: [`${label}: must be a JSON object`], warnings, descriptor: null, files, hooks }
  }

  for (const key of Object.keys(raw)) {
    if (!DESCRIPTOR_KEYS.has(key)) {
      errors.push(`${label}: unknown key ${JSON.stringify(key)} - a provider carries contract, id, version, package, roles, capabilities, requires, env, client, server, build`)
    }
  }
  if (raw.contract !== CONTRACT) {
    errors.push(`${label}: contract must be ${JSON.stringify(CONTRACT)}, got ${JSON.stringify(raw.contract)}`)
  }
  const idError = providerIdError(raw.id)
  if (idError) errors.push(`${label}: id ${idError}`)
  if (typeof raw.version !== 'string' || !VERSION.test(raw.version)) {
    errors.push(`${label}: version must be a semver version, got ${JSON.stringify(raw.version)}`)
  }
  if (raw.package !== undefined && (typeof raw.package !== 'string' || !PACKAGE.test(raw.package))) {
    errors.push(`${label}: package must be an npm package name, got ${JSON.stringify(raw.package)}`)
  }

  if (!Array.isArray(raw.roles) || !raw.roles.length) {
    errors.push(`${label}: roles must be a non-empty array`)
  } else {
    const seen = new Set()
    for (const role of raw.roles) {
      if (typeof role !== 'string' || !ROLES.has(role)) {
        errors.push(`${label}: unknown role ${JSON.stringify(role)} (known: ${[...ROLES].join(', ')})`)
        continue
      }
      if (seen.has(role)) errors.push(`${label}: role ${JSON.stringify(role)} is declared twice`)
      seen.add(role)
    }
  }

  if (raw.capabilities !== undefined) {
    if (!Array.isArray(raw.capabilities)) {
      errors.push(`${label}: capabilities must be an array of names`)
    } else {
      const seen = new Set()
      for (const cap of raw.capabilities) {
        if (typeof cap !== 'string' || !CAPABILITY.test(cap)) {
          errors.push(`${label}: capability must be a lowercase identifier, got ${JSON.stringify(cap)}`)
          continue
        }
        if (seen.has(cap)) errors.push(`${label}: capability ${JSON.stringify(cap)} is declared twice`)
        seen.add(cap)
      }
    }
  }

  if (raw.requires !== undefined) {
    if (!Array.isArray(raw.requires)) {
      errors.push(`${label}: requires must be an array of hook names`)
    } else {
      const seen = new Set()
      for (const hook of raw.requires) {
        const contribution = classifyContribution(hook, { kind: KIND.HOOK })
        if (!contribution.ok) {
          errors.push(`${label}: ${contribution.error}`)
          continue
        }
        if (contribution.layer === 'provider') {
          errors.push(`${label}: ${contribution.id} is a provider hook, not a host hook`)
          continue
        }
        if (seen.has(contribution.id)) errors.push(`${label}: hook ${JSON.stringify(contribution.id)} is required twice`)
        seen.add(contribution.id)
        hooks.push(contribution.id)
      }
    }
  }

  if (raw.env !== undefined) {
    if (!Array.isArray(raw.env)) {
      errors.push(`${label}: env must be an array of { name, public } entries`)
    } else {
      const seen = new Set()
      raw.env.forEach((entry, i) => {
        const where = `${label}: env[${i}]`
        if (!isObject(entry)) {
          errors.push(`${where} must be an object like { name: 'APP_URL', public: true }`)
          return
        }
        if (typeof entry.name !== 'string' || !ENV_NAME.test(entry.name)) {
          errors.push(`${where}.name must be an uppercase environment name, got ${JSON.stringify(entry.name)}`)
        } else if (seen.has(entry.name)) {
          errors.push(`${where}.name ${entry.name} is declared twice`)
        } else {
          seen.add(entry.name)
        }
        if (typeof entry.public !== 'boolean') errors.push(`${where}.public must be true or false`)
        if (entry.required !== undefined && typeof entry.required !== 'boolean') errors.push(`${where}.required must be true or false`)
        if (entry.secret !== undefined) errors.push(`${where}.secret is not a field - env carries names and public flags, never values`)
      })
    }
  }

  if (raw.client !== undefined) {
    if (!isObject(raw.client)) {
      errors.push(`${label}: client must be an object`)
    } else {
      if (raw.client.type !== 'react-islands') {
        errors.push(`${label}: client.type must be "react-islands", got ${JSON.stringify(raw.client.type)}`)
      }
      if (!Array.isArray(raw.client.islands) || !raw.client.islands.length) {
        errors.push(`${label}: client.islands must be a non-empty array`)
      } else {
        const seen = new Set()
        raw.client.islands.forEach((island, i) => {
          const where = `${label}: client.islands[${i}]`
          if (!isObject(island)) {
            errors.push(`${where} must be an object`)
            return
          }
          if (typeof island.name !== 'string' || !ID.test(island.name)) {
            errors.push(`${where}.name must be a lowercase island name, got ${JSON.stringify(island.name)}`)
          } else if (seen.has(island.name)) {
            errors.push(`${where}.name ${island.name} is declared twice`)
          } else {
            seen.add(island.name)
          }
          const pathError = relativePath(island.entry)
          if (pathError) errors.push(`${where}.entry ${pathError}`)
          else files.push(normalizeRelative(island.entry))
          if (!LOADS.has(island.load)) {
            errors.push(`${where}.load must be eager, visible, or idle, got ${JSON.stringify(island.load)}`)
          }
        })
      }
    }
  }

  if (raw.server !== undefined) {
    if (!isObject(raw.server)) {
      errors.push(`${label}: server must be an object`)
    } else {
      if (!SERVER_KINDS.has(raw.server.kind)) {
        errors.push(`${label}: server.kind must be http, pages-functions, or external, got ${JSON.stringify(raw.server.kind)}`)
      }
      const baseError = relativePath(String(raw.server.base || '').replace(/^\//, ''))
      if (!raw.server.base || !String(raw.server.base).startsWith('/') || baseError) {
        errors.push(`${label}: server.base must be an absolute route path like /api, got ${JSON.stringify(raw.server.base)}`)
      }
      if (raw.server.health !== undefined) {
        if (typeof raw.server.health !== 'string' || !raw.server.health.startsWith('/') || raw.server.health.includes('..')) {
          errors.push(`${label}: server.health must be an absolute route path, got ${JSON.stringify(raw.server.health)}`)
        }
      }
    }
  }

  if (raw.build !== undefined) {
    if (!isObject(raw.build)) {
      errors.push(`${label}: build must be an object`)
    } else {
      if (typeof raw.build.script !== 'string' || !SCRIPT.test(raw.build.script)) {
        errors.push(`${label}: build.script must be an npm script name, got ${JSON.stringify(raw.build.script)}`)
      }
      if (raw.build.cwd !== undefined) {
        const cwdError = relativePath(raw.build.cwd, { allowRoot: true })
        if (cwdError) errors.push(`${label}: build.cwd ${cwdError}`)
      }
    }
  }

  if (root && checkFiles) {
    for (const rel of files) {
      if (!existsSync(join(root, rel))) errors.push(`${label}: client entry ${JSON.stringify(rel)} does not exist at ${join(root, rel)}`)
    }
  }

  if (root === null && raw.package) {
    warnings.push(`${label}: built-in descriptor only; runtime package ${raw.package} is not resolved here`)
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    descriptor: errors.length ? null : raw,
    files: errors.length ? [] : files,
    hooks,
  }
}

/** The capabilities a site may request from a provider. Unknown names are data, not a role. */
export function requestedCapabilities(descriptor, requested) {
  if (!requested || !requested.length) return { ok: true, capabilities: descriptor.capabilities || [] }
  const available = new Set(descriptor.capabilities || [])
  const unknown = requested.filter((cap) => !available.has(cap))
  return unknown.length
    ? { ok: false, error: `capabilities not provided: ${unknown.join(', ')} (available: ${[...available].join(', ') || 'none'})` }
    : { ok: true, capabilities: requested }
}
