// docs-packages.mjs - the site half of a monorepo (issue #325).
//
// `release.packages` gives a tree one tag per package; `docs.packages` gives it
// one docs section per package, served under `<baseurl>/<mount>/`. The package
// keeps its own `docs/*.md` - the lane projects them into `docs/<mount>/`, the
// same way a shared page is projected, so a hand edit of the projected copy is
// drift (`sync --check` refuses it) and a mount move rewrites one frontmatter
// line instead of a tree of links.
//
// One identity per tree stays true: there is no per-package site.config.js and
// no per-package domain. A package contributes pages and a nav section, nothing
// else - which is what keeps the brand census gate possible.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, posix } from 'node:path'
import { parseFrontmatter, relativeLinks, mapProseLinks, yamlStr } from './shared-pages.mjs'

const humanize = (stem) =>
  stem
    .split('/')
    .pop()
    .replace(/\.md$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())

const walk = (dir, base = '') => {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...walk(join(dir, entry.name), rel))
    else if (entry.name.endsWith('.md')) out.push(rel)
  }
  return out.sort()
}

export function packagePages(root, pkg) {
  const dir = join(root, pkg.dir, 'docs')
  if (!existsSync(dir)) return []
  return walk(dir).map((rel) => {
    // A Windows checkout writes CRLF, and `---\r` is not the frontmatter opener.
    const text = readFileSync(join(dir, rel), 'utf8').replace(/\r\n/g, '\n')
    const { data, body } = parseFrontmatter(text)
    return { rel, data, body }
  })
}

export function packageName(root, pkg) {
  try {
    const name = JSON.parse(readFileSync(join(root, pkg.dir, 'package.json'), 'utf8')).name
    return typeof name === 'string' && name.trim() ? name : pkg.mount
  } catch {
    return pkg.mount
  }
}

// `index.md` is the section root, `guide/index.md` is a sub-section root - the
// same trailing-slash convention the docs lane already serves.
export const permalinkOf = (pkg, rel) => {
  const stem = rel.replace(/\.md$/, '').replace(/(^|\/)index$/, '')
  return stem ? `${pkg.mount}/${stem}/` : `${pkg.mount}/`
}

export const projectionPath = (pkg, page) => `docs/${pkg.mount}/${page.rel}`

// A package author writes docs where they live, so a sibling link is a filename
// (`guide.md`). The projection serves that page at its permalink, so the link has
// to be rewritten: as written it resolves against the SERVED URL and 404s, and
// the author cannot fix it in the generated copy (the banner forbids editing
// it). Only a link that names a page of the SAME package is rewritten; anything
// else stays the author's words and the gate names the source file.
export function siblingLinks(body, pkg, page, pages = []) {
  if (pages.length < 2) return body
  const known = new Map(pages.map((p) => [p.rel, permalinkOf(pkg, p.rel)]))
  const dir = page.rel.includes('/') ? page.rel.slice(0, page.rel.lastIndexOf('/')) : ''
  return mapProseLinks(body, (match, href, title = '') => {
    const parts = href.match(/^([^?#]*?\.md)([?#].*)?$/)
    if (!parts) return match
    const rel = posix.normalize(dir ? `${dir}/${parts[1]}` : parts[1])
    if (rel.startsWith('..') || !known.has(rel)) return match
    return `](/${known.get(rel)}${parts[2] || ''}${title})`
  })
}

export function packageProjection(pkg, page, name = pkg.mount, pages = [page]) {
  const stem = page.rel.replace(/\.md$/, '')
  const body = relativeLinks(siblingLinks(page.body, pkg, page, pages)).trimStart()
  // A package page may open with its own H1: the standalone site a package was
  // born on had a layout that rendered no heading. Minting `# title` in front of
  // that body shipped two H1s on every such page, so the body's heading wins and
  // the projection supplies one only when the body has none.
  const ownHeading = body.match(/^#[ \t]+(\S[^\n]*)/)
  const title =
    page.data.title || ownHeading?.[1]?.trim() || humanize(stem.endsWith('index') ? `${pkg.mount}.md` : stem)
  const lines = [
    '---',
    `permalink: ${permalinkOf(pkg, page.rel)}`,
    'layout: default',
    `title: ${yamlStr(title)}`,
    // The docs contract wants a sentence on every page. The package writes it;
    // when it has not, the projection carries a neutral machine default so the
    // frontmatter gate fails at the SOURCE (`check-docs-packages` names the
    // file to edit) instead of on a generated page nobody may touch.
    `description: ${yamlStr(page.data.description || `${title} - ${name} documentation`)}`,
    // The mount is the only thing that distinguishes one package's section from
    // another, so it rides the page as `section` and the layout turns it into
    // `<html data-section>` - the hook a section needs to style itself without
    // a site-wide change (issue #371).
    `section: ${yamlStr(pkg.mount)}`,
  ]
  if (page.data.nav_order) lines.push(`nav_order: ${page.data.nav_order}`)
  lines.push(
    '---',
    `<!-- GENERATED by coreforge sync from ${pkg.dir}/docs/${page.rel} - edit that file, then run \`npm run sync\`. -->`,
    '',
  )
  if (!ownHeading) lines.push(`# ${title}`, '')
  return `${lines.join('\n')}\n${body}\n`
}

// The nav the layout renders after the site's own: one group per package, its
// index first, then `nav_order`, then the path. Hand-kept nav for a section
// that a package owns is exactly the drift this removes.
const rank = (page) => {
  if (page.rel === 'index.md' || page.rel.endsWith('/index.md')) return -1
  const order = Number(page.data.nav_order)
  return Number.isFinite(order) ? order : 50
}

export function navPackages(root, pkgs) {
  const groups = []
  for (const pkg of pkgs) {
    const pages = [...packagePages(root, pkg)].sort((a, b) => rank(a) - rank(b) || a.rel.localeCompare(b.rel))
    if (!pages.length) continue
    const items = pages.map((page) => {
      const title = page.data.title || humanize(page.rel)
      return `  - title: ${yamlStr(title)}\n    url: /${permalinkOf(pkg, page.rel)}`
    })
    groups.push(`- title: ${yamlStr(packageName(root, pkg))}\n  items:\n${items.join('\n')}`)
  }
  return groups.length ? `${groups.join('\n')}\n` : ''
}
