/**
 * profiles.mjs - the site-type registry.
 *
 * A site type is a profile (pages/data/docs) plus a theme, never a shell fork.
 * A profile declares the routes a site of that type must have; the two halves
 * are switches, not types: `docsOnly` (web off) is what makes `docs` a type,
 * and `docs.enabled` (docs off) is a config switch any profile may set. The
 * retired `app` profile was the docs-off switch spelled as a type - it had no
 * consumer (15 family repos scanned, none declared it), and it could not be
 * stamped, because the template ships the docs half. site.config.js overrides
 * any of it; check-profile proves the declaration and the config agree.
 */
export const PROFILES = {
  landing: {
    label: 'Landing + docs',
    routes: ['/', '/terms', '/privacy'],
  },
  content: {
    label: 'Content / blog',
    routes: ['/', '/terms', '/privacy'],
  },
  docs: {
    label: 'Docs only',
    routes: ['/'],
    docsOnly: true,
  },
  // #151: the same routes as a landing site, shipped without a client runtime.
  // `static: true` is the contract the rest of the shell reads - the ssr.config
  // adapter derives `hydrate: false` from it, and static-profile:check reads the
  // shipped output to prove the promise held.
  static: {
    label: 'Static (prerendered, no client bundle)',
    routes: ['/', '/terms', '/privacy'],
    static: true,
  },
}

export function profileNames() {
  return Object.keys(PROFILES)
}

export function resolveProfile(site) {
  const name = site.profile || 'landing'
  const profile = PROFILES[name]
  if (!profile) throw new Error(`unknown profile: ${name}`)
  return { name, ...profile }
}

export function checkProfile(site, { skipRoutes = false } = {}) {
  const problems = []
  const name = site.profile || 'landing'
  const profile = PROFILES[name]
  if (!profile) {
    problems.push(`unknown profile "${name}" (known: ${profileNames().join(', ')})`)
    return { ok: false, problems, name, profile: null, routesSkipped: skipRoutes }
  }
  // An external app owns its route table (usually in the app's own ssr.config);
  // requiring the shell's route names here would force the app to duplicate it.
  const paths = (site.routes || []).map((r) => r.path)
  if (!skipRoutes) for (const required of profile.routes) {
    if (!paths.includes(required)) problems.push(`profile "${name}" requires route ${required}`)
  }
  // `docs.enabled` is deliberately unconstrained: docs off is a switch any
  // profile may set (the retired `app` profile was that switch spelled as a
  // type). `docsOnly` is different - it decides which half the routes describe,
  // so it stays the `docs` type's own declaration.
  if (profile.docsOnly && site.docsOnly !== true) problems.push(`profile "${name}" requires docsOnly: true`)
  return { ok: problems.length === 0, problems, name, profile, routesSkipped: skipRoutes }
}
