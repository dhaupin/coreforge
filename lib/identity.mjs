// lib/identity.mjs - validate the shape of the one identity file.
//
// site.config.js is authored once and read everywhere, so a malformed field
// there travels into every generated surface before anything notices. The
// load-bearing case is `docs.host`: docs/_config.yml's `url` and
// freestruct.config.yml's `site.url` take it verbatim, and the docs lane's
// strict link check reads a scheme-less `host/path` href as a RELATIVE path -
// so a missing scheme turns every internal doc link into a broken one at
// deploy time, far from the typo that caused it. Validate at the authoring
// point so the failure names the field and the fix.
//
// Both `coreforge create` (the answers it was handed) and `coreforge sync`
// (the committed config) call this, so the invariant holds on the way in and
// on every regeneration.

import { validateSite } from 'site-identity'

// The origin grammar is site-identity's, not this tree's: `validateSite` refuses
// credentials, a query, a fragment and a path in `url` and `docs.host`, in one
// sentence per shape. What stays local is the weaker question a guard asks -
// "is this a URL at all" - because a malformed value must not be re-reported by
// a rule about arithmetic or links (one cause, one message).
const isHttpUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v)
const looksHttp = (v) => typeof v === 'string' && /^https?:\/\//.test(v)

// Returns an array of human-readable errors (empty = valid).
// Every field below is rendered unguarded by sync (a template string reads
// `s.wordmark.accent`), so a missing one used to surface as a TypeError deep
// in the write loop. Name the field instead. This is the composed config's
// contract, so `create` - which validates the answers it was handed, a
// narrower shape - does not call it.
const REQUIRED_STRINGS = [
  'name',
  'description',
  'repo',
  'author',
  'wordmark.accent',
  'maker.label',
  'maker.url',
  'org.name',
  'org.url',
  'theme.themeKey',
  'theme.schemeKey',
]

const pick = (site, field) => field.split('.').reduce((node, key) => node?.[key], site)

// org and maker are rendered as hrefs on every page, so a bare value ("qasub")
// bakes a relative link that resolves against the page - the shipped-tree audit
// catches it, but only once the tree exists and has been built. Same reasoning
// as docs.host: a link value with no scheme is a broken link waiting to happen.
const bareLink = (field, value) =>
  value && !isHttpUrl(value)
    ? `${field} must be an absolute http(s) URL, got ${JSON.stringify(value)} - it is rendered as a link on every page`
    : null

// A line break cannot survive into a one-line config, YAML or JSON value: it
// breaks the literal instead of rendering, and create used to discover that in
// sync, after it had written the tree.
const isNpmPackageName = (v) =>
  v.length > 0 &&
  v.length <= 214 &&
  !v.startsWith('.') &&
  !v.startsWith('_') &&
  !v.includes('..') &&
  /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/.test(v)

const SINGLE_LINE = /[\u0000-\u001f\u2028\u2029]/
const singleLine = (field, value) =>
  SINGLE_LINE.test(value) ? `${field} must be a single line - it is written into one-line config, YAML and JSON values` : null

// The flat shape `create` composes from its answers (lib/scaffold.mjs
// siteFromAnswers), before sync nests it into site.config.js. Narrower than
// REQUIRED_STRINGS on purpose: the nesting is sync's job, and create validates
// the values it was handed - which is what has to hold before a file is written.
const ANSWER_STRINGS = ['name', 'description', 'repo', 'author', 'tagline', 'makerLabel', 'orgName', 'keywords']

