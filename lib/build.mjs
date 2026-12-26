#!/usr/bin/env node
/**
 * coreforge build - the site's engine runs inside the shell.
 *
 * site.config.build = { prebuild, postbuild, check, verify }; each is a list of
 * shell commands. prebuild runs before the web build, postbuild after it (an
 * asset generated from the built tree - a service worker, an asset manifest -
 * cannot run before the build that produces what it reads), check/verify run
 * when asked. A site with no engine declares empty lists and the web build is
 * the build.
 */
import { execFileSync, execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveRoot, loadSiteConfig } from './root.mjs'
import { identityView, webDist, webRoot } from './ownership.mjs'
import { validateWeb } from './identity.mjs'

const ROOT = resolveRoot()
// The gates ship inside the shell, so they are located from THIS file, not
// from the site: an installed site has no lib/gates/ of its own, and the
// relative form failed with MODULE_NOT_FOUND right after a clean web build.
// Each gate is told which tree to audit, because their default root is the
// package they live in.
const GATES = join(dirname(fileURLToPath(import.meta.url)), 'gates')
// A gate runs as an argv, never as a shell string: the site root is a path a
// human chose, and a directory called `it's` (or one holding `$`, `"` or a
// backtick) used to break the quote - or run what the path spelled. `node` is
// `process.execPath` for the same reason: a PATH that resolves `node` to
// something else must not decide what grades the site.
const gate = (name, ...extra) => [join(GATES, name), '--root', ROOT, ...extra]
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
// `build` reads `web.root`/`web.dist`/`web.build` before it runs anything, so a
// malformed one is refused by name here - a `..` root would point npm at a
// different tree. Only the web slice is validated: `build` reads a partial
// identity on purpose (tests/build-from-tarball pins that shape).
const webErrors = validateWeb(site)
if (webErrors.length) {
  console.error(`build: FAIL (site.config.js web config is invalid (${webErrors.length} error(s))):`)
  for (const e of webErrors) console.error('  ' + e)
  process.exit(1)
}
// A failing leg is a named FAIL, not a Node stack trace: the leg already printed
// why (the gate names file:line), and the wrapper only has to say which one and
// exit 1. `execSync` throws, so the frames used to be the last thing a reader saw.
const run = (cmd, cwd = ROOT) => {
  console.log(`build: ${cmd}`)
  try {
    execSync(cmd, { cwd, stdio: 'inherit' })
  } catch (e) {
    console.error(`build: FAIL (${cmd})`)
    process.exit(e.status || 1)
  }
}

// The shell's own legs run from argv, so no path is ever parsed by a shell.
// The label quotes each argument: it is a log line, not a command, and a path
// with a space has to stay readable in a CI log.
const runNode = (args) => {
  const label = ['node', ...args.map((a) => (a.startsWith('--') ? a : `"${a}"`))].join(' ')
  console.log(`build: ${label}`)
  try {
    execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' })
  } catch (e) {
    console.error(`build: FAIL (${label})`)
    process.exit(e.status || 1)
  }
}

// The web bundle imports the SYNCED view (web/src/site.config.js), not the root
// config, so an identity edited without `coreforge sync` builds the old site.
// This used to be a warning printed before the build: sixty lines of vite and
// gate output later, the last line a reader saw was PASS - and the old name was
// on its way to production. The same probe fails `check` and `doctor`, so here
// it refuses too, before any work; --allow-stale is the explicit way to build
// the old site (and then the warning is repeated AFTER the gates, where the
// tail of the log can carry it).
const ALLOW_STALE = process.argv.includes('--allow-stale')
const VIEW = identityView(site)
const DIST = webDist(site)
const WEB_ROOT = webRoot(site)
let stale = false
try {
  execFileSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'sync.mjs'), '--check', '--root', ROOT], { cwd: ROOT, stdio: 'pipe' })
} catch (e) {
  // Only the identity surface makes the build render the OLD site. A tree with
  // no identity view (an app that switched it off, an app adopter with its own
  // bundle, a fixture, a docs-only half) has nothing to be stale, and `sync
  // --check` fails there for reasons that are not this build's: the drift line
  // is the signal.
  stale = VIEW
    ? new RegExp(`${VIEW.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} has DRIFTED`).test(`${e.stdout || ''}${e.stderr || ''}`)
    : false
}
const STALE_WHY = VIEW
  ? `the synced identity is stale (${VIEW} does not match site.config.js, so this build would render the OLD site)`
  : ''
if (stale && !ALLOW_STALE) {
  console.error(`build: FAIL (${STALE_WHY}) - run \`coreforge sync\`, or pass --allow-stale to build it anyway`)
  process.exit(1)
}
if (stale) console.error(`build: WARN ${STALE_WHY} - continuing because --allow-stale`)

// A hook that is not a list of commands used to iterate its own characters:
// `postbuild: 'node x.mjs'` ran `n`, `o`, `d`... and reported the first missing
// binary. Refuse the shape once, by name, before any of them run.
for (const key of ['prebuild', 'postbuild', 'check', 'verify']) {
  const hooks = build[key]
  if (hooks === undefined) continue
  if (!Array.isArray(hooks) || hooks.some((cmd) => typeof cmd !== 'string' || !cmd.trim())) {
    console.error(`build: FAIL (site.config.js build.${key} must be an array of command strings)`)
    process.exit(1)
  }
}

// The app's build script runs in the app's web root (issue #477). A tree that
// names neither root nor build keeps the shell's own `build:web` at the repo
// root, which is what every pre-477 stamp runs today.
const script = site.web?.build || (site.web?.root !== undefined ? 'build' : 'build:web')
const namedWeb = site.web?.build !== undefined || site.web?.root !== undefined
const buildCwd = namedWeb ? join(ROOT, WEB_ROOT) : ROOT
for (const cmd of build.prebuild || []) run(cmd)
run(`npm run ${script}`, buildCwd)
for (const cmd of build.postbuild || []) run(cmd)
runNode(gate('check-head.cjs', '--dist', DIST))
runNode(gate('check-shipped.cjs', '--dist', DIST))
if (stale) console.error(`build: PASS (${STALE_WHY}) - rebuild after \`coreforge sync\``)
if (process.argv.includes('--check')) for (const cmd of build.check || []) run(cmd)
if (process.argv.includes('--verify')) {
  runNode(gate('check-performance.cjs', '--dist', DIST))
  for (const cmd of build.verify || []) run(cmd)
}
