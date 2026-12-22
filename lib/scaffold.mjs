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
// The receipt's hashes: text compares by content, not by line endings, so a
// checkout that normalizes CRLF does not read as a hand-edit.
export const textHash = (buf) => sha256(Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n')))
export const hashFor = (rel, buf) => (isBinary(rel) ? sha256(buf) : textHash(buf))

// A shell page that must not share a URL with the site's own. Every adopter
// writes a CLI page at `cli/`, and update cannot merge two pages onto one
// permalink: it keeps the site's file and the shell's reference disappears
// silently (the 1.5.1 sweep saw this in six of nine trees). The shell's copy
// ships under its own name and permalink instead, and update moves a copy that
// is still ours rather than leaving two pages claiming one URL.
// BACKSTRUCT: cli-page-move - docs/cli.md keeps resolving: update moves a copy
// that is still ours and rewrites inbound links, rather than two pages on one URL.
export const MOVED_PAGES = new Map([
  ['docs/cli.md', { to: 'docs/shell-cli.md', from: 'cli/', toPermalink: 'shell-cli/' }],
])

// `.plant-<pid>` is a test fixture's atomic-write temp name. The battery runs
// test files in parallel, so a fixture planting a file inside the template is
// visible to a concurrent `create` for a moment; one was picked up as a page
// and the read died on ENOENT after the rename. A temp artifact is never a
// template file, so the walk skips it.
const isTempArtifact = (name) => /\.plant-\d+$/.test(name)

// The template carries `.gitignore`/`.gitattributes` under a plain name (npm
// strips the first from any tarball, and the release scan refuses a dotfile), so
// the walk maps them back: every surface downstream - the stamp, ownership, the
// gates - sees the dotted path a real repo has.
const dotted = (rel) => rel.replace(/(^|\/)(gitignore|gitattributes)\.txt$/, (m, dir, name) => `${dir}.${name}`)
const packed = (rel) => rel.replace(/(^|\/)\.(gitignore|gitattributes)$/, (m, dir, name) => `${dir}${name}.txt`)

export function walkTemplate(rootDir, rel, acc = []) {
  for (const e of readdirSync(rootDir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (isTempArtifact(e.name)) continue
    if (e.isDirectory()) walkTemplate(join(rootDir, e.name), r, acc)
    else acc.push(dotted(r))
  }
  return acc
}

export function templateFiles(templateDir, adopterDir) {
  return [...new Set([...walkTemplate(templateDir, ''), ...walkTemplate(adopterDir, '')])].sort()
}

export function templateSource(rel, templateDir, adopterDir) {
  const site = join(templateDir, rel)
  if (existsSync(site)) return site
  const packedPath = join(templateDir, packed(rel))
  return existsSync(packedPath) ? packedPath : join(adopterDir, rel)
}

const DEFAULT_TAGLINE = 'A struct-family site.'
// poststruct grades the baked description at 70-165 chars (lib/gates/check-meta.cjs).
// A long name pushed the derived sentence past 165 and `create` stamped a tree
// its own meta gate refused, so the sentence is built to fit: the full one when
// it fits, else a shorter tail with the name clipped at a word boundary.
export const DESCRIPTION_MIN = 70
export const DESCRIPTION_MAX = 165
const DESCRIPTION_TAIL = ' is a site built on the struct-family shell: a landing, a docs rig, and a CI lane.'
const DESCRIPTION_SHORT_TAIL = ' is a site built on the struct-family shell.'
const clip = (text, max) => {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const at = cut.search(/[\s,;:.\-][^\s,;:.\-]*$/)
  return (at > 0 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-]+$/, '')
}
const defaultDescription = (name) => {
  const full = `${name}${DESCRIPTION_TAIL}`
  if (full.length <= DESCRIPTION_MAX) return full
  const room = DESCRIPTION_MAX - DESCRIPTION_SHORT_TAIL.length
  const short = `${clip(String(name), room)}${DESCRIPTION_SHORT_TAIL}`
  if (short.length >= DESCRIPTION_MIN) return short
  return `${clip(String(name), DESCRIPTION_MAX - 1)}.`
}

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

// The npm field is rendered as an href (`<a href={site.npm}>npm</a>`), so it
// has to be a URL. `--npm qasub` is the natural answer - the package name - and
// it used to be written verbatim, baking `href="qasub"` into every page (only
// the shipped-tree audit saw it, after a build). A bare name expands; a URL is
// kept as given. Same shorthand rule as `--repo owner/name`.
const npmHref = (v) => {
  const s = String(v ?? '').trim()
  if (!s) return ''
  return /^https?:\/\//i.test(s) ? s : `https://www.npmjs.com/package/${s.replace(/^\/+/, '')}`
}
// A bare `--npm` answer is the caller's own package name (`@acme/site`); a URL is
// only a link. The distinction matters for `packageName` below.
const bareNpmName = (v) => {
  const s = String(v ?? '').trim()
  return s && !/^https?:\/\//i.test(s) ? s.replace(/^\/+/, '') : ''
}

export function siteFromAnswers(answers, coreforgeVersion) {
  const name = answers.name
  const repoPath = String(answers.repo).replace(/^https?:\/\/[^/]+\//, '').replace(/\.git$/, '')
  const owner = repoPath.split('/')[0] || slug(name)
  // `--docsUrl` alone names the whole mount: its origin is the host and its
  // path the baseurl. Deriving them apart produced a config whose url said
  // docs.example.com/x while host+baseurl said docs.doc.example.com/doc-site -
  // an identity `create` accepted and the tree's own docs gate refused.
  const docsUrlAnswer = answers.docsUrl ? String(answers.docsUrl).trim().replace(/\/+$/, '') : ''
  let urlOrigin = ''
  let urlPath = ''
  if (docsUrlAnswer) {
    try {
      const u = new URL(docsUrlAnswer)
      urlOrigin = u.origin
      urlPath = u.pathname.replace(/\/+$/, '')
    } catch { /* validateIdentity names an unparseable docsUrl */ }
  }
  // poststruct warns below 10 characters and the shipped gate's budget is 0, so a
// short brand stamped a tree whose own `npm run build` refused it. The title
// carries the tagline until the name alone clears the floor.
const TITLE_FLOOR = 10
function homeTitleFor(name, tagline) {
  const n = String(name).trim()
  if (n.length >= TITLE_FLOOR) return n
  const withTag = `${n} - ${String(tagline || '').trim()}`.trim()
  return withTag.length >= TITLE_FLOOR ? withTag : `${n} - a site on the struct-family shell`
}

const host = answers.docsHost || urlOrigin || docsHostFor(answers.url)
  // A docsUrl names the whole mount, so a path-less one means the origin root:
  // falling back to `/{slug}` there disagreed with the docsUrl the caller wrote
  // and the identity refused the pair, leaving `--docsUrl https://docs.x.test`
  // (docs at a subdomain root) expressible only by adding `--docsBaseurl ''`.
  const baseurl =
    answers.docsBaseurl !== undefined ? answers.docsBaseurl : docsUrlAnswer ? urlPath : `/${slug(name)}`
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
    docsUrl: docsUrlAnswer || `${host}${baseurl}`,
    makerLabel: answers.makerLabel || name,
    orgName: answers.orgName || name,
    wordmarkAccent: answers.wordmarkAccent || name.slice(0, 4),
    wordmarkRest: answers.wordmarkRest ?? name.slice(4),
    npm: npmHref(answers.npm),
    // The package name is the one identity field npm validates, and it validates
    // it at publish time - after the tag exists: "Vant OS" stamped
    // `"name": "Vant OS"` and the cut died with `Invalid name: "Vant OS"`. A
    // display name is not a package name, so the slug is; a bare `--npm` answer
    // names the package the caller already has, and wins.
    packageName: bareNpmName(answers.npm) || slug(name),
    tagline,
    description,
    keywords: answers.keywords || name,
    badge: answers.badge || '',
    homeTitle: homeTitleFor(name, tagline),
    homeDescription: description,
    siteVersion: String(answers.version || '0.1.0').replace(/^v(?=\d)/, ''),
    // Which description this tree carries: the derived sentence is built to fit
    // the meta gate's window, a supplied one is the caller's and is validated.
    descriptionSource: answers.description ? 'answer' : 'derived',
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
    // `??`, not `||`: a root mount is `''` - a real answer, not a missing one.
    // With `||` every root-mounted site (the custom-domain case) was re-rendered
    // as `/<name>` on its first `update`, which rewrote site.config.js and every
    // internal docs link, then failed sync on the stale docs.url.
    docsBaseurl: cfg.docs?.baseurl ?? `/${name}`,
    docsUrl: cfg.docs?.url || '',
    makerLabel: cfg.maker?.label || name,
    orgName: cfg.org?.name || name,
    wordmarkAccent: cfg.wordmark?.accent || name.slice(0, 4),
    wordmarkRest: cfg.wordmark?.rest ?? name.slice(4),
    npm: npmHref(cfg.npm),
    packageName: slug(name),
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
    // The release declaration round-trips: `create --publishes` fills the token
    // from this array, and a tree with none renders `publishers: []`.
    publishers: Array.isArray(cfg.release?.publishers) ? cfg.release.publishers : [],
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
  ['__PACKAGE_NAME__', site.packageName],
  ['__PUBLISHERS__', (site.publishers || []).map((p) => `'${p}'`).join(', ')],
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
  ['__WORDMARK__', `{ accent: '${jsEsc(site.wordmarkAccent)}', rest: '${jsEsc(site.wordmarkRest)}' }`, true],
  ['__NAME__', site.name],
  ['__AUTHOR__', site.author],
  ['__LANE_REPO__', 'dhaupin/freestruct'],
  ['__FAMILY_OWNER__', 'dhaupin'],
  ['__COREFORGE_DIR__', '.coreforge'],
  ['__COREFORGE_CLI__', 'coreforge'],
  ['__COREFORGE_VERSION__', site.coreforgeVersion],
  ['__DOCS_ONLY__', String(site.docsOnly)],
]

// A JS or JSON surface carries the identity inside a quoted literal, so a value
// has to be escaped for that syntax. The template writes `name: '__NAME__'` and
// `title: '__NAME__ docs'`, so a site called Bob's Tools stamped
// `name: 'Bob's Tools'` - a config the next import() cannot parse, in a tree
// create had already written (the failure surfaced as a raw stack trace from the
// loader, with the site half-stamped).
const jsEsc = (v) => String(v ?? '')
  .replace(/\\/g, '\\\\')
  .replace(/'/g, "\\'")
  .replace(/\r?\n/g, '\\n')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029')
const jsonEsc = (v) => JSON.stringify(String(v ?? '')).slice(1, -1)
const JS_LIKE = /\.(m?js|cjs|jsx|ts|tsx)$/
const JSON_LIKE = /\.(json|webmanifest)$/

// Escape a value only where it lands inside a literal: an odd count of the
// enclosing quote before the token. A comment or a prose line has no quote
// around the token and keeps the plain value - a backslash there is noise.
const splice = (text, token, value, esc, quote) =>
  text.split('\n').map((line) => {
    if (!line.includes(token)) return line
    let out = ''
    let q = 0
    for (let i = 0; i < line.length; ) {
      if (line.startsWith(token, i)) {
        out += q % 2 === 1 ? esc(value) : value
        i += token.length
        continue
      }
      const ch = line[i]
      if (ch === quote && line[i - 1] !== '\\') q++
      out += ch
      i++
    }
    return out
  }).join('\n')

// A markdown frontmatter value is YAML, and `title: Acme: Tools docs` is a
// mapping, not a string - the docs lane then fails at build time, far from the
// answer that caused it. Re-render a frontmatter line whose value YAML would
// misread as a quoted scalar. Only the frontmatter block is touched: prose
// ("Note: see below") is not YAML.
const yamlUnsafe = (v) =>
  v === '' ||
  /:\s|:$/.test(v) ||
  /^[\s\-?:,\[\]{}#&*!|>'"%@`]/.test(v) ||
  /\s$/.test(v) ||
  / #/.test(v)
const yamlQuote = (v) => `'${v.replace(/'/g, "''")}'`
// A name may carry a pipe ("A|B Labs"), and it lands in the page heading:
// `# A|B Labs docs`. The docs style gate refuses a pipe in a heading - it reads
// as a table cell the heading swallowed - so a stamped tree failed its own
// check. The Markdown escape renders the same character and keeps the heading a
// heading.
const escapeHeadingPipes = (text) => text.replace(/^#{1,6} .*$/gm, (line) => line.replace(/(?<!\\)\|/g, '\\|'))

const yamlFrontmatter = (text) => {
  if (!text.startsWith('---\n')) return text
  const end = text.indexOf('\n---', 4)
  if (end === -1) return text
  const body = text.slice(4, end).split('\n').map((line) => {
    const m = /^([A-Za-z_][\w-]*):[ \t]+(.*)$/.exec(line)
    if (!m) return line
    const value = m[2]
    if (/^'.*'$/.test(value) || /^".*"$/.test(value) || !yamlUnsafe(value)) return line
    return `${m[1]}: ${yamlQuote(value)}`
  }).join('\n')
  return '---\n' + body + text.slice(end)
}

export function fill(text, site, rel = '') {
  const json = JSON_LIKE.test(rel)
  const quoted = json || JS_LIKE.test(rel)
  const esc = json ? jsonEsc : jsEsc
  const quote = json ? '"' : "'"
  let out = text
  for (const [token, value, raw] of orderedTokens(site)) {
    const v = String(value ?? '')
    out = quoted && !raw ? splice(out, token, v, esc, quote) : out.split(token).join(v)
  }
  return /\.md$/i.test(rel) ? escapeHeadingPipes(yamlFrontmatter(out)) : out
}
