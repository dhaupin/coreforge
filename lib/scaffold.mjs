// scaffold.mjs - the shared identity fill for `create` and `update`.
//
// The template generator writes identity tokens (__NAME__, __SITE_URL__,
// __TAGLINE__, ...); this module turns an answer set (create) or a site's own
// site.config.js (update) into the values, and fills a text file. Both paths
// must use the same map or a stamped update would write a different site than
// a fresh stamp.

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

export const isBinary = (rel) => /\.(png|jpe?g|ico|woff2?|ttf|otf|gif|webp|avif|pdf)$/i.test(rel)

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

// A shell page that must not share a URL with the site's own. Every adopter
// writes a CLI page at `cli/`, and update cannot merge two pages onto one
// permalink: it keeps the site's file and the shell's reference disappears
// silently (the 1.5.1 sweep saw this in six of nine trees). The shell's copy
// ships under its own name and permalink instead, and update moves a copy that
// is still ours rather than leaving two pages claiming one URL.
export const MOVED_PAGES = new Map([
  ['docs/cli.md', { to: 'docs/shell-cli.md', from: 'cli/', toPermalink: 'shell-cli/' }],
])

// `.plant-<pid>` is a test fixture's atomic-write temp name. The battery runs
// test files in parallel, so a fixture planting a file inside the template is
// visible to a concurrent `create` for a moment; one was picked up as a page
// and the read died on ENOENT after the rename. A temp artifact is never a
// template file, so the walk skips it.
const isTempArtifact = (name) => /\.plant-\d+$/.test(name)

