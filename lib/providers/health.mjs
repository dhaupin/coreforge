// lib/providers/health.mjs - what a provider needs at run time, not at build
// time. Values are never read or printed: only the name, whether it is set,
// and whether it is declared public.
import { resolveIntegrations } from './resolve.mjs'

const present = (env, name) => typeof env[name] === 'string' && env[name].length > 0

/**
 * @param {object} site
 * @param {{ root: string, env?: NodeJS.ProcessEnv, base?: string|null }} options
 */
export function envReport(site, { root, env = process.env, base = null } = {}) {
  const resolved = resolveIntegrations(site, { root })
  const integrations = []
  const errors = [...(resolved.errors || [])]
  const warnings = [...(resolved.warnings || [])]
  let baseError = null
  if (base) {
    try {
      new URL(base)
    } catch {
      baseError = `base ${JSON.stringify(base)} is not an absolute URL`
      errors.push(baseError)
    }
  }
  for (const entry of resolved.integrations) {
    const declared = entry.resolved.descriptor.env || []
    const rows = declared.map((item) => ({
      name: item.name,
      public: item.public,
      required: item.required !== false,
      present: present(env, item.name),
    }))
    for (const row of rows) {
      if (row.required && !row.present) errors.push(`${entry.id}: ${row.name} is not set`)
    }
    const health = entry.resolved.descriptor.server?.health || null
    const healthUrl = health && base && !baseError ? new URL(health, base).toString() : null
    integrations.push({
      id: entry.id,
      builtin: Boolean(entry.resolved.builtin),
      installed: entry.resolved.installed !== false,
      env: rows,
      health: health ? { path: health, url: healthUrl, status: 'declared' } : null,
    })
  }
  return { contract: 'coreforge.health@1', root, integrations, errors, warnings, ok: errors.length === 0 }
}

/** Probe declared health endpoints. Only runs when the caller asked for it. */
export async function probeHealth(report, { timeout = 5000 } = {}) {
  const out = { ...report, integrations: report.integrations.map((entry) => ({ ...entry, health: entry.health ? { ...entry.health } : null })) }
  const errors = [...report.errors]
  for (const entry of out.integrations) {
    if (!entry.health) continue
    if (!entry.health.url) {
      entry.health.status = 'unresolved'
      continue
    }
    try {
      const response = await fetch(entry.health.url, { method: 'GET', signal: AbortSignal.timeout(timeout) })
      entry.health.status = response.ok ? 'up' : `http-${response.status}`
      entry.health.code = response.status
      if (!response.ok) errors.push(`${entry.id}: health ${entry.health.url} answered ${response.status}`)
    } catch (e) {
      entry.health.status = 'unreachable'
      entry.health.error = e?.name === 'TimeoutError' ? `timeout after ${timeout}ms` : e?.code || e?.message || 'unreachable'
      errors.push(`${entry.id}: health ${entry.health.url} ${entry.health.error}`)
    }
  }
  return { ...out, errors, ok: errors.length === 0 }
}
