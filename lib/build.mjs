#!/usr/bin/env node
/**
 * coreforge build - the site's engine runs inside the shell.
 *
 * site.config.build = { prebuild, check, verify }; each is a list of shell
 * commands. prebuild runs before the web build, check/verify run when asked.
 * A site with no engine declares empty lists and the web build is the build.
 */
import { execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveRoot } from './root.mjs'

const ROOT = resolveRoot()
// The gates ship inside the shell, so they are located from THIS file, not
// from the site: an installed site has no lib/gates/ of its own, and the
// relative form failed with MODULE_NOT_FOUND right after a clean web build.
// Each gate is told which tree to audit, because their default root is the
// package they live in.
const GATES = join(dirname(fileURLToPath(import.meta.url)), 'gates')
const gate = (name) => `node "${join(GATES, name)}" --root "${ROOT}"`
const site = (await import(pathToFileURL(join(ROOT, 'site.config.js')).href)).default
const build = site.build || {}
const run = (cmd) => {
  console.log(`build: ${cmd}`)
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' })
}

for (const cmd of build.prebuild || []) run(cmd)
run('npm run build:web')
run(gate('check-head.cjs'))
run(gate('check-shipped.cjs'))
if (process.argv.includes('--check')) for (const cmd of build.check || []) run(cmd)
if (process.argv.includes('--verify')) {
  run(gate('check-performance.cjs'))
  for (const cmd of build.verify || []) run(cmd)
}