export function walkTemplate(rootDir, rel, acc = []) {
  for (const e of readdirSync(rootDir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (isTempArtifact(e.name)) continue
    if (e.isDirectory()) walkTemplate(join(rootDir, e.name), r, acc)
    else acc.push(r)
  }
  return acc
}

export function templateFiles(templateDir, adopterDir) {
  return [...new Set([...walkTemplate(templateDir, ''), ...walkTemplate(adopterDir, '')])].sort()
}

export function templateSource(rel, templateDir, adopterDir) {
  const site = join(templateDir, rel)
  return existsSync(site) ? site : join(adopterDir, rel)
}

const DEFAULT_TAGLINE = 'A struct-family site.'
const defaultDescription = (name) =>
  `${name} is a site built on the struct-family shell: a landing, a docs rig, and a CI lane.`

// The docs host follows the site's own domain unless the answers name one, so a
// stamped site never points its docs at the shell author's host.
const docsHostFor = (url) => {
  try {
    const u = new URL(url)
    return `${u.protocol}//docs.${u.host.replace(/^www\./, '')}`
  } catch {
    return ''
  }
}

// A display name may hold spaces and capitals ("Fresh Forge"); a URL path may
// not. The docs baseurl and the org fallback are derived from the slug, so a
// realistic name cannot produce an identity the validator refuses.
const slug = (v) => String(v).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

export function siteFromAnswers(answers, coreforgeVersion) {
  const name = answers.name
  const repoPath = String(answers.repo).replace(/^https?:\/\/[^/]+\//, '').replace(/\.git$/, '')
  const owner = repoPath.split('/')[0] || slug(name)
  const host = answers.docsHost || docsHostFor(answers.url)
  const baseurl = answers.docsBaseurl || `/${slug(name)}`
  const tagline = answers.tagline || DEFAULT_TAGLINE
  const description = answers.description || defaultDescription(name)
  const profile = answers.profile || 'landing'
  const publishers = answers.publishes ? String(answers.publishes).split(',').map((p) => p.trim()).filter(Boolean) : null
  return {
    name,
    url: answers.url,
    repo: answers.repo,
    org: answers.org || `https://github.com/${owner}`,
    author: answers.author || name,
    docsHost: host,
    docsBaseurl: baseurl,
    docsUrl: answers.docsUrl || `${host}${baseurl}`,
    makerLabel: answers.makerLabel || name,
    orgName: answers.orgName || name,
    wordmarkAccent: answers.wordmarkAccent || name.slice(0, 4),
    wordmarkRest: answers.wordmarkRest ?? name.slice(4),
    npm: answers.npm || '',
    tagline,
    description,
    keywords: answers.keywords || name,
    badge: answers.badge || '',
    homeTitle: name,
    homeDescription: description,
    siteVersion: answers.version || '0.1.0',
    webDescription: `${name} site`,
    themeKey: answers.themeKey || 'site-theme',
    schemeKey: answers.schemeKey || 'site-paint-scheme',
    defaultMode: answers.defaultMode || 'light',
    defaultScheme: answers.defaultScheme || 'petrol',
    themePack: answers.theme || 'default',
    layoutKit: answers.layout || 'default',
    profile,
    // A profile that declares docs-only (the registry's `docs`) IS the
    // declaration: asking the caller to also pass --docs-only made
    // `create --profile docs` refuse itself.
    docsOnly: Boolean(answers.docsOnly) || profile === 'docs',
    publishers,
    coreforgeVersion,
  }
}

// A docs-only tree ships no app surface, but two things in web/ are not the
// app: the shared prose the docs half projects, and the apps-menu sheet the
// docs layout's header links. `create` and `update` must agree on this set, or
// the first update on a docs-only tree deletes a stylesheet the layout loads.
export function shipsWeb(rel, docsOnly) {
  if (!docsOnly || !rel.startsWith('web/')) return true
  return rel.startsWith('web/src/shared/') || rel === 'web/src/apps-menu.css'
}

export function siteFromConfig(cfg, coreforgeVersion, siteVersion) {
  const name = cfg.name
  const tagline = cfg.tagline || DEFAULT_TAGLINE
  const description = cfg.description || defaultDescription(name)
  return {
    name,
    url: cfg.url,
    repo: cfg.repo,
    org: cfg.org?.url || '',
    author: cfg.author || name,
    docsHost: cfg.docs?.host || '',
    docsBaseurl: cfg.docs?.baseurl || `/${name}`,
    docsUrl: cfg.docs?.url || '',
    makerLabel: cfg.maker?.label || name,
    orgName: cfg.org?.name || name,
    wordmarkAccent: cfg.wordmark?.accent || name.slice(0, 4),
    wordmarkRest: cfg.wordmark?.rest ?? name.slice(4),
    npm: cfg.npm || '',
    tagline,
    description,
    keywords: Array.isArray(cfg.keywords) ? cfg.keywords.join(', ') : cfg.keywords || name,
    badge: cfg.badge || '',
    homeTitle: cfg.routes?.[0]?.meta?.title || name,
    homeDescription: cfg.routes?.[0]?.meta?.description || description,
    siteVersion: siteVersion || '0.1.0',
    webDescription: `${name} site`,
    // The three brand choices a tree states for itself. They were missing from
    // this map, so `update`'s re-render filled them with '' and a fresh stamp
    // lost `profile: 'landing'`, `kit: 'default'`, and `pack: 'default'` on its
    // first update - silently, because `fill` treats a missing key as empty.
    profile: cfg.profile || '',
    themePack: cfg.theme?.pack || '',
    layoutKit: cfg.layout?.kit || '',
    themeKey: cfg.theme?.themeKey || 'site-theme',
    schemeKey: cfg.theme?.schemeKey || 'site-paint-scheme',
    defaultMode: cfg.theme?.defaultMode || 'light',
    defaultScheme: cfg.theme?.defaultScheme || 'petrol',
    coreforgeVersion,
    docsOnly: Boolean(cfg.docsOnly),
  }
}

const orderedTokens = (site) => [
  ['__NPM_URL__', site.npm],
  ['__DOCS_URL__', site.docsUrl],
  ['__SITE_URL__', site.url],
  ['__REPO_URL__', site.repo],
  ['__DOCS_HOST__', site.docsHost],
  ['__ORG_URL__', site.org],
  ['__MAKER_LABEL__', site.makerLabel],
  ['__ORG_NAME__', site.orgName],
  ['__DOCS_BASEURL__', site.docsBaseurl],
  ['__HOME_TITLE__', site.homeTitle],
  ['__HOME_DESCRIPTION__', site.homeDescription],
  ['__TAGLINE__', site.tagline],
  ['__THEME_PACK__', site.themePack],
  ['__LAYOUT_KIT__', site.layoutKit],
  ['__PROFILE__', site.profile],
  ['__DESCRIPTION__', site.description],
  ['__KEYWORDS__', site.keywords],
  ['__BADGE__', site.badge],
  ['__SITE_VERSION__', site.siteVersion],
  ['__WEB_DESCRIPTION__', site.webDescription],
  ['__THEME_KEY__', site.themeKey],
  ['__SCHEME_KEY__', site.schemeKey],
  ['__DEFAULT_MODE__', site.defaultMode],
  ['__DEFAULT_SCHEME__', site.defaultScheme],
  ['__WORDMARK__', `{ accent: '${site.wordmarkAccent}', rest: '${site.wordmarkRest}' }`],
  ['__NAME__', site.name],
  ['__AUTHOR__', site.author],
  ['__LANE_REPO__', 'dhaupin/freestruct'],
  ['__COREFORGE_DIR__', '.coreforge'],
  ['__COREFORGE_CLI__', 'coreforge'],
  ['__COREFORGE_VERSION__', site.coreforgeVersion],
  ['__DOCS_ONLY__', String(site.docsOnly)],
]

export function fill(text, site) {
  let out = text
  for (const [token, value] of orderedTokens(site)) out = out.split(token).join(value ?? '')
  return out
}
