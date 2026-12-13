#!/usr/bin/env node
/**
 * coreforge build - the site's engine runs inside the shell.
 *
 * site.config.build = { prebuild, check, verify }; each is a list of shell
 * commands. prebuild runs before the web build, check/verify run when asked.
 * A site with no engine declares empty lists and the web build is the build.
 */
import { execFileSync, execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveRoot } from './root.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolveRoot()
const site = (await import(pathToFileURL(join(ROOT, 'site.config.js')).href)).default
const build = site.build || {}
const run = (cmd) => {
  console.log(`build: ${cmd}`)
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' })
}
const runGate = (name) => {
  const script = join(HERE, 'gates', name)
  console.log(`build: node ${script} --root ${ROOT}`)
  execFileSync(process.execPath, [script, '--root', ROOT], {
    cwd: ROOT,
    stdio: 'inherit',
  })
}

for (const cmd of build.prebuild || []) run(cmd)
run('npm run build:web')
runGate('check-head.cjs')
runGate('check-shipped.cjs')
if (process.argv.includes('--check')) for (const cmd of build.check || []) run(cmd)
if (process.argv.includes('--verify')) {
  runGate('check-performance.cjs')
  for (const cmd of build.verify || []) run(cmd)
}