export function validateAnswers(site) {
  const errors = []
  for (const field of ANSWER_STRINGS) {
    const value = site[field]
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`${field} is required (a non-empty string)`)
    } else {
      const line = singleLine(field, value)
      if (line) errors.push(line)
    }
  }
  // npm validates the package name at publish time - after the tag exists - and
  // a display name is not a package name: "Vant OS" stamped `"name": "Vant OS"`
  // and the cut died with `Invalid name`. The name is the slug (or the caller's
  // own `--npm` answer), so this only fires for a name that slugs to nothing or
  // an answer that is not a package name at all.
  const packageName = site.packageName === undefined ? null : String(site.packageName)
  if (packageName !== null && !isNpmPackageName(packageName)) {
    errors.push(
      `package name ${JSON.stringify(packageName)} is not a valid npm package name (lowercase, no spaces, no leading dot or underscore, no "..") - ` +
        'it is written into package.json, and npm refuses it at publish time; pass a --name that slugs to one, or --npm <package name>',
    )
  }
  // The publish lane compares the tag to this version, and npm refuses to pack
  // a non-semver one: a tree stamped with "2.1" cannot publish at all.
  const version = String(site.siteVersion ?? '')
  if (version && !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    errors.push(`version must be semver (X.Y.Z), got ${JSON.stringify(version)} - the publish lane compares the tag to it`)
  }
  for (const [field, value] of [['org', site.org], ['npm', site.npm]]) {
    const bad = bareLink(field, value)
    if (bad) errors.push(bad)
  }
  // `--repo` takes `owner/name` and expands it once, before this runs; anything
  // else has to be an absolute URL. A bare word ("dhaupin") is neither, and it
  // used to reach site.config.js and die in the derived-surface pass - after 98
  // files were written, leaving a tree whose own doctor fails.
  const repo = String(site.repo ?? '').trim()
  if (repo && !isHttpUrl(repo)) {
    errors.push(`repo must be owner/name or an absolute http(s) URL, got ${JSON.stringify(repo)} - it is rendered as a link on every page`)
  }
  // poststruct grades the baked description at 70-165 chars, so a description
  // outside that window stamps a tree its own meta gate refuses. The derived
  // one is built to fit (lib/scaffold.mjs); a supplied one is refused here.
  if (site.descriptionSource === 'answer') {
    const d = String(site.description ?? '').trim()
    if (d.length < 70 || d.length > 165) {
      errors.push(`description must be 70-165 chars (the meta gate's window), got ${d.length}`)
    }
  }
  return errors
}

// A one-word brand legitimately has no "rest" - the whole word is the accent.
const REQUIRED_EMPTY_OK = ['wordmark.rest']

export function validateRenderable(site) {
  // validateIdentity's base contract names a null/array/scalar config; this
  // function renders it and must not be the thing that throws after that.
  if (!site || typeof site !== 'object' || Array.isArray(site)) return []
  const errors = []
  for (const field of REQUIRED_STRINGS) {
    const value = pick(site, field)
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`${field} is required (a non-empty string) - sync renders it into every generated surface`)
    } else {
      const line = singleLine(field, value)
      if (line) errors.push(line)
    }
  }
  const overrides = site.theme?.overrides
  if (overrides !== undefined) {
    if (typeof overrides !== 'object' || overrides === null || Array.isArray(overrides)) {
      errors.push('theme.overrides must be an object of CSS custom properties, e.g. { "--paper": "#0a1113" }')
    } else {
      for (const [key, value] of Object.entries(overrides)) {
        if (!/^--[a-z0-9-]+$/i.test(key)) {
          errors.push(`theme.overrides["${key}"] must be a CSS custom property (--name)`)
        }
        if (typeof value !== 'string' || !value.trim() || /[;{}]/.test(value)) {
          errors.push(`theme.overrides["${key}"] must be a non-empty string with no ; { } - it is written into a stylesheet`)
        }
      }
    }
  }
  for (const field of REQUIRED_EMPTY_OK) {
    if (typeof pick(site, field) !== 'string') {
      errors.push(`${field} is required (a string, may be empty) - sync renders it into every generated surface`)
    }
  }
  return errors
}

// The docs mount is one fact: `docs.url` must be `docs.host + docs.baseurl`.
// The lane joins the two everywhere (canonical, og:url, the sitemap), so a
// third value serves every internal link from a mount that does not exist -
// and `create` derived the three apart, so a tree could pass every other gate
// with a docs.url nobody serves.
const mountArithmetic = (site) => {
  if (!looksHttp(site.docs?.host) || !isHttpUrl(site.docs?.url)) return []
  const expected = site.docs.host + String(site.docs.baseurl ?? '')
  if (String(site.docs.url).replace(/\/+$/, '') === expected) return []
  return [
    `docs.url must be docs.host + docs.baseurl (${JSON.stringify(expected)}), got ${JSON.stringify(site.docs.url)} - ` +
      `the docs lane joins the two, so a third value serves every internal link from a mount that does not exist`,
  ]
}

// The site half of a monorepo (issue #325): `release.packages` gives a tree one
// tag per package, and `docs.packages` gives it one docs section per package.
// A tree that already declares its packages should not declare them twice, so
// the docs list defaults to the release list and a `mount` defaults to the
// package directory's basename - `{ dir: 'components/security' }` serves that
// package's docs at `/security/` with no second list to drift. An entry is
// `declared` when `docs.packages` named it: a package the site defaulted into
// may ship no docs (the release lane does not need them), while a package the
// site listed on purpose and then left empty is a mistake worth naming.
const MOUNT_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._~-]*$/
const MOUNT_RESERVED = new Set(['assets', '_data', '_layouts', '_includes'])

