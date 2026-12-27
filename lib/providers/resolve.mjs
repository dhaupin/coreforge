// lib/providers/resolve.mjs - find and read a provider descriptor.
//
// Three sources, one shape:
//   - a local file or directory (./providers/booking, ../pkg)
//   - an installed npm package (source names a package, we read its
//     coreforge.provider field or coreforge.provider.json)
//   - a built-in descriptor id (appstruct), which is data in this package and
//     never an npm dependency of coreforge.
//
// Resolution is read-only. It never installs a package and never imports the
// provider's runtime.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readJson } from '../read-json.cjs'
import { providerError, validateDescriptor, descriptorHash, CONTRACT } from './contract.mjs'
import { providerIdError } from '../contributions.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const DESCRIPTORS = join(HERE, 'descriptors')

const isPathLike = (source) => source.startsWith('.') || source.startsWith('/') || /^[A-Za-z]:/.test(source)
const exists = (p) => existsSync(p)

function descriptorPathIn(dir, label) {
  const direct = join(dir, 'coreforge.provider.json')
  if (exists(direct)) return { file: direct, label: direct }
  const pkgFile = join(dir, 'package.json')
  if (!exists(pkgFile)) return null
  let pkg
  try {
    pkg = readJson(pkgFile, `${label} package.json`)
  } catch (e) {
    throw providerError(e.message, e.code || 'coreforge_provider')
  }
  const rel = pkg.coreforge?.provider
  if (rel === undefined) return null
  if (typeof rel !== 'string') throw providerError(`${label}: package.json coreforge.provider must be a path string`)
  const file = resolve(dir, rel)
  if (!file.startsWith(resolve(dir) + sep)) {
    throw providerError(`${label}: package.json coreforge.provider escapes ${dir}: ${JSON.stringify(rel)}`)
  }
  if (!exists(file)) throw providerError(`${label}: package.json names coreforge.provider ${JSON.stringify(rel)}, but ${file} does not exist`)
  return { file, label: file }
}

function descriptorFromPath(abs, label) {
  const stat = statSync(abs)
  if (stat.isDirectory()) {
    const found = descriptorPathIn(abs, label)
    if (!found) {
      throw providerError(`${label}: no coreforge.provider.json and no package.json coreforge.provider at ${abs}`)
    }
    return { file: found.file, root: abs }
  }
  if (!/\.json$/i.test(abs)) throw providerError(`${label}: a provider descriptor must be .json, got ${abs}`)
  return { file: abs, root: dirname(abs) }
}

function readDescriptor(file, label, root, checkFiles) {
  let raw
  try {
    raw = readJson(file, label)
  } catch (e) {
    return { ok: false, errors: [e.message], warnings: [], descriptor: null, files: [], hooks: [] }
  }
  return validateDescriptor(raw, { label, root, checkFiles })
}

/**
 * @param {string} source package name, built-in id, or local path
 * @param {{ root?: string|null, checkFiles?: boolean }} options
 * @returns {object} a resolved provider or a refusal-shaped result
 */
export function resolveProvider(source, { root = null, checkFiles = true } = {}) {
  const label = String(source || '')
  if (!label.trim()) return { ok: false, source: label, errors: ['provider source is empty'] }

  // A local source is explicit; never let a bare name silently become a path.
  const local = isPathLike(label) || (root && exists(join(root, label)))
  if (local) {
    const abs = resolve(root || process.cwd(), label)
    if (!exists(abs)) return { ok: false, source: label, errors: [`${label}: no provider at ${abs}`] }
    try {
      const where = descriptorFromPath(abs, label)
      const read = readDescriptor(where.file, relative(root || process.cwd(), where.file) || where.file, where.root, checkFiles)
      return {
        ok: read.ok,
        source: label,
        builtin: false,
        installed: true,
        descriptorPath: where.file,
        root: where.root,
        hash: read.descriptor ? descriptorHash(read.descriptor) : null,
        ...read,
      }
    } catch (e) {
      return { ok: false, source: label, errors: [e.message], builtin: false, installed: true }
    }
  }

  // A package source: resolve from the site's own node_modules. This is the
  // independent-package path; coreforge never installs it.
  const pkgRoot = root ? join(root, 'node_modules', label) : null
  if (pkgRoot && exists(pkgRoot)) {
    try {
      const where = descriptorFromPath(pkgRoot, label)
      const read = readDescriptor(where.file, relative(root, where.file), where.root, checkFiles)
      return {
        ok: read.ok,
        source: label,
        builtin: false,
        installed: true,
        package: label,
        descriptorPath: where.file,
        root: where.root,
        hash: read.descriptor ? descriptorHash(read.descriptor) : null,
        ...read,
      }
    } catch (e) {
      return { ok: false, source: label, errors: [e.message], builtin: false, installed: true, package: label }
    }
  }

  // A built-in descriptor is data shipped with the tool. It is a seed, not a
  // runtime dependency; an installed package with the same name wins above.
  const builtin = join(DESCRIPTORS, `${label}.json`)
  if (/^[a-z][a-z0-9-]*$/.test(label) && exists(builtin)) {
    const read = readDescriptor(builtin, `builtin:${label}`, null, false)
    return {
      ok: read.ok,
      source: label,
      builtin: true,
      installed: false,
      descriptorPath: builtin,
      root: null,
      hash: read.descriptor ? descriptorHash(read.descriptor) : null,
      ...read,
    }
  }

  return {
    ok: false,
    source: label,
    builtin: false,
    installed: false,
    errors: [
      `${label}: no provider descriptor found - install the package, pass a path (./providers/${label}), ` +
        'or use a built-in id',
    ],
  }
}

