// lib/providers/recipe.mjs - a railyard recipe is data.
//
// Railyard selects a recipe and opens the PR; coreforge resolves it without
// writing. The recipe carries the identity answers `create` would consume, the
// web shape, and the provider list. One contract, one shape, no second site
// config: the server's plan and the CLI's `create` read the same answers.
import { readJson } from '../read-json.cjs'
import { siteFromAnswers } from '../scaffold.mjs'
import { validateAnswers, validateWeb } from '../identity.mjs'
import { providerIdError } from '../contributions.mjs'
import { resolveProvider } from './resolve.mjs'
import { listIntegrations } from './plan.mjs'

export const RECIPE_CONTRACT = 'coreforge.recipe@1'
const ID = /^[a-z][a-z0-9-]*$/

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

/** Validate a recipe and resolve its providers. Nothing is written. */
export function validateRecipe(raw, { root = null, version = '0.0.0', checkFiles = true } = {}) {
  const errors = []
  const warnings = []
  if (!isObject(raw)) return { ok: false, errors: ['recipe must be a JSON object'], warnings, recipe: null, site: null, plan: null }
  for (const key of Object.keys(raw)) {
    if (!['contract', 'name', 'description', 'answers', 'web', 'integrations'].includes(key)) {
      errors.push(`unknown key ${JSON.stringify(key)} - a recipe carries contract, name, description, answers, web, integrations`)
    }
  }
  if (raw.contract !== RECIPE_CONTRACT) {
    errors.push(`contract must be ${JSON.stringify(RECIPE_CONTRACT)}, got ${JSON.stringify(raw.contract)}`)
  }
  if (typeof raw.name !== 'string' || !ID.test(raw.name)) {
    errors.push(`name must be a lowercase identifier, got ${JSON.stringify(raw.name)}`)
  }
  if (raw.description !== undefined && (typeof raw.description !== 'string' || !raw.description.trim())) {
    errors.push('description must be a non-empty string when declared')
  }
  if (!isObject(raw.answers)) {
    errors.push('answers must be an object carrying the identity answers create consumes')
  }
  const integrations = raw.integrations === undefined ? [] : raw.integrations
  if (!Array.isArray(integrations)) errors.push('integrations must be an array of { source, capabilities? } entries')
  else {
    const seen = new Set()
    integrations.forEach((entry, i) => {
      const where = `integrations[${i}]`
      if (!isObject(entry)) {
        errors.push(`${where} must be an object like { source: './providers/x', capabilities: [] }`)
        return
      }
      for (const key of Object.keys(entry)) {
        if (!['id', 'source', 'capabilities'].includes(key)) errors.push(`${where}: unknown key ${JSON.stringify(key)}`)
      }
      if (typeof entry.source !== 'string' || !entry.source.trim()) errors.push(`${where}.source must be a package, path, or built-in id`)
      if (entry.id !== undefined && providerIdError(entry.id)) errors.push(`${where}.id ${providerIdError(entry.id)}`)
      if (entry.capabilities !== undefined && !Array.isArray(entry.capabilities)) errors.push(`${where}.capabilities must be an array`)
      if (entry.id && seen.has(entry.id)) errors.push(`${where}.id ${entry.id} is declared twice`)
      if (entry.id) seen.add(entry.id)
    })
  }
  if (raw.web !== undefined) {
    if (!isObject(raw.web)) errors.push('web must be an object (the same shape site.config.js carries)')
    else {
      const webErrors = validateWeb({ web: raw.web })
      errors.push(...webErrors.map((error) => `web: ${error}`))
    }
  }
  let site = null
  if (isObject(raw.answers)) {
    try {
      site = siteFromAnswers(raw.answers, version)
    } catch (e) {
      errors.push(`answers: ${e.message}`)
    }
    if (site) {
      if (raw.web !== undefined) site.web = raw.web
      const answerErrors = validateAnswers(site)
      errors.push(...answerErrors.map((error) => `answers: ${error}`))
    }
  }
  if (site && Array.isArray(integrations)) {
    // Resolve each source first so an entry may omit its id and still be
    // checked against the descriptor it names. The site carries the
    // integrations only for the plan; nothing is written to disk.
    site.integrations = integrations.map((entry) => {
      const resolved = resolveProvider(entry.source, { root, checkFiles })
      if (!resolved.ok) {
        errors.push(...(resolved.errors || [`${entry.source}: provider did not resolve`]))
        return { id: entry.id || 'invalid', source: entry.source, capabilities: entry.capabilities || [] }
      }
      const id = entry.id || resolved.descriptor.id
      return { id, source: entry.source, capabilities: entry.capabilities || [] }
    })
    const plan = listIntegrations(site, { root, checkFiles, checkHost: false })
    errors.push(...plan.errors)
    warnings.push(...plan.warnings)
    if (plan.ok) {
      return { ok: errors.length === 0, errors: [...new Set(errors)], warnings, recipe: raw, site, plan, integrations: plan.integrations }
    }
    return { ok: false, errors: [...new Set(errors)], warnings, recipe: raw, site, plan, integrations: plan.integrations }
  }
  return { ok: errors.length === 0, errors: [...new Set(errors)], warnings, recipe: raw, site, plan: null, integrations: [] }
}

/** Read and validate a recipe file. */
export function readRecipe(file, options = {}) {
  const raw = readJson(file, file)
  return validateRecipe(raw, options)
}
