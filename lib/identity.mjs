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

const isOrigin = (v) => typeof v === 'string' && /^https?:\/\/[^\s/]+$/.test(v)
const isHttpUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/.test(v)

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

// Returns an array of human-readable errors (empty = valid).
export function validateIdentity(site) {
  const errors = []
  // An origin, not a URL: every surface joins it as `${site.url}/x`, so a
  // trailing slash renders "//x" - protocol-relative, which a browser resolves
  // by replacing the host with "x". Same trap as docs.baseurl, one field up,
  // and the identity contract refuses it too.
  if (!isOrigin(site.url)) {
    errors.push(`url must be an absolute http(s) origin with no path and no trailing slash, got ${JSON.stringify(site.url)}`)
  }
  if (!isOrigin(site.docs?.host)) {
    errors.push(
      `docs.host must be an absolute http(s) origin with no path, got ${JSON.stringify(site.docs?.host)} - ` +
        `e.g. https://docs.example.org (a missing scheme makes the docs lane read every internal link as a relative path)`
    )
  }
  if (!isHttpUrl(site.docs?.url)) {
    errors.push(`docs.url must be an absolute http(s) URL, got ${JSON.stringify(site.docs?.url)}`)
  }
  for (const field of ['org.url', 'maker.url', 'npm']) {
    const bad = bareLink(field, pick(site, field))
    if (bad) errors.push(bad)
  }
  // A root-mount site (docs.example.org/ itself) has no path to prepend, and
  // the layouts join `{{ site.baseurl }}/x`, so "" is the correct value there
  // and "/" would render every join as "//x" - a protocol-relative URL that
  // resolves the host to the next path segment. The empty string is legal; a
  // subpath must start with "/" and must not end with one, for the same join.
  const baseurl = String(site.docs?.baseurl ?? '')
  if (baseurl !== '' && (!baseurl.startsWith('/') || baseurl.endsWith('/'))) {
    errors.push(
      `docs.baseurl must be "" for a root mount or "/sub" for a deploy path (no trailing slash), got ${JSON.stringify(site.docs?.baseurl)}`
    )
  }
  // The three docs answers are one fact, not three: the lane joins host +
  // baseurl everywhere (canonical, og:url, the sitemap) and a disagreement
  // serves every internal link from the wrong mount. `create` derived them
  // apart, so a tree could pass every other gate with a docs.url nobody serves.
  if (isOrigin(site.docs?.host) && isHttpUrl(site.docs?.url) && !errors.length) {
    const expected = site.docs.host + baseurl
    if (String(site.docs.url).replace(/\/+$/, '') !== expected) {
      errors.push(
        `docs.url must be docs.host + docs.baseurl (${JSON.stringify(expected)}), got ${JSON.stringify(site.docs.url)} - ` +
          `the docs lane joins the two, so a third value serves every internal link from a mount that does not exist`
      )
    }
  }
  return errors
}