const ALLOWED_INTEGRATION_KEYS = new Set(['id', 'source', 'version', 'capabilities'])

/**
 * Resolve every integration a site declares. A missing or empty list is a
 * clean zero, not a failure: most sites are static.
 */
export function resolveIntegrations(site, { root, checkFiles = true } = {}) {
  const errors = []
  const warnings = []
  const integrations = []
  if (site?.integrations === undefined) return { ok: true, integrations, errors, warnings }
  if (!Array.isArray(site.integrations)) {
    return { ok: false, integrations, errors: ['site.config.js: integrations must be an array'], warnings }
  }
  const seen = new Set()
  site.integrations.forEach((entry, i) => {
    const where = `site.config.js: integrations[${i}]`
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${where} must be an object like { id: 'appstruct', source: '@appstruct/coreforge-provider' }`)
      return
    }
    for (const key of Object.keys(entry)) {
      if (!ALLOWED_INTEGRATION_KEYS.has(key)) errors.push(`${where}: unknown integration key ${JSON.stringify(key)}`)
    }
    if (typeof entry.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(entry.id)) {
      errors.push(`${where}.id must be a lowercase identifier, got ${JSON.stringify(entry.id)}`)
      return
    }
    const idError = providerIdError(entry.id)
    if (idError) {
      errors.push(`${where}.id ${idError}`)
      return
    }
    if (seen.has(entry.id)) {
      errors.push(`${where}.id ${entry.id} is declared twice`)
      return
    }
    seen.add(entry.id)
    const source = entry.source === undefined ? entry.id : entry.source
    if (typeof source !== 'string' || !source.trim()) {
      errors.push(`${where}.source must be a package name, a path, or a built-in id`)
      return
    }
    const resolved = resolveProvider(source, { root, checkFiles })
    if (!resolved.ok) {
      errors.push(...(resolved.errors || [`${where}: provider ${source} did not resolve`]).map((e) => `${where}: ${e}`))
      return
    }
    if (resolved.descriptor.id !== entry.id) {
      errors.push(`${where}.id is ${entry.id}, but ${source} describes ${resolved.descriptor.id}`)
      return
    }
    if (entry.version !== undefined && entry.version !== resolved.descriptor.version) {
      errors.push(
        `${where}.version is ${JSON.stringify(entry.version)}, but ${source} describes ${JSON.stringify(resolved.descriptor.version)} - pin the version the provider actually is`,
      )
      return
    }
    const wanted = entry.capabilities
    if (wanted !== undefined && (!Array.isArray(wanted) || wanted.some((c) => typeof c !== 'string' || !/^[a-z][a-z0-9-]*$/.test(c)))) {
      errors.push(`${where}.capabilities must be an array of lowercase capability names`)
      return
    }
    const available = new Set(resolved.descriptor.capabilities || [])
    const unknown = (wanted || []).filter((c) => !available.has(c))
    if (unknown.length) {
      errors.push(`${where}.capabilities not provided: ${unknown.join(', ')} (available: ${[...available].join(', ') || 'none'})`)
      return
    }
    if (resolved.installed === false) {
      warnings.push(`${where}: ${source} is a built-in descriptor; install ${resolved.descriptor.package || source} to run it`)
    }
    integrations.push({
      id: entry.id,
      source,
      version: entry.version,
      capabilities: wanted || resolved.descriptor.capabilities || [],
      resolved,
    })
  })
  return { ok: errors.length === 0, integrations, errors, warnings }
}

export function readProviderFile(file, label = file) {
  return readDescriptor(file, label, dirname(file), true)
}
