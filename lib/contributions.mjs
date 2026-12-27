// lib/contributions.mjs - namespaces for everything a tree can extend.
//
// coreforge, prestruct, freestruct and an app provider all have "islands" and
// "hooks", and they are not the same things: coreforge's islands are the
// site-owned registry the shell mounts; prestruct's islands are the runtime
// that does the mounting; freestruct's hooks are post-render injection slots;
// a provider's island is one component it offers. A bare `islands` therefore
// names nothing in particular. Every contribution is `${namespace}:${name}`,
// and this module is the one classifier the CLI, the gates and the docs share.

export const KIND = Object.freeze({
  HOOK: 'hook',
  ISLAND: 'island',
  CAPABILITY: 'capability',
  SERVER: 'server',
})

export const LAYER = Object.freeze({
  SHELL: 'shell',
  SITE: 'site',
  DEPENDENCY: 'dependency',
  PROVIDER: 'provider',
})

// The site-owned slots the shell creates and `update` protects. These are the
// only hooks coreforge itself promises; a dependency hook (`prestruct:postBuild`)
// is a different namespace and a different owner.
export const CORE_HOOKS = Object.freeze({
  head: 'web/head.html',
  shellBefore: 'web/src/pages/shell.jsx',
  shellAfter: 'web/src/pages/shell.jsx',
  layout: 'web/src/pages/layout.jsx',
  nav: 'web/src/pages/nav.js',
  routes: 'web/src/pages/routes.jsx',
  seo: 'web/src/pages/seo.js',
  styles: 'web/src/pages.css',
  islands: 'web/src/AppIslands.jsx',
  functions: 'functions/',
  build: 'site.config.js#build',
})

export const SHELL_NAMESPACE = 'coreforge'
export const SITE_NAMESPACE = 'site'

// The dependencies coreforge composes at build time. Their hooks and islands
// are real, but coreforge neither owns nor provisions them; a provider that
// requires one is reporting a dependency, not asking the shell for a file.
export const DEPENDENCIES = Object.freeze({
  prestruct: Object.freeze({ package: 'prestruct', kinds: Object.freeze(['hook', 'island']) }),
  freestruct: Object.freeze({ package: 'freestruct', kinds: Object.freeze(['hook']) }),
})

const RESERVED = new Set([SHELL_NAMESPACE, SITE_NAMESPACE, ...Object.keys(DEPENDENCIES)])
const ID = /^[a-z][a-z0-9-]*$/
const HOOK_NAME = /^[A-Za-z][A-Za-z0-9]*$/
const NAME = /^[a-z][a-z0-9-]*$/

/** A provider id may not shadow a layer coreforge already names. */
export function providerIdError(id) {
  if (typeof id !== 'string' || !ID.test(id)) return `must be a lowercase identifier, got ${JSON.stringify(id)}`
  if (RESERVED.has(id)) return `${JSON.stringify(id)} is a reserved namespace (${[...RESERVED].join(', ')})`
  return null
}

export const contributionId = (namespace, name) => `${namespace}:${name}`

/** Parse `namespace:name`; a bare island is site-local, a bare hook is not. */
export function parseContribution(token, { kind = KIND.HOOK, allowBare = false } = {}) {
  if (typeof token !== 'string' || !token.trim()) return { ok: false, error: 'must be a non-empty contribution name' }
  const raw = token.trim()
  const parts = raw.split(':')
  let namespace
  let name
  if (parts.length === 1) {
    if (!allowBare) {
      return {
        ok: false,
        error: `${JSON.stringify(raw)} is not namespaced - use ${SHELL_NAMESPACE}:${raw} for a shell hook, or the owner's namespace`,
      }
    }
    namespace = SITE_NAMESPACE
    name = raw
  } else if (parts.length === 2) {
    namespace = parts[0]
    name = parts[1]
  } else {
    return { ok: false, error: `${JSON.stringify(raw)} has more than one namespace separator` }
  }
  if (!ID.test(namespace)) return { ok: false, error: `${JSON.stringify(raw)} has an invalid namespace ${JSON.stringify(namespace)}` }
  const nameRe = kind === KIND.HOOK ? HOOK_NAME : NAME
  if (!nameRe.test(name)) {
    return {
      ok: false,
      error: `${JSON.stringify(raw)} has an invalid ${kind} name ${JSON.stringify(name)}` +
        (kind === KIND.HOOK ? ' (hooks are camelCase)' : ' (names are lowercase-with-dashes)'),
    }
  }
  return { ok: true, namespace, name, id: contributionId(namespace, name) }
}

const integrations = (site) => (Array.isArray(site?.integrations) ? site.integrations.filter((entry) => entry && typeof entry.id === 'string') : [])

/** The provider namespaces this site declares, in declaration order. */
export function providerNamespaces(site) {
  return new Set(integrations(site).map((entry) => entry.id))
}

/** Classify one contribution without reading or writing the tree. */
export function classifyContribution(token, { kind = KIND.HOOK, site = null, allowBare = false } = {}) {
  const parsed = parseContribution(token, { kind, allowBare })
  if (!parsed.ok) return parsed
  const { namespace, name, id } = parsed
  if (namespace === SHELL_NAMESPACE) {
    if (kind !== KIND.HOOK) {
      return { ...parsed, ok: false, error: `${id}: ${SHELL_NAMESPACE} owns hooks, not ${kind}s` }
    }
    if (!Object.hasOwn(CORE_HOOKS, name)) {
      return {
        ok: false,
        ...parsed,
        error: `${id}: unknown coreforge hook ${JSON.stringify(name)} (known: ${Object.keys(CORE_HOOKS).join(', ')})`,
      }
    }
    return { ok: true, ...parsed, owner: SHELL_NAMESPACE, layer: LAYER.SHELL, status: LAYER.SHELL, path: CORE_HOOKS[name] }
  }
  if (namespace === SITE_NAMESPACE) {
    if (kind !== KIND.ISLAND) {
      return { ...parsed, ok: false, error: `${id}: site owns islands, not ${kind}s; shell hooks are ${SHELL_NAMESPACE}:*` }
    }
    return { ok: true, ...parsed, owner: SITE_NAMESPACE, layer: LAYER.SITE, status: LAYER.SITE }
  }
  const dependency = DEPENDENCIES[namespace]
  if (dependency) {
    if (!dependency.kinds.includes(kind)) {
      return { ...parsed, ok: false, error: `${id}: ${namespace} does not publish ${kind}s` }
    }
    return {
      ok: true,
      ...parsed,
      owner: namespace,
      layer: LAYER.DEPENDENCY,
      status: LAYER.DEPENDENCY,
      package: dependency.package,
    }
  }
  if (integrations(site).some((entry) => entry.id === namespace)) {
    if (![KIND.ISLAND, KIND.CAPABILITY, KIND.SERVER].includes(kind)) {
      return { ...parsed, ok: false, error: `${id}: provider ${namespace} does not publish host ${kind}s` }
    }
    return { ok: true, ...parsed, owner: namespace, layer: LAYER.PROVIDER, status: LAYER.PROVIDER }
  }
  return {
    ...parsed,
    ok: false,
    error: `${id}: unknown namespace ${JSON.stringify(namespace)} - expected ${SHELL_NAMESPACE}, ${SITE_NAMESPACE}, ` +
      `a dependency (${Object.keys(DEPENDENCIES).join(', ')}), or a declared integration`,
  }
}

/** A display label for the dependency a namespaced requirement points at. */
export function dependencyFor(namespace) {
  return DEPENDENCIES[namespace] || null
}
