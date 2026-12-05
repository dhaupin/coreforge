#!/usr/bin/env node
'use strict'

// mount:check - the shell is path-agnostic. A root-absolute asset reference
// (src="/x" or href="/x") breaks the moment the site is served under a
// subpath; it must ride %BASE_URL% (the vite base) or the mount.
//
// Also refuses a missing mount declaration or a vite config with no base.

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { resolveRoot } = require('../root.cjs')

const ROOT = resolveRoot()
const SURFACES = [
  'web/index.html',
  'web/head.html',
  'web/src/components/Nav.jsx',
  'web/src/components/Footer.jsx',
  'web/src/App.jsx',
  'web/src/AppLayout.jsx',
]

;(async () => {
  const site = (await import(pathToFileURL(path.join(ROOT, 'site.config.js')).href)).default
  const mount = site.mount || {}
  const problems = []
  if (!mount.path) problems.push('site.config.mount.path is required')
  for (const rel of SURFACES) {
    const abs = path.join(ROOT, rel)
    if (!fs.existsSync(abs)) continue
    const src = fs.readFileSync(abs, 'utf8')
    for (const m of src.matchAll(/(?:src|href)="(\/[^"]*)"/g)) {
      const url = m[1]
      if (url.startsWith('//') || url.startsWith('/src/')) continue
      problems.push(`${rel}: root-absolute ${url} (use %BASE_URL% or the mount)`)
    }
  }
  const vite = path.join(ROOT, 'web', 'vite.config.js')
  if (!/base\s*:/.test(fs.readFileSync(vite, 'utf8'))) problems.push('web/vite.config.js has no base (the mount)')
  if (problems.length) {
    console.error('MOUNT: FAIL')
    for (const p of problems) console.error('  ' + p)
    process.exit(1)
  }
  console.log(`MOUNT: PASS (${mount.path}, ${mount.mode || 'root'})`)
})().catch((e) => {
  console.error(`MOUNT: FAIL (${e.message})`)
  process.exit(1)
})