export function docPackages(site) {
  const explicit = site.docs?.packages
  const errors = []
  if (explicit !== undefined && !Array.isArray(explicit)) {
    errors.push('docs.packages must be an array of { dir, mount }')
  }
  const declaredList = Array.isArray(explicit) ? explicit : []
  const declared = explicit !== undefined
  const source = declared ? declaredList : Array.isArray(site.release?.packages) ? site.release.packages : []
  const out = []
  const seen = new Map()
  source.forEach((entry, i) => {
    const where = declared ? `docs.packages[${i}]` : `release.packages[${i}]`
    const dir = typeof entry === 'string' ? entry : entry?.dir
    if (typeof dir !== 'string' || !dir.trim()) {
      errors.push(`${where} needs a dir - the package directory that holds docs/`)
      return
    }
    const clean = dir.trim().replace(/^\.\//, '').replace(/\/+$/, '')
    if (clean.startsWith('/') || clean.split('/').includes('..')) {
      errors.push(`${where}.dir must be a path inside the tree, got ${JSON.stringify(dir)}`)
      return
    }
    // The root package's docs ARE the site's docs - `docs/` is already that
    // package's documentation, so there is no section to mount. `{ dir: '.' }`
    // is the documented shape of the root package in `release.packages`, and
    // deriving a mount from it (".") refused every tree that declared one.
    if (clean === '.') return
    const rawMount = (typeof entry === 'object' && entry?.mount) || clean.split('/').filter(Boolean).pop()
    const mount = String(rawMount).trim().replace(/^\/+|\/+$/g, '')
    if (!MOUNT_SEGMENT.test(mount) || MOUNT_RESERVED.has(mount)) {
      errors.push(`${where}.mount must be one URL segment (letters, digits, . _ ~ -), got ${JSON.stringify(rawMount)}`)
      return
    }
    const key = mount.toLowerCase()
    if (seen.has(key)) {
      errors.push(`${where}.mount "${mount}" is already the mount of ${seen.get(key)} - two packages cannot share a section`)
      return
    }
    seen.set(key, clean)
    out.push({ dir: clean, mount, declared })
  })
  return { packages: out, errors }
}

// The shell's sites are served over https, and `url` is the base every absolute
// URL is baked from: canonical, og:url, the sitemap, the docs lane's site.url.
// An http value therefore advertises http URLs from an https origin - the tree
// still builds, every gate stays green, and search engines are handed the wrong
// canonical. Loopback stays legal: a local Jekyll run is http (coreforge#444's
// sibling - that leg grades FETCHED assets, this one grades the identity the
// absolute URLs are built from).
// `.localhost` is reserved for loopback (RFC 6761) and a docs dev server
// is a subdomain of it (`docs.localhost`), so the family matches, not the bare name.
const LOOPBACK = /^http:\/\/(?:(?:[^/:]+\.)*localhost|127\.0\.0\.1|\[::1\]|[^/:]+\.local)(?::\d+)?(?:\/|$)/i
const insecure = (v) => typeof v === 'string' && /^http:\/\//i.test(v) && !LOOPBACK.test(v)
const secure = (field, value) =>
  insecure(value)
    ? `${field} must be https, got ${JSON.stringify(value)} - every absolute URL (canonical, og:url, the sitemap) is baked from it, and an https site advertising http URLs is silently wrong (loopback is the one exception, for a local build)`
    : null
// One mistake, one error: the docs trio is derived from `url`, so a single http
// answer would otherwise be reported three times.
const httpsErrors = (site) => {
  const urlBad = secure('url', site.url)
  if (urlBad) return [urlBad]
  const hostBad = secure('docs.host', site.docs?.host)
  if (hostBad) return [hostBad]
  const docsUrlBad = secure('docs.url', site.docs?.url)
  return docsUrlBad ? [docsUrlBad] : []
}

// The url and the docs trio, as the published contract sees them. `create`
// validates ANSWERS - which have no `name` yet, and carry rules the contract
// does not (the meta window, the npm name) - so it takes this subset instead of
// the whole identity.
export function validateMount(site) {
  const found = [
    ...httpsErrors(site),
    ...validateSite({ name: 'site', url: site.url, docs: site.docs }).filter((e) => /^(?:url|docs[.:])/.test(e)),
  ]
  return found.length ? found : mountArithmetic(site)
}

// Returns an array of human-readable errors (empty = valid).
export function validateIdentity(site) {
  // The base contract is the site-identity package's: name, url, description,
  // author, repo and the docs trio are refused in the same words here, in
  // freestruct and in prestruct, because there is one implementation of them.
  // What follows is only what a COMPOSED identity adds - the shell requires a
  // docs mount the package treats as optional, and the links it renders on
  // every page must be absolute.
  const errors = [...validateSite(site)]
  // validateSite names a null/array/scalar config, but the composed checks
  // below dereference it. Stop at the base verdict: one cause, one message.
  if (!site || typeof site !== 'object' || Array.isArray(site)) return errors
  if (site.docs === undefined) {
    errors.push('docs is required - the docs lane reads docs.host, docs.baseurl and docs.url from it')
  } else if (!isHttpUrl(site.docs.url)) {
    errors.push(`docs.url must be an absolute http(s) URL, got ${JSON.stringify(site.docs.url)}`)
  }
  errors.push(...httpsErrors(site))
  for (const field of ['org.url', 'maker.url', 'npm']) {
    const bad = bareLink(field, pick(site, field))
    if (bad) errors.push(bad)
  }
  // Only when nothing above already named a broken part: a scheme-less host is
  // one error naming the cause, not that error plus an arithmetic complaint.
  if (!errors.length) errors.push(...mountArithmetic(site))
  errors.push(...docPackages(site).errors)
  errors.push(...validateWeb(site))
  return errors
}

// The `web` block alone, exported because `build` uses `web.root`/`web.dist`/
// `web.build` before it runs anything and must refuse a malformed one by name
// (a `..` root would point the build at another tree). `validateIdentity` adds
// these to the rest of the site's contract; `build` reads only this slice so a
// partial fixture still builds.
export function validateWeb(site) {
  if (!site || typeof site !== 'object' || Array.isArray(site)) return ['site.config.js must export an identity object']
  if (site.web === undefined) return []
  if (!site.web || typeof site.web !== 'object' || Array.isArray(site.web)) {
    return ['web must be an object ({ mode, root?, dist?, build?, identityView?, tokens? } or { mode, apps? })']
  }
  const errors = []
  const mode = site.web.mode
  if (!['shell', 'external'].includes(mode)) {
    errors.push(`web.mode must be 'shell' or 'external', got ${JSON.stringify(mode)}`)
  }
  const hasApps = site.web.apps !== undefined
  if (hasApps) {
    if (mode !== 'external') errors.push("web.apps is only meaningful with web.mode 'external'")
    if (!Array.isArray(site.web.apps) || !site.web.apps.length) {
      errors.push('web.apps must be a non-empty array of { root, dist?, build?, identityView?, tokens? }')
    }
    for (const field of ['root', 'dist', 'build', 'identityView', 'tokens']) {
      if (site.web[field] !== undefined) {
        errors.push(`web.${field} cannot be combined with web.apps - put each field in the app entry it belongs to`)
      }
    }
  } else {
    for (const field of ['root', 'dist', 'identityView', 'tokens']) {
      if (site.web[field] === undefined) continue
      if (site.web[field] === false && (field === 'identityView' || field === 'tokens')) {
        if (mode !== 'external') errors.push(`web.${field} is only meaningful with web.mode 'external'`)
        continue
      }
      const bad = relativePath(`web.${field}`, site.web[field], { allowRoot: field === 'root' })
      if (bad) errors.push(bad)
      else if (mode !== 'external') errors.push(`web.${field} is only meaningful with web.mode 'external'`)
      else if (field === 'identityView' && !/\.(?:m?js|cjs|jsx|ts|tsx)$/i.test(normalizePath(site.web[field]))) {
        errors.push('web.identityView must name a JavaScript/TypeScript module (.js, .mjs, .cjs, .jsx, .ts, .tsx)')
      } else if (field === 'tokens' && !/\.css$/i.test(normalizePath(site.web[field]))) {
        errors.push('web.tokens must name a .css file')
      }
    }
    if (mode === 'external' && typeof site.web.identityView === 'string' && typeof site.web.tokens === 'string'
      && normalizePath(site.web.identityView) === normalizePath(site.web.tokens)) {
      errors.push('web.identityView and web.tokens must be different paths - one file cannot be both projections')
    }
    if (site.web.build !== undefined) {
      if (typeof site.web.build !== 'string' || !site.web.build.trim()) {
        errors.push('web.build must be a non-empty npm script name')
      } else if (!/^[A-Za-z0-9_.][A-Za-z0-9:._-]*$/.test(site.web.build)) {
        errors.push(`web.build must be a plain npm script name (letters, digits, : . _ - only), got ${JSON.stringify(site.web.build)}`)
      } else if (mode !== 'external') {
        errors.push("web.build is only meaningful with web.mode 'external'")
      }
    }
  }
  if (Array.isArray(site.web.apps)) {
    const seenRoots = new Set()
    const seenDists = new Set()
    const rootEntries = []
    const under = (root, rel) => [root, rel].filter(Boolean).join('/')
    site.web.apps.forEach((app, i) => {
      const where = `web.apps[${i}]`
      if (!app || typeof app !== 'object' || Array.isArray(app)) {
        errors.push(`${where} must be an object ({ root, dist?, build?, identityView?, tokens? })`)
        return
      }
      if (app.name !== undefined && (typeof app.name !== 'string' || !app.name.trim())) {
        errors.push(`${where}.name must be a non-empty string when declared`)
      }
      if (app.root === undefined) {
        errors.push(`${where}.root is required - name the app's web root relative to the tree`)
      } else {
        const bad = relativePath(`${where}.root`, app.root, { allowRoot: true })
        if (bad) errors.push(bad)
        else {
          const root = normalizePath(app.root)
          if (seenRoots.has(root)) errors.push(`${where}.root duplicates another web.apps root (${JSON.stringify(root || '.')})`)
          seenRoots.add(root)
          rootEntries.push({ root, index: i })
        }
      }
      for (const field of ['dist', 'identityView', 'tokens']) {
        if (app[field] === undefined) continue
        if (app[field] === false && (field === 'identityView' || field === 'tokens')) continue
        const bad = relativePath(`${where}.${field}`, app[field], { allowRoot: field === 'root' })
        if (bad) errors.push(bad)
        else if (field === 'identityView' && !/\.(?:m?js|cjs|jsx|ts|tsx)$/i.test(normalizePath(app[field]))) {
          errors.push(`${where}.identityView must name a JavaScript/TypeScript module (.js, .mjs, .cjs, .jsx, .ts, .tsx)`)
        } else if (field === 'tokens' && !/\.css$/i.test(normalizePath(app[field]))) {
          errors.push(`${where}.tokens must name a .css file`)
        }
      }
      if (typeof app.root === 'string' && (app.dist === undefined || typeof app.dist === 'string')) {
        const dist = normalizePath(under(normalizePath(app.root), app.dist === undefined ? 'dist' : app.dist))
        if (seenDists.has(dist)) errors.push(`${where}.dist duplicates another web.apps dist (${JSON.stringify(dist)})`)
        seenDists.add(dist)
      }
      if (typeof app.identityView === 'string' && typeof app.tokens === 'string'
        && normalizePath(app.identityView) === normalizePath(app.tokens)) {
        errors.push(`${where}.identityView and .tokens must be different paths - one file cannot be both projections`)
      }
      if (app.build !== undefined) {
        if (typeof app.build !== 'string' || !app.build.trim()) {
          errors.push(`${where}.build must be a non-empty npm script name`)
        } else if (!/^[A-Za-z0-9_.][A-Za-z0-9:._-]*$/.test(app.build)) {
          errors.push(`${where}.build must be a plain npm script name (letters, digits, : . _ - only), got ${JSON.stringify(app.build)}`)
        }
      }
    })
    for (let a = 0; a < rootEntries.length; a += 1) {
      for (let b = 0; b < rootEntries.length; b += 1) {
        if (a === b) continue
        const outer = rootEntries[a].root
        const inner = rootEntries[b].root
        if (outer === '' ? Boolean(inner) : inner.startsWith(`${outer}/`)) {
          errors.push(
            `web.apps[${rootEntries[b].index}].root ${JSON.stringify(inner)} is inside ` +
              `web.apps[${rootEntries[a].index}].root ${JSON.stringify(outer)} - app roots must not overlap`,
          )
        }
      }
    }
  }
  return errors
}

// A generated surface's path has to stay inside the tree: an absolute path or a
// `..` segment would write outside the site (sync creates the directory it
// writes into). `root: '.'` is the root-level app and stays relative on purpose.
function normalizePath(value) {
  return value
    .replace(/\\/g, '/')
    .split('/')
    .filter((seg) => seg && seg !== '.')
    .join('/')
}

function relativePath(field, value, { allowRoot = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return `${field} must be a non-empty relative path`
  const raw = value.replace(/\\/g, '/')
  if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) return `${field} must be relative to the site root, got ${JSON.stringify(value)}`
  if (raw.split('/').includes('..')) return `${field} must stay inside the site root, got ${JSON.stringify(value)}`
  const n = normalizePath(value)
  if (!n && !allowRoot) return `${field} must name a path below the site root, not '.'`
  return null
}
