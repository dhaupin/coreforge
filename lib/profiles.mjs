/**
 * profiles.mjs - the site-type registry.
 *
 * A site type is a profile (pages/data/docs) plus a theme, never a shell fork.
 * A profile declares the routes a site of that type must have and whether the
 * docs lane is on. site.config.js overrides any of it; check-profile proves the
 * declaration and the config agree.
 */
export const PROFILES = {
  landing: {
    label: 'Landing + docs',
    routes: ['/', '/terms', '/privacy'],
    docs: true,
  },
  content: {
    label: 'Content / blog',
    routes: ['/', '/terms', '/privacy'],
    docs: true,
  },
  docs: {
    label: 'Docs only',
    routes: ['/'],
    docs: true,
    docsOnly: true,
  },
  app: {
    label: 'Application',
    routes: ['/'],
    docs: false,
  },
  // #151: the same routes as a landing site, shipped without a client runtime.
  // `static: true` is the contract the rest of the shell reads - the ssr.config
  // adapter derives `hydrate: false` from it, and static-profile:check reads the
  // shipped output to prove the promise held.
  static: {
    label: 'Static (prerendered, no client bundle)',
    routes: ['/', '/terms', '/privacy'],
    docs: true,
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

export function checkProfile(site) {
  const problems = []
  const name = site.profile || 'landing'
  const profile = PROFILES[name]
  if (!profile) {
    problems.push(`unknown profile "${name}" (known: ${profileNames().join(', ')})`)
    return { ok: false, problems, name, profile: null }
  }
  const paths = (site.routes || []).map((r) => r.path)
  for (const required of profile.routes) {
    if (!paths.includes(required)) problems.push(`profile "${name}" requires route ${required}`)
  }
  if (profile.docs === false && site.docs?.enabled !== false) problems.push(`profile "${name}" requires docs.enabled: false`)
  if (profile.docs === true && site.docs?.enabled === false) problems.push(`profile "${name}" requires docs.enabled: true`)
  if (profile.docsOnly && site.docsOnly !== true) problems.push(`profile "${name}" requires docsOnly: true`)
  return { ok: problems.length === 0, problems, name, profile }
}
