#!/usr/bin/env node
'use strict'

// DOCS PACKAGES: a package that declares docs must ship them, and the section
// sync projects must exist (issue #325).
//
// The release half has said "one tag, one package" since 1.10.0; the site half
// said "one tree, one site" and nothing read `release.packages` at all, so a
// fifteen-package tree served one undifferentiated docs site and a package
// could ship with no page while every gate stayed green. `sync` projects each
// package's `docs/` under its mount now; this gate proves the projection
// happened and that a package the site listed on purpose is not empty.
//
// Two rules, and the difference between them is the difference between
// declaring and inheriting:
//   - an entry in `docs.packages` is a promise: no `docs/*.md` is a FAIL by name
//   - an entry inherited from `release.packages` may ship no docs at all: the
//     release lane does not need them, so it is skipped, never failed
const fs = require('fs')
const path = require('path')
const { resolveRoot, loadSiteConfig } = require('../root.cjs')

const ROOT = resolveRoot()
const DOCS = path.join(ROOT, 'docs')

const read = (rel) => {
  try {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n')
  } catch {
    return null
  }
}

const permalinkOf = (rel) => {
  const m = (rel === null ? '' : rel).match(/^permalink:\s*(.+)$/m)
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : null
}

;(async () => {
  let site
  try {
    site = await loadSiteConfig(ROOT)
  } catch (e) {
    if (!e || !e.code) throw e
    console.error(`DOCS PACKAGES: FAIL (${e.message})`)
    process.exit(1)
  }
  if (site.docs && site.docs.enabled === false) {
    console.log('DOCS PACKAGES: SKIP (docs.enabled is false - this tree ships no docs lane)')
    return
  }
  const { docPackages } = await import('../identity.mjs')
  const { packages, errors } = docPackages(site)
  if (errors.length) {
    console.error(`DOCS PACKAGES: FAIL (${errors.length} problem${errors.length === 1 ? '' : 's'} in the package declaration)`)
    for (const e of errors) console.error('  ' + e)
    process.exit(1)
  }
  if (!packages.length) {
    console.log('DOCS PACKAGES: PASS (no docs.packages and no release.packages - one site, one tree)')
    return
  }

  const { packagePages, projectionPath, permalinkOf: expectedPermalink } = await import('../docs-packages.mjs')
  const problems = []
  let projected = 0
  let skipped = 0

  for (const pkg of packages) {
    const pages = packagePages(ROOT, pkg)
    if (!pages.length) {
      if (pkg.declared) {
        problems.push(`${pkg.dir}: declared in docs.packages but ships no docs/*.md - add a page or drop the entry`)
      } else {
        skipped++
      }
      continue
    }
    // A site page at the mount's own path would fight the section's index the
    // way a shell doc's permalink fought a site redirect (issue #335).
    if (fs.existsSync(path.join(DOCS, `${pkg.mount}.md`))) {
      problems.push(`docs/${pkg.mount}.md: the site already owns /${pkg.mount}/, and ${pkg.dir} mounts its docs there`)
    }
    for (const page of pages) {
      // The one field the package itself has to write: the projection carries
      // it, and a machine default would hide a page with no sentence at all.
      if (!page.data.description) {
        problems.push(`${pkg.dir}/docs/${page.rel}: no description - every docs page carries one sentence for search results`)
        continue
      }
      const rel = projectionPath(pkg, page)
      const text = read(rel)
      if (text === null) {
        problems.push(`${rel}: missing - ${pkg.dir}/docs/${page.rel} is projected there; run \`npm run sync\``)
        continue
      }
      const want = expectedPermalink(pkg, page.rel)
      const got = permalinkOf(text)
      if (got !== want) {
        problems.push(`${rel}: permalink is ${JSON.stringify(got)}, but ${pkg.dir}/docs/${page.rel} projects to ${JSON.stringify(want)} - a hand edit of a generated page; run \`npm run sync\``)
        continue
      }
      projected++
    }
  }

  if (problems.length) {
    console.error(`DOCS PACKAGES: FAIL (${problems.length} problem${problems.length === 1 ? '' : 's'})`)
    for (const p of problems) console.error('  ' + p)
    process.exit(1)
  }
  const skippedNote = skipped ? `, ${skipped} package${skipped === 1 ? '' : 's'} with no docs skipped` : ''
  console.log(`DOCS PACKAGES: PASS (${packages.length} package${packages.length === 1 ? '' : 's'}, ${projected} page${projected === 1 ? '' : 's'} projected${skippedNote})`)
})()
