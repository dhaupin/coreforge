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
import { resolveRoot, loadSiteConfig } from './root.mjs'

const ROOT = resolveRoot()
// The gates ship inside the shell, so they are located from THIS file, not
// from the site: an installed site has no lib/gates/ of its own, and the
// relative form failed with MODULE_NOT_FOUND right after a clean web build.
// Each gate is told which tree to audit, because their default root is the
// package they live in.
const GATES = join(dirname(fileURLToPath(import.meta.url)), 'gates')
const gate = (name) => `node "${join(GATES, name)}" --root "${ROOT}"`
let site
try {
  site = await loadSiteConfig(ROOT)
} catch (e) {
  // The build spawns the engine, so a broken identity used to surface as a
  // SyntaxError stack from the child - after the engine had already started.
  if (!e || !e.code) throw e
  console.error(`build: FAIL (${e.message})`)
  process.exit(1)
}
const build = site.build || {}
// A failing leg is a named FAIL, not a Node stack trace: the leg already printed
// why (the gate names file:line), and the wrapper only has to say which one and
// exit 1. `execSync` throws, so the frames used to be the last thing a reader saw.
const run = (cmd) => {
  console.log(`build: ${cmd}`)
  try {
    execSync(cmd, { cwd: ROOT, stdio: 'inherit' })
  } catch (e) {
    console.error(`build: FAIL (${cmd})`)
    process.exit(e.status || 1)
  }
}

// The web bundle imports the SYNCED view (web/src/site.config.js), not the root
// config, so an identity edited without `coreforge sync` builds the old site
// and says nothing. `sync --check` is the same probe doctor fails on; here it is
// a loud warning - the build still runs, the caller is told what it is building.
try {
  execSync(`node "${join(dirname(fileURLToPath(import.meta.url)), 'sync.mjs')}" --check --root "${ROOT}"`, { cwd: ROOT, stdio: 'pipe' })
} catch {
  console.error('build: WARN the synced identity is stale (web/src/site.config.js) - this build renders the OLD site; run `coreforge sync`')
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
