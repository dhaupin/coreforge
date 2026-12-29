#!/usr/bin/env node
// bin/coreforge.mjs - the coreforge CLI: create / sync / build / update / check / doctor
// plus the release verbs (verify-release, release-notes, lint-packs).
// (PRD 6). Zero-dependency. The load-bearing law is monoforge's: generated
// green is never shipped - the doctor refuses placeholder residue, a stale
// derived surface, and a failing gate. An unfilled slot is a failure, not a
// warning.
//
// The verbs:
//   create [dir]   scaffold the shell into <dir> from site.config.js answers
//                  (or a site.json in the target). Never clobbers existing files.
//   sync           regenerate the derived surfaces from site.config.js.
//   build          the web build, then the head and shipped-tree audits.
//   update [dir]   move the shell to the installed coreforge (--check, --dry-run,
//                  --adopt, --write-needs).
//   check          the gates over the adopter's tree (this is the verb CI calls).
//   doctor [dir]   the truth battery: config, placeholder residue, derived
//                  freshness, then check. Exit 0 only when nothing failed.
//
// The tool half (lib/) travels to an adopter by `npm install coreforge`; the
// site half travels by `create` (templates/site + templates/adopter). The
// gates resolve the SITE root by walking up to site.config.js, so one code
// path serves both the dogfood and an installed adopter.
import { applyPublishers, normalizePublishers, missingManifests, missingManifestError, declaresPublishers } from '../lib/publish/render.cjs'
import { cut as cutChangelog } from '../lib/changelog-fragments.cjs'
import { loadSiteConfig } from '../lib/root.cjs'
import * as renderPublish from '../lib/publish/render.cjs'
import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, relative, resolve } from 'node:path'
import { resolve as resolvePath } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { docsDisabled } from '../lib/root.cjs'
import { validateIdentity, validateRenderable, validateMount, validateAnswers, validateWeb } from '../lib/identity.mjs'
import { siteFromAnswers, shipsWeb, templateFiles, templateSource, isBinary, sha256, hashFor, fill } from '../lib/scaffold.mjs'
import { resolveThemePack, packSearchPaths, renamedTo } from '../lib/theme-pack.mjs'
import { checkProfile } from '../lib/profiles.mjs'
import { normalizePreset, applyPreset, resolvePreset } from '../lib/presets.mjs'
import { readStamp, writeStamp } from '../lib/stamp.mjs'
import { ownership, webDist, webRoot, webApps } from '../lib/ownership.mjs'
import { SURFACES } from '../lib/surfaces.mjs'
import { listIntegrations, planIntegration, validateProviderSource } from '../lib/providers/plan.mjs'
import { addIntegration, removeIntegration } from '../lib/providers/materialize.mjs'
import { envReport, probeHealth } from '../lib/providers/health.mjs'
import { readRecipe, RECIPE_CONTRACT } from '../lib/providers/recipe.mjs'

const SELF = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(SELF, '..')
const TEMPLATE = join(PKG_ROOT, 'templates', 'site')
const ADOPTER = join(PKG_ROOT, 'templates', 'adopter')
const pkg = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'))

const Help = `coreforge - the struct-family site shell

Usage:
  coreforge create [dir]     scaffold the shell into <dir> (default: cwd)
                             from a site.json answer file or flags. Never
                             clobbers existing files.
  coreforge sync [dir]       regenerate the derived surfaces from site.config.js
                             (--check refuses drift instead of writing)
  coreforge build [dir]      the web build, then the head and shipped-tree audits
                             (--check/--verify add the site's own build hooks)
  coreforge update [dir]     move the shell to the installed coreforge without
                             clobbering the site (--check, --dry-run, --adopt).
                             It prints a needs: list - site-owned files the new
                             shell imports and this tree lacks; --write-needs seeds
                             them, drafting pages/routes.jsx from site.config.js
  coreforge check [dir]      the gates over the tree, derived surfaces first (this is the verb CI calls)
  coreforge doctor [dir]     the truth battery: config, placeholder residue,
                             derived freshness, the lane, the receipt, then every
                             gate. --resolve also probes docs.url over the network.
                             Exit 0 is PASS only when nothing failed.
  coreforge publish declare  write .github/workflows/publish.yml from the tree's
                             release: declaration (--publishes a,b,c creates the
                             declaration; --check refuses a lane that is not the
                             one this tool renders)
  coreforge verify-release   the post-publish trust ladder (--npm / --gh --tag)
  coreforge release cut      the changelog half of a release: date the section
                             about to ship, fold changelog.d/ fragments into it,
                             leave an empty [Unreleased] (--date YYYY-MM-DD)
  coreforge release-notes    extract the CHANGELOG section for a version
  coreforge blocks [dir]     render one named shell block (--profile <name>,
                             --out <dir>, --root <site>, --answers <site.json>,
                             --check, --json) - the factory seam for a repo that
                             owns its shape. A tree/answers fill the identity;
                             without either the output stays tokenized.
  coreforge app list [dir]   resolve the site's integrations[] and print what
                             each provider is (--json is the railyard shape)
  coreforge app plan <id|path> [dir]
                             show the config/lock/hook diff for one provider;
                             read-only by default (--capabilities a,b --json)
  coreforge app add <id|path> [dir]
                             write the integration to site.config.js and the
                             provider lock; refuses a bad plan before writing
  coreforge app remove <id> [dir]
                             remove an integration and its lock entry; the
                             provider's own files stay untouched
  coreforge app recipe <file> [dir]
                             resolve a railyard recipe (identity answers, web shape,
                             providers) without writing; --json is the seam
  coreforge app health [dir]
                             env presence (names only) and declared health endpoints;
                             --resolve probes them, --base sets the origin
  coreforge app validate <id|path>
                             validate a provider descriptor on its own; a
                             package's own CI can run this without a site
  coreforge prose [--check]  flow hard-wrapped prose in the given .md files
  coreforge lint-packs [dir] packstruct lint over the tree's own install
  coreforge --version        print the installed version
  coreforge help             this

The site identity lives once in site.config.js; every other surface derives
from it (JS imports it, the non-JS surfaces are generated by sync). The brand
census gate refuses an identity literal that lives anywhere else.

create answers (flags or <dir>/site.json):
  { "name": "acme", "url": "https://acme.example.com",
    "repo": "https://github.com/acme/acme",
    "docsHost": "https://docs.acme.example.com", "docsBaseurl": "/acme",
    "org": "https://github.com/acme", "author": "acme",
    "makerLabel": "acme", "orgName": "acme",
    "wordmarkAccent": "ac", "wordmarkRest": "me",
    "tagline": "Acme ships things.", "description": "Acme is a site built on the shell.",
    "version": "0.1.0" }

create also selects the site-owned layers, and vendors a pack the site keeps:
  --theme <pack>     a pack that resolves (packs/public/<name>/ is copied in)
  --layout <pack>    a layout kit, a pack at packs/public/<name>/ with layout.jsx
  --preset <name>    a preset pack (packs/public/<name>/preset.mjs) - a recipe over the
                     same frame the flags set: routes, docsOnly, hydrate, theme, layout
  --profile <name>   landing | content | docs | static (checked against the stamped routes;
                     docs implies --docs-only)
                     static ships the prerendered HTML with no client bundle (#151)
`

const [cmd, ...rest] = process.argv.slice(2)
// `--help` is a question, not an argument. A verb that swallows it answers with
// work: `check --help` ran the whole battery over the tree and exited 0, which
// reads as "the flag was understood" (issue #316). Answer it before any verb -
// including `publish` - can see it.
if (rest.includes('--help') || rest.includes('-h') || cmd === '--help' || cmd === '-h') { console.log(Help); process.exit(0) }

// One table, so a flag cannot be parsed here and rejected there: the old chain
// accepted `--docsBaseurl` while `--docs-baseurl` was silently dropped, and the
// site stamped with the fallback baseurl and no complaint.
const CREATE_FLAGS = {
  '--name': 'name',
  '--url': 'url',
  '--repo': 'repo',
  '--org': 'org',
  '--author': 'author',
  '--npm': 'npm',
  '--tagline': 'tagline',
  '--description': 'description',
  '--keywords': 'keywords',
  '--badge': 'badge',
  '--version': 'version',
  '--publishes': 'publishes',
  '--docsHost': 'docsHost',
  '--docsUrl': 'docsUrl',
  '--docsBaseurl': 'docsBaseurl',
  '--makerLabel': 'makerLabel',
  '--orgName': 'orgName',
  '--wordmarkAccent': 'wordmarkAccent',
  '--wordmarkRest': 'wordmarkRest',
  '--theme': 'theme',
  '--layout': 'layout',
  '--profile': 'profile',
  '--preset': 'preset',
  '--docs-only': 'docsOnly',
  '--dir': 'dir',
}
const flatFlag = (f) => f.replace(/-/g, '').toLowerCase()

// Derived, not repeated: the parser, the positional scan and the unknown-flag
// refusal read the same table, so a flag cannot be accepted by one and dropped
// by another (`--docs-baseurl` used to be dropped in silence).
const VALUE_FLAGS = new Set([...Object.keys(CREATE_FLAGS).filter((f) => f !== '--docs-only'), '--root', '--template'])

// --- unknown flags: one guard, one table -----------------------------------
// A flag the verb does not take is a typo, and an exit code that says otherwise
// is a lie: `check --strict` ran the whole battery, `sync --dry-run` rewrote the
// surfaces, and both reported success (#404). `--` ends the flags (npm forwards
// its own args after it) and `--root`/`--dir` point any verb at another tree.
// `create`'s table is the one above: it is also the parser's answer map, so the
// refusal and the parse cannot disagree about what a flag is called.
const VERB_FLAGS = {
  check: ['--all'],
  doctor: ['--resolve'],
  sync: ['--check'],
  build: ['--check', '--verify', '--allow-stale'],
  update: ['--check', '--dry-run', '--adopt', '--write-needs', '--template', '--version'],
  create: [...Object.keys(CREATE_FLAGS), '--root', '--template'],
  publish: ['--publishes', '--check', '--tag-trigger', '--no-tag-trigger', '--environments', '--no-environments'],
  'verify-release': [
    '--npm', '--gh', '--pypi', '--crates', '--docker', '--pack', '--digest', '--name',
    '--version', '--tag', '--asset', '--exports', '--probe', '--forbidden', '--allowed',
    '--allow', '--no-bin-probe', '--json', '--short',
  ],
  release: ['--date', '--dry-run', '--run-after-cut'],
  'release-notes': [],
  'lint-packs': ['--deep', '--json'],
  prose: ['--check'],
  blocks: ['--profile', '--out', '--answers', '--json', '--check'],
  app: ['--json', '--capabilities', '--resolve', '--base'],
}
const SHARED_FLAGS = ['--root', '--dir']
if (VERB_FLAGS[cmd]) {
  const accepted = VERB_FLAGS[cmd]
  const known = [...new Set([...accepted, ...SHARED_FLAGS])]
  const unknown = []
  for (const a of rest) {
    if (a === '--') break
    if (a.startsWith('--') && !known.includes(a)) unknown.push(a)
  }
  if (unknown.length) {
    // A usage error, like an unknown verb or a path that is not a tree: exit 2.
    console.error(`coreforge ${cmd}: FAIL (unknown flag${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')})`)
    for (const flag of unknown) {
      const near = known.find((k) => flatFlag(k) === flatFlag(flag))
      if (near) console.error(`  ${flag} -> did you mean ${near}?`)
    }
    console.error(`  the flags are: ${known.join(' ')}`)
    process.exit(2)
  }
}

// A value flag at the end, or followed by another flag, is a usage error - not
// a value. `create --name --url ...` used to read `--url` as the name and then
// treat the URL as a second destination, and `publish --publishes` fell
// through to "no publishers". The same table the parser reads answers both.
const VALUE_FLAGS_BY_VERB = {
  create: [...Object.keys(CREATE_FLAGS).filter((f) => f !== '--docs-only'), '--template'],
  publish: ['--publishes'],
  app: ['--capabilities', '--base'],
}
{
  const wanted = VALUE_FLAGS_BY_VERB[cmd] || []
  const argv = rest.slice(0, rest.indexOf('--') === -1 ? rest.length : rest.indexOf('--'))
  for (const name of wanted) {
    const at = argv.indexOf(name)
    if (at === -1) continue
    const value = argv[at + 1]
    if (value === undefined || value.startsWith('--')) {
      console.error(`coreforge ${cmd}: FAIL (${name} needs a value (got ${value === undefined ? 'nothing' : JSON.stringify(value)}))`)
      process.exit(2)
    }
  }
}

if (cmd === 'app') {
  const appFlag = (flag) => {
    const i = rest.indexOf(flag)
    return i === -1 ? null : rest[i + 1]
  }
  const positional = []
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--') { positional.push(...rest.slice(i + 1)); break }
    if (rest[i].startsWith('--')) { if (rest[i] === '--capabilities' || rest[i] === '--base' || rest[i] === '--root' || rest[i] === '--dir') i += 1; continue }
    positional.push(rest[i])
  }
  const sub = positional[0]
  const dirAt = (n) => resolvePath(positional[n] || appFlag('--root') || appFlag('--dir') || '.')
  const json = rest.includes('--json')
  const fail = (message, code = 1) => {
    if (json) console.log(JSON.stringify({ contract: 'coreforge.app@1', ok: false, error: message }, null, 2))
    else console.error(`coreforge app: FAIL (${message})`)
    process.exit(code)
  }
  const loadAt = async (dir) => {
    try {
      return await loadSiteConfig(dir)
    } catch (e) {
      if (!e || !e.code) throw e
      fail(e.message)
    }
  }
  if (sub === 'list') {
    const root = dirAt(1)
    const site = await loadAt(root)
    const result = listIntegrations(site, { root })
    if (json) console.log(JSON.stringify(result, null, 2))
    else {
      if (!result.ok) {
        console.error(`APP LIST: FAIL (${result.errors.length} error(s))`)
        for (const error of result.errors) console.error(`  ${error}`)
      } else {
        console.log(`APP LIST: PASS (${result.integrations.length} integration(s))`)
        for (const entry of result.integrations) {
          console.log(`  ${entry.id} ${entry.version} (${entry.builtin ? 'built-in' : entry.installed ? 'installed' : 'missing'})`)
          console.log(`    roles: ${entry.roles.join(', ') || 'none'}`)
          console.log(`    capabilities: ${entry.capabilities.join(', ') || 'none'}`)
          if (entry.islands?.length) console.log(`    islands: ${entry.islands.map((island) => `${island.id} (${island.load})`).join(', ')}`)
        }
        for (const need of result.needs) console.log(`  NEED ${need.hook}: ${need.message}`)
        for (const warning of result.warnings) console.log(`  WARN ${warning}`)
      }
    }
    process.exit(result.ok ? 0 : 1)
  }
  if (sub === 'plan') {
    const request = positional[1]
    if (!request) fail('app plan needs a provider id or path', 2)
    const root = dirAt(2)
    const site = await loadAt(root)
    const caps = (appFlag('--capabilities') || '').split(',').map((c) => c.trim()).filter(Boolean)
    const result = planIntegration(site, { root, request, capabilities: caps })
    if (json) console.log(JSON.stringify(result, null, 2))
    else {
      if (!result.ok) {
        console.error(`APP PLAN: FAIL (${result.errors.length} error(s))`)
        for (const error of result.errors) console.error(`  ${error}`)
      } else {
        console.log(`APP PLAN: PASS (${request})`)
        for (const action of result.actions) console.log(`  ${action.op} ${action.target}: ${action.id}${action.version ? `@${action.version}` : ''}`)
        for (const need of result.needs) console.log(`  NEED ${need.hook}: ${need.message}`)
        console.log('  no writes (plan only)')
      }
      for (const warning of result.warnings) console.log(`  WARN ${warning}`)
    }
    process.exit(result.ok ? 0 : 1)
  }
  if (sub === 'add') {
    const request = positional[1]
    if (!request) fail('app add needs a provider id or path', 2)
    const root = dirAt(2)
    const site = await loadAt(root)
    const caps = (appFlag('--capabilities') || '').split(',').map((c) => c.trim()).filter(Boolean)
    try {
      const result = addIntegration(site, { root, request, capabilities: caps })
      if (json) console.log(JSON.stringify({ contract: 'coreforge.app@1', ok: true, ...result }, null, 2))
      else {
        console.log(`APP ADD: PASS (${result.entry.id})`)
        console.log(`  wrote site.config.js and ${result.lock}`)
        for (const action of result.plan.actions) console.log(`  ${action.op} ${action.target}`)
        for (const needed of result.plan.needs) console.log(`  NEED ${needed.hook}: ${needed.message}`)
        for (const warning of result.plan.warnings) console.log(`  WARN ${warning}`)
      }
    } catch (e) {
      fail(e.message)
    }
    process.exit(0)
  }
  if (sub === 'remove') {
    const id = positional[1]
    if (!id) fail('app remove needs an integration id', 2)
    const root = dirAt(2)
    const site = await loadAt(root)
    try {
      const result = removeIntegration(site, { root, id })
      if (json) console.log(JSON.stringify({ contract: 'coreforge.app@1', ok: true, ...result }, null, 2))
      else {
        console.log(`APP REMOVE: PASS (${result.id})`)
        console.log(`  removed ${result.removed} lock entry(ies); provider files untouched`)
      }
    } catch (e) {
      fail(e.message)
    }
    process.exit(0)
  }
  if (sub === 'recipe') {
    const file = positional[1]
    if (!file) fail('app recipe needs a recipe file', 2)
    const root = dirAt(2)
    let result
    try {
      result = readRecipe(resolvePath(file), { root, version: pkg.version })
    } catch (e) {
      fail(e.message)
    }
    if (json) console.log(JSON.stringify({ contract: 'coreforge.app@1', recipeContract: RECIPE_CONTRACT, ...result }, null, 2))
    else if (result.ok) {
      console.log(`APP RECIPE: PASS (${result.recipe.name}; ${result.recipe.answers.name}; ${result.integrations.length} integration(s))`)
      console.log(`  web: ${result.site.web?.mode || 'shell'}${result.site.web?.root ? ` ${result.site.web.root}` : ''}`)
      for (const entry of result.integrations) console.log(`  ${entry.id} ${entry.version} (${entry.builtin ? 'built-in' : entry.installed ? 'installed' : 'missing'})`)
      for (const need of result.plan?.needs || []) console.log(`  NEED ${need.hook}: ${need.message}`)
      console.log('  no writes (recipe resolution only)')
    } else {
      console.error('APP RECIPE: FAIL')
      for (const error of result.errors) console.error(`  ${error}`)
    }
    process.exit(result.ok ? 0 : 1)
  }
  if (sub === 'health') {
    const root = dirAt(1)
    const site = await loadAt(root)
    const base = appFlag('--base') || site.url || null
    let report
    try {
      report = envReport(site, { root, base })
      if (rest.includes('--resolve')) report = await probeHealth(report)
    } catch (e) {
      fail(e.message)
    }
    if (json) console.log(JSON.stringify(report, null, 2))
    else if (report.ok) {
      console.log(`APP HEALTH: PASS (${report.integrations.length} integration(s))`)
      for (const entry of report.integrations) {
        const missing = entry.env.filter((row) => row.required && !row.present).map((row) => row.name)
        const envLine = missing.length ? `missing ${missing.join(', ')}` : entry.env.length ? 'env present' : 'no env declared'
        const health = entry.health ? `; health ${entry.health.status}${entry.health.url ? ` ${entry.health.url}` : ''}` : ''
        console.log(`  ${entry.id}: ${envLine}${health}`)
        for (const row of entry.env) console.log(`    ${row.present ? 'SET' : 'MISSING'} ${row.name} (${row.public ? 'public' : 'private'})`)
      }
    } else {
      console.error('APP HEALTH: FAIL')
      for (const error of report.errors) console.error(`  ${error}`)
      for (const entry of report.integrations) {
        for (const row of entry.env) console.error(`  ${row.present ? 'SET' : 'MISSING'} ${entry.id}:${row.name} (${row.public ? 'public' : 'private'})`)
      }
    }
    process.exit(report.ok ? 0 : 1)
  }
  if (sub === 'validate') {
    const source = positional[1]
    if (!source) fail('app validate needs a provider id or path', 2)
    const root = dirAt(2)
    const result = validateProviderSource(source, { root })
    if (json) console.log(JSON.stringify(result, null, 2))
    else if (result.ok) {
      console.log(`APP VALIDATE: PASS (${source}; ${result.descriptor.contract})`)
      if (result.descriptorPath) console.log(`  descriptor: ${result.descriptorPath}`)
      if (result.files.length) console.log(`  files: ${result.files.join(', ')}`)
      for (const warning of result.warnings) console.log(`  WARN ${warning}`)
    } else {
      console.error(`APP VALIDATE: FAIL (${source})`)
      for (const error of result.errors) console.error(`  ${error}`)
    }
    process.exit(result.ok ? 0 : 1)
  }
  fail('usage - app list [dir] | app plan <id|path> [dir] | app add <id|path> [dir] | app remove <id> [dir] | app health [dir] | app recipe <file> [dir] | app validate <id|path>', 2)
}

if (cmd === 'publish') {
  const sub = rest[0]
  if (sub !== 'declare') {
    console.error('coreforge publish: usage - publish declare --publishes npm,pypi,crates [dir]')
    process.exit(2)
  }
  const dirIdx = rest.findIndex((a) => a !== 'publish' && a !== 'declare' && !a.startsWith('--') && rest[rest.indexOf(a) - 1] !== '--publishes')
  const target = resolvePath(rest[dirIdx] || '.')
  // Every path below reads the config; a missing one used to surface as a bare
  // ENOENT out of readFileSync, naming neither the tree nor the fix.
  // A stamped site keeps `release:` in site.config.js; a tree that wants ONLY
  // the lane keeps the same object in release.config.json (a la carte). With
  // neither, --publishes creates the release file - a product repo can ask for
  // the lane and nothing else.
  const hasSite = existsSync(join(target, 'site.config.js'))
  const hasBare = existsSync(join(target, 'release.config.json'))
  // The lane reads its version truth from a package.json, so the a la carte
  // path needs one too: a directory with neither a site nor a package is not a
  // tree the lane can render for, and it says so by name.
  if (!hasSite && !existsSync(join(target, 'package.json'))) {
    console.error(
      `publish declare: FAIL (no site.config.js and no package.json at ${target}) - a site keeps release: in site.config.js, ` +
        'a product repo declares release.config.json beside its package.json',
    )
    process.exit(1)
  }
  if (!hasSite && !hasBare && !rest.includes('--publishes')) {
    console.error(
      'publish declare: FAIL (no site.config.js and no release.config.json) - a site keeps release: in site.config.js, ' +
        'a product repo in release.config.json; pass --publishes to create the release file',
    )
    process.exit(1)
  }
  const flag = rest.indexOf('--publishes')
  const { applyPublishers, normalizePublishers, laneFor } = renderPublish

  // --check: the lane on disk must be the lane this tool renders from the tree's
  // own config. A hand-edited lane, or one rendered by an older coreforge,
  // drifts silently otherwise - and the lane is what actually publishes.
  if (rest.includes('--check')) {
    // `laneFor` refuses a config it cannot read honestly (an unknown registry,
    // a string where an array belongs). That refusal is the answer, not a
    // stack trace: name it and stop.
    let want
    try {
      want = laneFor(target)
    } catch (e) {
      console.error(`publish declare --check: FAIL (${e.message})`)
      process.exit(2)
    }
    const laneRel = '.github/workflows/publish.yml'
    const laneFile = join(target, '.github', 'workflows', 'publish.yml')
    const have = existsSync(laneFile) ? readFileSync(laneFile, 'utf8').replace(/\r\n/g, '\n') : ''
    // A tree that declares no publishers is a shape `create` makes on purpose
    // ("no release lane (no publishers declared)"), so there is nothing to
    // render - but it used to fail here with the DECLARE advice ("pass at least
    // one"), which is an instruction for a different verb and a red mark on a
    // tree the tool itself stamped. The verdict is the pair: no declaration and
    // no lane is a pass that names what it checked; a lane without a
    // declaration is the drift (it would publish what the tree never declared).
    if (want === null) {
      const declFile = existsSync(join(target, 'release.config.json')) ? 'release.config.json' : 'site.config.js'
      if (have) {
        console.error(
          `publish declare --check: FAIL (${declFile} declares no publishers, but ${laneRel} exists - ` +
            'the lane would publish what the tree does not declare; delete it, or declare --publishes npm,pypi,crates)',
        )
        process.exit(2)
      }
      console.log(`publish declare --check: PASS (${declFile} declares no publishers and ${laneRel} is absent - nothing to publish)`)
      process.exit(0)
    }
    if (have === want) {
      console.log(`publish declare --check: PASS (${target} lane is the lane this renderer produces)`)
      process.exit(0)
    }
    const a = have.split('\n')
    const b = want.split('\n')
    const at = a.findIndex((line, i) => line !== b[i])
    const lineNo = at === -1 ? Math.min(a.length, b.length) + 1 : at + 1
    console.error(`publish declare --check: FAIL (${target} lane is not what this renderer produces; first difference at line ${lineNo})`)
    console.error(`  on disk: ${JSON.stringify(a[at] ?? '<end of file>')}`)
    console.error(`  rendered: ${JSON.stringify(b[at] ?? '<end of file>')}`)
    console.error('  run `coreforge publish declare` to rewrite it (then `coreforge sync`)')
    process.exit(1)
  }
  let publishers
  try {
    if (flag === -1) {
      // Whichever surface this tree uses: a site's release block, or the a la
      // carte release.config.json (JSON, so the publishers read as data).
      const siteText = existsSync(join(target, 'site.config.js')) ? readFileSync(join(target, 'site.config.js'), 'utf8') : ''
      const bareText = existsSync(join(target, 'release.config.json')) ? readFileSync(join(target, 'release.config.json'), 'utf8') : ''
      const m = siteText.match(/publishers: \[([^\]]*)\]/)
      let bare = null
      if (bareText) {
        try {
          bare = JSON.parse(bareText)
        } catch (e) {
          throw new Error(`release.config.json: not valid JSON - ${String(e.message).split('\n')[0]}`)
        }
      }
      if (m) publishers = normalizePublishers(m[1].replace(/['\s]/g, ''))
      else if (bare && Array.isArray(bare.publishers)) publishers = normalizePublishers(bare.publishers.join(','))
      else throw new Error('no publishers declared (site.config.js release block or release.config.json); pass --publishes npm,pypi,crates')
    } else {
      publishers = normalizePublishers(rest[flag + 1])
    }
  } catch (e) {
    console.error(`publish declare: FAIL (${e.message})`)
    process.exit(1)
  }
  const missing = missingManifests(target, publishers)
  if (missing.length) {
    console.error(`publish declare: FAIL (${missingManifestError(missing)})`)
    process.exit(1)
  }
  try {
    const cfgText = existsSync(join(target, 'site.config.js')) ? readFileSync(join(target, 'site.config.js'), 'utf8') : ''
    const pkg = (cfgText.match(/cratesPackage:\s*'([^']+)'/) || [])[1] || null
    // A real release lane fires on a tag and serializes per ref; a stamped site
    // ships neither. Both are opt-in, and a flag that names neither leaves the
    // tree's current answer alone.
    const boolFlag = (on, off) => (rest.includes(on) ? true : rest.includes(off) ? false : null)
    const knobs = { tagTrigger: boolFlag('--tag-trigger', '--no-tag-trigger'), environments: boolFlag('--environments', '--no-environments') }
    if (!applyPublishers(target, publishers, null, null, pkg, knobs)) {
      console.error('publish declare: FAIL (no release line to declare publishers in - site.config.js `release: { ... }` or release.config.json)')
      process.exit(1)
    }
  } catch (e) {
    console.error(`publish declare: FAIL (${e.message})`)
    process.exit(1)
  }
  console.log(`publish declare: ${target} publishes to ${publishers.join(', ')} (config + lane)`)
    // declare writes the root config and the lane, not the derived surfaces.
    console.log('publish declare: run `coreforge sync` to derive the surfaces from the new config')
  process.exit(0)
}


const positional = []
for (let i = 0; i < rest.length; i++) {
  if (VALUE_FLAGS.has(rest[i])) { i++; continue }
  if (!rest[i].startsWith('--')) positional.push(rest[i])
}
// `--root <dir>` is the documented way to point a verb at another tree, and
// every lib script already honors it; the dispatcher used to resolve `dir`
// from the positional only, so `check --root <tree>` silently checked the cwd.
// A flag with no value is a usage error, not the current directory: `check
// --root` used to run the battery against cwd and exit on whatever it found.
const flagArgs = rest.slice(0, rest.indexOf('--') === -1 ? rest.length : rest.indexOf('--'))
for (const name of ['--root', '--dir']) {
  const at = flagArgs.indexOf(name)
  if (at !== -1 && (!flagArgs[at + 1] || flagArgs[at + 1].startsWith('--'))) {
    console.error(`coreforge ${cmd}: FAIL (${name} needs a value (got nothing))`)
    process.exit(2)
  }
}
const flagValue = (name) => {
  const i = flagArgs.indexOf(name)
  return i !== -1 ? flagArgs[i + 1] : undefined
}
const dir = resolve(flagValue('--root') || positional[0] || flagValue('--dir') || '.')
// A path the tool cannot read is a usage error, not a finding: `check /nope`
// ran the gate battery into an ENOENT stack from inside a gate, and `doctor
// /nope` reported "no site.config.js" as if the tree were merely unstamped.
// Name the path and exit 2 before any verb touches it. `create` is exempt - a
// directory that does not exist yet is exactly what it is asked to make.
{
  const readsTree = ['check', 'sync', 'build', 'doctor'].includes(cmd)
  let shape = null
  if (readsTree) {
    try { shape = statSync(dir) } catch { shape = null }
  }
  if (readsTree && !shape) {
    console.error(`coreforge ${cmd}: FAIL (no such directory: ${dir})`)
    process.exit(2)
  }
  if (readsTree && !shape.isDirectory()) {
    console.error(`coreforge ${cmd}: FAIL (not a directory: ${dir})`)
    process.exit(2)
  }
}
const gate = (rel) => join(PKG_ROOT, 'lib', rel)
// A passthrough verb forwards the raw args to a lib script, run from <cwd>
// (the adopter's root) so the script's own cwd-relative resolution is right.
const passthrough = (rel, args, cwd) =>
  spawnSync(process.execPath, [gate(rel), ...args], { stdio: 'inherit', cwd }).status ?? 1

if (!cmd || cmd === 'help' || cmd === '--help') { console.log(Help); process.exit(0) }
if (cmd === '--version') { console.log(pkg.version); process.exit(0) }

// One refusal, then stop. Every verb that loads the identity at a top level
// reports it in the same shape - `verb: FAIL (code: message)` - so a broken
// site.config.js reads the same whatever the reader ran, and `doctor` stops
// before printing advice ("run `coreforge sync`") that the broken config makes
// impossible (house rule 3).
async function siteRefusal(root, { validate = false } = {}) {
  if (!existsSync(join(root, 'site.config.js'))) return null
  let site
  try {
    site = await loadSiteConfig(root)
  } catch (e) {
    return e && e.message ? e.message : String(e)
  }
  // A config that parses but is incomplete is `check`'s verdict to give: a
  // quarter of the family's trees carry a hand-written identity that only the
  // field a verb reads, and telling `build` that `docs` is required refuses a
  // tree that builds (tests/build-from-tarball pins that shape).
  if (!validate) return null
  const errors = [...validateIdentity(site), ...validateRenderable(site)]
  if (!errors.length) return null
  return `site.config.js is invalid (${errors.length} error(s)) - the site gates cannot run\n  ` + errors.join('\n  ')
}

function printRefusal(verb, refusal) {
  const [first, ...rest] = String(refusal).split('\n')
  console.error(`${verb}: FAIL (${first})`)
  for (const line of rest) console.error(line)
}

// --- release: the changelog half of a cut ---------------------------------
// A release is two halves that cannot share a verb safely: the notes (this) and
// the version surfaces, which the version protocol keeps in one commit by hand.
// So `cut` dates the notes, folds `changelog.d/` into that section, and then
// names what is left rather than guessing at it.
//
// "What is left" is read from the tree, not assumed. The dogfood's ritual (both
// package.json files, the README status line, `npm run template`) is one shape;
// an adopter may refuse a site version outright (mycelium's `check_release.py`
// fails a version in `web/package.json`) or keep no README status line at all.
// Printing the dogfood's list at that tree told a maintainer to red their own
// gate.
//
// A fold also rewrites CHANGELOG.md, so anything generated FROM it is stale the
// moment the cut lands - a release ledger, a live-stats frame, a docs index.
// coreforge cannot know those files, so the tree declares them as
// `release.afterCut` and the cut names them (or runs them with
// `--run-after-cut`).
async function declaredAfterCut(root) {
  const file = join(root, 'site.config.js')
  if (!existsSync(file)) return []
  let site
  try {
    // Read the declaration, not the identity: a config that fails its identity
    // gates is those gates' finding, and a cut that silently dropped the
    // declared steps because of it would be a second, quieter failure.
    site = (await import(pathToFileURL(file).href)).default
  } catch {
    return []
  }
  const steps = site && site.release && site.release.afterCut
  if (!Array.isArray(steps)) return []
  return steps.filter((step) => typeof step === 'string' && step.trim())
}

function releaseRemainder(root, version, { afterCut = [], ran = false } = {}) {
  const readJsonIf = (rel) => {
    const file = join(root, rel)
    if (!existsSync(file)) return null
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return null
    }
  }
  const pkg = readJsonIf('package.json') || {}
  const webPkg = readJsonIf('web/package.json')
  const readmeFile = join(root, 'README.md')
  const readme = existsSync(readmeFile) ? readFileSync(readmeFile, 'utf8') : ''
  const surfaces = ['package.json']
  // A site that keeps one version truth derives the rest: `version` here is a
  // promise to write a second one, so only name it when the file already has it.
  if (webPkg && Object.hasOwn(webPkg, 'version')) surfaces.push('web/package.json')
  const parts = [
    `bump ${surfaces.join(' + ')}${/^Status:/m.test(readme) ? ' and the README status line' : ''}`,
  ]
  if (pkg.scripts && pkg.scripts.template) {
    parts.push('refresh the receipt (npm run template && coreforge update --adopt)')
  } else if (existsSync(join(root, 'MANIFEST.md'))) {
    parts.push('refresh the receipt (coreforge update --adopt)')
  }
  if (afterCut.length) {
    parts.push(`${ran ? 'ran the declared derived data' : 'regenerate the derived data'} (${afterCut.join(', ')})`)
  }
  return `  still to do in one commit: ${parts.join('; ')}, then tag v${version}`
}

async function releaseVerb(rest) {
  const sub = rest[0]
  if (sub !== 'cut') {
    console.error('coreforge release: usage - release cut <version> [dir] [--date YYYY-MM-DD] [--dry-run] [--run-after-cut]')
    return 2
  }
  const args = rest.slice(1)
  const dateAt = args.indexOf('--date')
  if (dateAt !== -1 && (!args[dateAt + 1] || args[dateAt + 1].startsWith('--'))) {
    console.error('coreforge release cut: FAIL (--date needs a YYYY-MM-DD value)')
    return 2
  }
  const date = dateAt === -1 ? new Date().toISOString().slice(0, 10) : args[dateAt + 1]
  const dryRun = args.includes('--dry-run')
  const runAfterCut = args.includes('--run-after-cut')
  // `--root` / `--dir` are accepted by the flag guard, so they have to mean
  // something: read as a positional they worked only when a version came first,
  // and a bare `--root` silently ate the next token as the tree.
  const rootAt = args.findIndex((a) => a === '--root' || a === '--dir')
  if (rootAt !== -1 && (!args[rootAt + 1] || args[rootAt + 1].startsWith('--'))) {
    console.error(`coreforge release cut: FAIL (${args[rootAt]} needs a directory)`)
    return 2
  }
  const positional = args.filter(
    (a, i) => !a.startsWith('--') && (dateAt === -1 || i !== dateAt + 1) && (rootAt === -1 || i !== rootAt + 1),
  )
  const [version, dir] = positional
  if (!version) {
    console.error('coreforge release cut: FAIL (no version) - release cut <version> [dir]')
    return 2
  }
  const root = resolvePath(rootAt === -1 ? dir || '.' : args[rootAt + 1])
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`coreforge release cut: FAIL (not a directory: ${root})`)
    return 2
  }
  try {
    const result = cutChangelog(root, { version, date, dryRun })
    if (result.status === 'already') {
      console.log(`release cut: [${version}] already has a section - nothing written`)
      return 0
    }
    const folded = `${result.count} fragment${result.count === 1 ? '' : 's'}`
    if (dryRun) {
      console.log(`release cut: [${version}] would date ${date} and fold ${folded} (dry run, nothing written)`)
      const lines = result.text.split('\n')
      const heading = lines.findIndex((l) => l.startsWith(`## [${version}]`))
      let end = lines.findIndex((l, i) => i > heading && /^## \[/.test(l))
      if (end === -1) end = lines.length
      console.log(lines.slice(heading, end).join('\n').trimEnd())
      return 0
    }
    console.log(`release cut: [${version}] dated ${date}, folded ${folded}`)
    const afterCut = await declaredAfterCut(root)
    if (runAfterCut && !afterCut.length) {
      console.log('  release.afterCut is empty - nothing to run')
    }
    for (const step of runAfterCut ? afterCut : []) {
      console.log(`  release.afterCut: ${step}`)
      const run = spawnSync(step, { shell: true, cwd: root, stdio: 'inherit' })
      if (run.status !== 0) {
        console.error(`release cut: FAIL (release.afterCut step exited ${run.status ?? 'abnormally'}: ${step})`)
        console.error(`  the fold is on disk; fix the step and re-run it, then tag v${version}`)
        return 1
      }
    }
    console.log(releaseRemainder(root, version, { afterCut, ran: runAfterCut }))
    return 0
  } catch (e) {
    printRefusal('release cut', e.message)
    return 1
  }
}

// --- check: the gates over a tree -----------------------------------------
// Each gate is a child run with --root <dir>; we keep going and report the
// tally so one run names every failure (CI reads the exit code).
//
// The gates are tiered, because a fresh stamp has no dist and a docs-only
// tree has no web. Tier 1 is the floor every stamped site answers; tier 2
// wakes when the surface it reads exists; tier 3 is opt-in behind --all (a
// gate that needs a decision the site has not made yet, or a surface most
// sites never grow). A gate that is skipped says so, so "green" is legible.
async function checkTree(root, opts = {}) {
  const all = !!opts.all
  // The reader typed one verb, so every line this runner prints names that one.
  // `doctor` runs the same battery, and its refusal used to arrive as
  // `check: FAIL (...)` - a verb the reader never typed, from a refusal the
  // doctor path had declined to make itself (coreforge#482).
  const verb = opts.verb || 'check'
  const has = (rel) => existsSync(join(root, rel))
  const siteCfg = join(root, 'site.config.js')
  // A product repo that took the a la carte lane has no site.config.js and never
  // will: asking it for the site's identity gates was four failures about a file
  // it is not supposed to have, and a repo that cannot run `coreforge check` at
  // all cannot put the lane gate in CI. A tree that WAS stamped keeps the
  // question - its receipt is the evidence that it should have an identity, so a
  // vanished site.config.js still reds.
  const needsSite = existsSync(siteCfg) || has('.coreforge/stamp.json')
  // A broken identity answers every gate's question with a stack trace, and the
  // reader fixes thirteen symptoms one run at a time. One refusal, then stop.
  if (needsSite) {
    const refusal = await siteRefusal(root, { validate: true })
    if (refusal) {
      printRefusal(verb, refusal)
      return 1
    }
  }
  const docsOnly = existsSync(siteCfg) && /docsOnly:\s*true/.test(readFileSync(siteCfg, 'utf8'))
  // #464: `web: { mode: 'external' }` is the app that brings its own web half.
  // The shell still grades the identity, the docs lane and the shipped output,
  // but the gates that read the shell's own source - tokens, layout primitives,
  // theme parity - are asking about a tree the app owns and the shell cannot
  // see. One decision here keeps every web leg in step, the same way `docsOff`
  // does for the docs half.
  let externalWeb = false
  let siteCfgData = {}
  if (existsSync(siteCfg)) {
    try {
      siteCfgData = await loadSiteConfig(root)
      externalWeb = siteCfgData?.web?.mode === 'external'
    } catch (e) {
      printRefusal(verb, e && e.message ? e.message : String(e))
      return 1
    }
  }
  const web = has('web/src') && !docsOnly && !externalWeb
  const APPS = webApps(siteCfgData)
  const distTargets = APPS.length ? APPS : [{ name: 'web', dist: webDist(siteCfgData) }]
  const distRel = distTargets[0].dist
  const dist = distTargets.some((app) => has(app.dist))
  // `docs.enabled: false` is the tree saying it ships its own docs rig, so the
  // docs half the shell would grade is not here - and the directory is not the
  // evidence either way, because that is where the adopter's rig lives. One
  // decision here keeps every docs leg in step instead of teaching each gate to
  // ask again, and it retires the workaround of moving docs/ out of the way.
  // Reading the flag is a config read, so a config that does not parse is the
  // tree's own bug: name it here instead of letting the import reach the gate
  // runner as a Node internals stack, which names neither the file nor the fix.
  let docsOff = false
  try {
    docsOff = await docsDisabled(root)
  } catch (e) {
    printRefusal(verb, e && e.message ? e.message : String(e))
    return 1
  }
  const docs = !docsOff && (has('docs/_config.yml') || has('docs/index.md'))

  // [gate, name, tier, when]
  const legs = [
    // The derived surfaces come first: every gate below reads site.config.js or
    // what `sync` renders from it, so a stale tree would be graded against the
    // OLD identity. `check` is the verb CI calls, so it cannot be green on a
    // tree nobody synced - doctor and build probe the same thing, and the
    // stamped lane also runs `sync --check`, but a hand-rolled lane that copied
    // only this verb had no probe at all.
    ['gates/check-sync.mjs', 'sync', 1, () => needsSite],
    ['gates/check-docs-url.cjs', 'docs url', 1, () => existsSync(siteCfg)],
    // The site half of a monorepo: a package that declares docs must ship them.
    ['gates/check-docs-packages.cjs', 'docs packages', 1, () => existsSync(siteCfg) && docs],
    ['gates/check-tokens.cjs', 'tokens', 1, () => web],
    ['gates/check-theme-pack.cjs', 'theme pack', 1, () => existsSync(siteCfg) && !docsOnly && !externalWeb],
    ['gates/check-contrast.cjs', 'contrast', 1, () => existsSync(siteCfg) && !docsOnly && !externalWeb],
    ['gates/check-a11y.cjs', 'a11y', 1, () => web],
    // reads web/src/components/Icon.jsx: a docs-only tree with a stray public
    // asset (a logo) has no React shell to answer, and must not be asked for one.
    ['gates/check-icons.cjs', 'icons', 1, () => web],
    ['gates/check-head.cjs', 'head', 1, () => dist],
    ['gates/check-shipped.cjs', 'shipped', 1, () => dist],
    ['gates/check-performance.cjs', 'performance', 1, () => needsSite],
    // shell-only: the prose-flow law is the shell's own writing discipline, and
    // an adopter's markdown is the adopter's (`coreforge prose` is their verb).
    ['gates/check-prose.cjs', 'prose', 1, () => has('MANIFEST.md')],
    ['gates/check-routes.cjs', 'routes', 2, () => !docsOnly && !externalWeb && has('web/src/pages/routes.jsx')],
    // the nav feeds every page: an internal link with no route is a site-wide
    // 404, and route:check never looked at the links the site writes.
    ['gates/check-nav.cjs', 'nav', 2, () => needsSite],
    // the description window the shipped gate enforces, read at config time so
    // the failure names site.config.js instead of a baked HTML file.
    ['gates/check-meta.cjs', 'meta', 2, () => needsSite],
    ['gates/check-docs-theme.mjs', 'docs theme', 2, () => docs && !docsOnly],
    ['gates/check-docs-frontmatter.cjs', 'docs frontmatter', 2, () => docs],
    // one H1 per page, counted on the PROJECTED page: a package page with none
    // is a fragment the projection completes, and a doubling shipped through
    // twelve passing docs-packages tests (coreforge#437).
    ['gates/check-docs-headings.cjs', 'docs headings', 2, () => docs],
    // A page on both halves lives once, and one half has no template engine:
    // a Liquid token is printed by the landing and evaluated by the docs lane
    // (a fence does not help - Liquid runs before markdown). coreforge#445.
    ['gates/check-shared-pages.cjs', 'shared pages', 2, () => !docsOnly && has('web/src/shared') && docs],
    ['gates/check-docs-links.cjs', 'docs links', 2, () => docs],
    ['gates/check-docs-style.cjs', 'docs style', 2, () => docs],
    // The generated config names a plugin; the Gemfile (the adopter's) must
    // carry its gem, or the lane dies at build time with "cannot load such
    // file" and every gate that avoids Ruby stays green (pipestruct, 2026-12-20).
    ['gates/check-docs-gems.cjs', 'docs gems', 2, () => docs],
    ['gates/check-jekyll-filters.cjs', 'Liquid filters', 2, () => docs],
    ['gates/check-theme-parity.cjs', 'theme parity', 2, () => web && !docsOnly && !docsOff],
    // a manifest and its lock are one claim; `npm ci` refuses the pair when
    // they drift, and only a clean install notices (issue #203). A fleet has a
    // pair at every app root.
    ['gates/check-lock.cjs', 'lock', 2, () => has('package-lock.json') || (APPS.length ? APPS : [{ root: webRoot(siteCfgData) }]).some((app) => app.root && has(`${app.root}/package-lock.json`))],
    ['gates/check-language.cjs', 'language', 2, () => true],
    // The docs half is the condition, not a marker file: `docs/fiction` was
    // never created by anything the shell ships, so the gate was unreachable
    // through `check --all` in every tree including this one (#236).
    ['gates/check-fiction-signatures.cjs', 'fiction signatures', 2, () => docs],
    ['gates/check-forms.cjs', 'forms', 2, () => web],
    ['gates/check-media.cjs', 'media', 2, () => web],
    ['gates/check-overlays.cjs', 'overlays', 2, () => web],
    ['gates/check-feedback.cjs', 'feedback', 2, () => web],
    ['gates/check-tooltip.mjs', 'tooltip', 2, () => web],
    // `check-apps` reads the roster in site.config.js, not the web menu file:
    // an external app can own its menu at another path and still declare apps.
    ['gates/check-apps.mjs', 'apps', 2, () => has('web/src/apps-menu.css') || (Array.isArray(siteCfgData?.apps) && siteCfgData.apps.length > 0)],
    // The island registry is site-owned; a placeholder with no entry silently
    // leaves the fallback visible at runtime, so the source is graded in CI.
    ['gates/check-islands.mjs', 'islands', 2, () => !docsOnly && !externalWeb && has('web/src/AppIslands.jsx')],
    // integrations are optional; once a site declares one, its data-only
    // descriptor and the committed provider lock must agree.
    ['gates/check-integrations.mjs', 'integrations', 2, () => existsSync(siteCfg)],
    // reads the shipped output, so it wakes once there is a build to read.
    // The shell ships three preset packs and an adopter may ship their own; a
    // recipe that does not normalize should fail here, not in the `create` that
    // tries to use it (coreforge#287).
    ['gates/check-presets.cjs', 'presets', 2, () => has('packs')],
    // Tier 3: it reads workflow YAML and package.json scripts, which is most
    // trees but not all of them - a tree that runs its tests from a Makefile
    // would see false reds, so it stays behind --all until a runner it cannot
    // parse shows up twice (coreforge#261).
    ['gates/check-test-reach.cjs', 'test reach', 3, () => true],
    ['gates/check-static-profile.cjs', 'static profile', 2, () => dist],
    ['gates/check-theme-boot.mjs', 'theme boot', 2, () => !docsOnly && !externalWeb && has('web/public/theme-boot.js')],
    // The lane is the tree's, so the gate runs in the tree: it compares the
    // shell's copy with the stamped one only when both exist, and every other
    // rule (shape, uploaders, registries, connectors) is about the tree's own
    // lane. Gating it on templates/adopter skipped it in exactly the trees that
    // cut releases (mycelium carried two lanes and nothing judged either).
    ['gates/check-release-lane.cjs', 'release lane', 2, () => has('.github/workflows/publish.yml')],
    ['gates/check-version-census.cjs', 'version census', 2, () => has('pyproject.toml') || has('Cargo.toml')],
    ['gates/check-mount.cjs', 'mount', 2, () => web],
    ['gates/check-ownership.mjs', 'ownership', 3, () => true],
    ['gates/check-pack.mjs', 'pack', 3, () => has('packs')],
    ['gates/check-profile.cjs', 'profile', 2, () => needsSite],
    ['gates/check-layout.cjs', 'layout', 3, () => has('packs') && !externalWeb],
    ['gates/check-birth-gate.cjs', 'birth-gate', 3, () => has('.coreforge')],
    // The two receipts that live beside the gates, not in lib/gates: a tree whose
    // `uses:` ref floats, or whose prestruct pin drifts, passed `coreforge check`
    // and failed the battery - so an adopter who wired CI to the documented verb
    // got a green check on a tree the battery refuses (#403).
    ['check-action-pins.cjs', 'action pins', 3, () => has('.github')],
    ['check-prestruct-pins.cjs', 'prestruct pins', 3, () => true],
    ['gates/check-manifest-pins.cjs', 'manifest pins', 3, () => true],
    ['gates/check-stamp-receipt.cjs', 'stamp receipt', 3, () => has('.coreforge/stamp.json')],
    ['gates/check-changelog.cjs', 'changelog', 3, () => true],
    ['gates/check-discussion.cjs', 'discussion', 3, () => has('docs/discussions')],
    // Tier 2, not 3: the rebrand law is the one drift nothing else catches (sync
    // grades the generated files, the pins grade the engines, and no other gate
    // reads Nav.jsx for the brand), and a hardcode is silent until rebrand day -
    // months after it landed. `package.json`'s check script already runs it on
    // this tree, so tier 3 graded the dogfood by a law its adopters were exempt
    // from. `!externalWeb` for the same reason the token and theme gates carry
    // it: in that mode `web/src` is the site's own app, and its brand belongs
    // there (the census reads it as a hardcode).
    ['gates/check-brand-census.mjs', 'brand census', 2, () => needsSite && !docsOnly && !externalWeb],
  ]

  const active = legs.filter(([, , tier, when]) => {
    if (tier === 3 && !all) return false
    return when()
  })
  const skipped = legs.length - active.length
  // Fail at cause. Each gate loads the identity itself, so a config that is
  // missing a field makes the first gate that reads it report a symptom
  // (`DOCS URL: FAIL (docs.url is empty)`) and the next report another - the
  // reader fixes thirteen things one run at a time, and the thirteen real
  // errors `sync` prints never appear. One refusal, then the battery.
  if (!needsSite) console.log(`coreforge ${verb}: no site.config.js - the site gates are skipped (a la carte tree: the lane, the audits and the language gate still run)`)
  if (externalWeb) {
    if (APPS.length > 1) {
      const roots = APPS.map((app) => `${app.root || '.'} -> ${app.dist}`).join(', ')
      console.log(`coreforge ${verb}: web.mode is external - the web-source gates are skipped (the site owns its entry, layout and routes; web apps ${roots}); the identity, docs and output gates run against the declared dists`)
    } else {
      console.log(`coreforge ${verb}: web.mode is external - the web-source gates are skipped (the site owns its entry, layout and routes; web root ${webRoot(siteCfgData) || '.'}, dist ${distRel}); the identity, docs and output gates run against ${distRel}`)
    }
  }
  const DIST_GATES = new Set(['gates/check-head.cjs', 'gates/check-shipped.cjs', 'gates/check-performance.cjs', 'gates/check-static-profile.cjs'])
  let failed = 0
  for (const [rel, name] of active) {
    if (DIST_GATES.has(rel) && distTargets.length > 1) {
      for (const target of distTargets) {
        // Performance is a pre-build-safe gate: with no dist it skips. Head,
        // shipped and static-profile only wake when at least one dist exists,
        // so their missing target is a real failure (explicit --dist).
        if (rel === 'gates/check-performance.cjs' && !has(target.dist)) {
          console.log(`coreforge ${verb}: ${name} for ${target.name} (${target.dist}) skipped - no build yet`)
          continue
        }
        console.log(`coreforge ${verb}: ${name} for ${target.name} (${target.dist})`)
        const r = spawnSync(process.execPath, [gate(rel), '--root', root, '--dist', target.dist], { stdio: 'inherit' })
        if (r.status !== 0) { console.error(`coreforge ${verb}: ${name} FAILED for ${target.name}`); failed++ }
      }
      continue
    }
    // Performance stays pre-build-safe: a derived dist that does not exist is
    // not the explicit claim `check-head`/`check-shipped` treat as a failure.
    const performanceNoDist = rel === 'gates/check-performance.cjs' && !dist
    const extra = DIST_GATES.has(rel) && !performanceNoDist ? ['--dist', distRel] : []
    const r = spawnSync(process.execPath, [gate(rel), '--root', root, ...extra], { stdio: 'inherit' })
    if (r.status !== 0) { console.error(`coreforge ${verb}: ${name} FAILED`); failed++ }
  }
  console.log(`coreforge ${verb}: ${active.length} gate(s) ran, ${skipped} skipped${all ? '' : ' (tier 3 behind --all)'}`)
  return failed
}

// --- sync ------------------------------------------------------------------
function syncTree(root, check) {
  const args = [gate('sync.mjs'), '--root', root]
  if (check) args.push('--check')
  return spawnSync(process.execPath, args, { stdio: 'inherit' }).status ?? 1
}

// --- build -----------------------------------------------------------------
// The site's engine runs inside the shell's lifecycle (lib/build.mjs): the
// site's prebuild, then the web build, then its own check/verify when asked.
// A docs-only shell has no web build.
async function buildTree(root, argv = []) {
  const siteCfg = join(root, 'site.config.js')
  const refusal = await siteRefusal(root)
  if (refusal) {
    printRefusal('build', refusal)
    return 1
  }
  if (!existsSync(siteCfg) && existsSync(join(root, '.coreforge', 'stamp.json'))) {
    console.error('build: FAIL (this tree has a coreforge stamp but no site.config.js - restore the identity or re-create the tree)')
    return 1
  }
  const docsOnly = existsSync(siteCfg) && /docsOnly:\s*true/.test(readFileSync(siteCfg, 'utf8'))
  if (docsOnly) { console.log('build: docs-only shell - no web build'); return 0 }
  const site = existsSync(siteCfg) ? await loadSiteConfig(root) : {}
  const webErrors = validateWeb(site)
  if (webErrors.length) {
    console.error(`build: FAIL (site.config.js web config is invalid (${webErrors.length} error(s))):`)
    for (const e of webErrors) console.error('  ' + e)
    return 1
  }
  const apps = webApps(site)
  const webDirs = apps.length
    ? apps.map((app) => ({ label: app.root || '.', dir: join(root, app.root) }))
    : [{ label: webRoot(site) || '.', dir: join(root, webRoot(site)) }]
  for (const webDir of webDirs) {
    if (!existsSync(webDir.dir) || !statSync(webDir.dir).isDirectory()) {
      console.error(`build: FAIL (web root ${JSON.stringify(webDir.label)} does not exist as a directory - name the app's root)`)
      return 1
    }
    if (!existsSync(join(webDir.dir, 'package.json'))) {
      console.error(`build: FAIL (${webDir.dir} has no package.json - is this a stamped site?)`)
      return 1
    }
    if (!existsSync(join(webDir.dir, 'node_modules'))) {
      const inst = spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: webDir.dir, stdio: 'inherit' })
      if (inst.status !== 0) return 1
    }
  }
  const args = [join(SELF, '..', 'lib', 'build.mjs'), '--root', root, ...argv]
  return spawnSync(process.execPath, args, { stdio: 'inherit' }).status ?? 1
}

// --- create ----------------------------------------------------------------

// The profile a stamped tree already declares. A re-run keeps the
// site.config.js it finds (create never clobbers), so this is the profile the
// stamp has to follow - stamping the default landing plan into a docs-only tree
// added a web half its own config said it did not have, and `check` skips the
// web gates on `docsOnly: true`, so nothing graded the contradiction.
function stampedSite(root) {
  const cfg = join(root, 'site.config.js')
  if (!existsSync(cfg) || !existsSync(join(root, '.coreforge', 'stamp.json'))) return null
  const text = readFileSync(cfg, 'utf8')
  const m = /^\s*profile:\s*'([^']+)'/m.exec(text)
  const docsOnly = /docsOnly:\s*true/.test(text)
  return { profile: m ? m[1] : docsOnly ? 'docs' : 'landing', docsOnly }
}

function readAnswers(root) {
  const flags = {}
  for (let i = 0; i < rest.length; i++) {
    const key = CREATE_FLAGS[rest[i]]
    if (!key) continue
    if (key === 'docsOnly') flags.docsOnly = true
    else flags[key] = rest[++i]
  }
  // Every answer lands in a one-line config/YAML/JSON value and most of them in
  // a title, so a padded value ("  Name  ") carries its spaces into all of them.
  // Trimmed on BOTH paths: the flag-only create is the common one.
  const normalize = (answers) => {
    for (const [k, v] of Object.entries(answers)) {
      if (typeof v === 'string') answers[k] = v.trim()
    }
    return answers
  }
  const answersFile = join(root, 'site.json')
  if (!existsSync(answersFile)) return normalize({ file: null, ...flags })
  let parsed
  try {
    parsed = JSON.parse(readFileSync(answersFile, 'utf8'))
  } catch (e) {
    const err = new Error(`${answersFile} is not valid JSON (${e.message})`)
    err.answersFile = true
    throw err
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error(`${answersFile} must hold one JSON object of answers, got ${Array.isArray(parsed) ? 'an array' : JSON.stringify(parsed)}`)
    err.answersFile = true
    throw err
  }
  // The fill reads these as strings (name.slice, url parsing); a number reached
  // scaffold.mjs and threw a TypeError from inside the fill.
  const notStrings = ['name', 'url', 'repo'].filter((k) => parsed[k] !== undefined && typeof parsed[k] !== 'string')
  if (notStrings.length) {
    const err = new Error(`${answersFile}: ${notStrings.map((k) => `${k} must be a string, got ${typeof parsed[k]}`).join('; ')}`)
    err.answersFile = true
    throw err
  }
  return normalize({ file: answersFile, ...parsed, ...flags })
}

async function create(root) {
  if (!existsSync(TEMPLATE)) {
    console.error(`coreforge create: the site template is missing (${TEMPLATE}) - a broken install`)
    return 1
  }
  // Two ways the destination is wrong, both refused before anything is read or
  // written: a path that is a file (mkdirSync threw EEXIST with a raw stack
  // trace) and a directory that already is a site (create never clobbers, so it
  // kept the foreign config and then failed inside sync, naming a field of a
  // config the caller did not just write).
  // `--template` is parsed for `update` (which stamps from a template dir); it
  // was accepted and silently ignored here, so a caller who pointed at their own
  // tree got the shell's 97 files instead.
  if (flagValue('--template')) {
    console.error('coreforge create: FAIL (--template is an update flag - create stamps from the shell\'s own templates/site)')
    console.error('  to start from a tree you already have, run `coreforge update <dir> --adopt`')
    return 1
  }
  // Two destinations is not a choice to guess: `--root` won silently and the
  // positional path was never written.
  const otherTarget = flagValue('--root') || flagValue('--dir')
  if (otherTarget && positional[0] && resolve(otherTarget) !== resolve(positional[0])) {
    console.error(`coreforge create: FAIL (two destinations: ${positional[0]} and ${otherTarget})`)
    console.error('  pass one - `create <dir>` or `create --root <dir>`')
    return 1
  }
  if (existsSync(root) && !statSync(root).isDirectory()) {
    console.error(`coreforge create: FAIL (${root} is a file, not a directory)`)
    return 1
  }
  // Re-running create over a tree THIS tool stamped is the documented idempotent
  // path (it skips every file it did not write). A config with no stamp is
  // someone else's site: create would keep it, then fail inside sync naming a
  // field the caller never wrote.
  if (existsSync(join(root, 'site.config.js')) && !existsSync(join(root, '.coreforge', 'stamp.json'))) {
    console.error(`coreforge create: FAIL (${root} already has a site.config.js - it is a site)`)
    console.error('  to bring it up to date: coreforge update --check, then coreforge update')
    return 1
  }
  let answers
  try {
    answers = readAnswers(root)
  } catch (e) {
    if (!e.answersFile) throw e
    console.error(`coreforge create: FAIL (${e.message})`)
    return 1
  }
  // A preset is a pack that names a recipe over the frame (coreforge#287). It is
  // expanded BEFORE the identity is built, so a pack that names a switch the
  // frame does not carry refuses before a file is written, and an explicit flag
  // still wins over the recipe it would otherwise fill.
  let presetFrame = null
  let presetApplied = []
  if (answers.preset) {
    const roots = [PKG_ROOT, TEMPLATE]
    const hit = resolvePreset(answers.preset, roots)
    if (!hit.file) {
      const moved = renamedTo(PKG_ROOT, answers.preset) || renamedTo(TEMPLATE, answers.preset)
      // BACKSTRUCT: content-alias - `--preset content` is not a type any more: it
      // fails here, and the lines below name the pack it looked for or where it went.
      console.error(`coreforge create: FAIL (preset "${answers.preset}" does not resolve)`)
      console.error(`  looked in:\n${hit.looked.map((p) => `    ${p}`).join('\n')}`)
      for (const dir of hit.bare) console.error(`    ${dir} exists but has no preset.mjs (a preset pack names its recipe there)`)
      if (moved) console.error(`  it was renamed "${moved}" - pass --preset ${moved}`)
      return 1
    }
    try {
      const mod = await import(pathToFileURL(hit.file).href)
      presetFrame = normalizePreset(mod.default, `preset pack "${answers.preset}" (${hit.file})`)
    } catch (e) {
      if (e && e.code === 'coreforge_preset') {
        console.error(`coreforge create: FAIL (${e.message})`)
      } else {
        console.error(`coreforge create: FAIL (preset pack "${answers.preset}" did not load: ${e.message})`)
      }
      return 1
    }
    presetApplied = applyPreset(presetFrame, answers)
  }

  const missing = ['name', 'url', 'repo'].filter((k) => !answers[k])
  if (missing.length) {
    console.error(`coreforge create: missing ${missing.join(', ')} - pass --name/--url/--repo (or a site.json in the target)`)
    console.error('  (the interactive prompt lands in a later pass; the answers file is the scriptable contract today)')
    return 1
  }
  // `--repo` takes owner/name as happily as a URL, and everything downstream
  // renders it as a link (header, JSON-LD, the docs edit_url). A slug must be
  // completed once, here - otherwise a relative href bakes into every page and
  // poststruct reports it as a broken internal link.
  const rawRepo = String(answers.repo).trim().replace(/\.git$/, '').replace(/\/+$/, '')
  if (/^[\w.-]+\/[\w.-]+$/.test(rawRepo)) answers.repo = `https://github.com/${rawRepo}`

  // A re-stamp follows the identity it finds, profile included. A caller who
  // names a different profile is asking for a half the config refuses, so that
  // is a refusal before a file is written rather than a tree that contradicts
  // itself (2026-12-19).
  const stamped = stampedSite(root)
  if (stamped) {
    if (answers.profile && answers.profile !== stamped.profile) {
      console.error(
        `coreforge create: FAIL (--profile ${answers.profile} disagrees with this tree's own profile, ${stamped.profile})`,
      )
      console.error('  site.config.js is never clobbered, so the stamp would carry a half its own config says it does not have')
      console.error('  refresh the shell half with `coreforge update`, or delete site.config.js to stamp fresh')
      return 1
    }
    answers.profile = stamped.profile
    if (stamped.docsOnly) answers.docsOnly = true
  }

  const site = siteFromAnswers(answers, pkg.version)

  // Validate the identity BEFORE writing anything: a bad docs.host (missing
  // scheme) would bake a scheme-less URL into the derived surfaces and only
  // fail at docs deploy. Refuse the answers, leave no tree.
  // validateAnswers rides along: it holds the rule sync refuses a config for, so
  // an answer set sync will not render (a name with a line break) no longer
  // stamps 96 files and dies in the derived-surface pass, leaving a tree whose
  // own doctor fails.
  const identityErrors = [
    // Answers are not an identity yet (no name, and their own rules), so the
    // contract's url/docs subset is what applies here.
    ...validateMount({
      url: site.url,
      docs: { host: site.docsHost, url: site.docsUrl, baseurl: site.docsBaseurl },
    }),
    ...validateAnswers(site),
  ]
  if (identityErrors.length) {
    console.error(`create: FAIL (the answers are not a valid identity - ${identityErrors.length} error(s)):`)
    for (const e of identityErrors) console.error('  ' + e)
    return 1
  }

  // The three site-owned choices are validated BEFORE a file is written, the
  // way the identity is: a pack name that resolves to nothing would otherwise
  // produce a site whose battery refuses on the first `npm run check`.
  const themeName = answers.theme || 'default'
  // The site-owned theme lives in the template the stamp copies, not at the
  // package root: `check:pack` keeps `web/` out of the tarball, so a resolver
  // rooted only at PKG_ROOT finds the theme in a checkout and never from npm.
  // Package root first (a checkout), then the template (the tarball).
  const pack = resolveThemePack(PKG_ROOT, themeName) || resolveThemePack(TEMPLATE, themeName)
  const layoutKit = answers.layout || 'default'
  const kitDir = layoutKit === 'default' ? null : join(PKG_ROOT, 'packs', 'public', layoutKit)
  const choiceErrors = []
  if (!pack) {
    const looked = [...packSearchPaths(PKG_ROOT, themeName), ...packSearchPaths(TEMPLATE, themeName)]
    // A rename is a break, not an alias: the old name fails and says where the
    // pack went (packstruct#150). Resolving it silently would leave the old
    // name in the tree, written by the next `create`.
    const moved = renamedTo(PKG_ROOT, themeName) || renamedTo(TEMPLATE, themeName)
    const hint = moved ? `\n  it was renamed "${moved}" - pass --theme ${moved}` : ''
    choiceErrors.push(`theme "${themeName}" does not resolve. Looked in:\n${looked.map((p) => `    ${p}`).join('\n')}${hint}`)
  } else if (pack.problems.length) {
    choiceErrors.push(...pack.problems.map((p) => `theme "${themeName}": ${p}`))
  } else if (pack.kind === 'npm') {
    choiceErrors.push(`theme "${themeName}" resolves from node_modules; create vendors a pack the site owns - copy it into packs/public/themes/ first`)
  }
  if (kitDir && !existsSync(join(kitDir, 'layout.jsx'))) {
    choiceErrors.push(`layout "${layoutKit}" does not resolve: packs/public/${layoutKit}/layout.jsx is not there (a layout kit is a pack)`)
  }

  // The profile is a contract over routes and docs, so it is checked against
  // the route set the template actually ships. A profile whose contract the
  // template cannot satisfy refuses now, with the gate's own reasons, instead
  // of shipping a site that fails profile:check.
  const profileName = answers.profile || 'landing'
  const templateCfg = readFileSync(join(TEMPLATE, 'site.config.js'), 'utf8')
  const templateRoutes = [...templateCfg.matchAll(/path:\s*'([^']+)'/g)].map((m) => ({ path: m[1] }))
  if (presetFrame && presetFrame.routes) {
    const shipped = new Set(templateRoutes.map((r) => r.path))
    const absent = presetFrame.routes.filter((r) => !shipped.has(r))
    if (absent.length) {
      choiceErrors.push(
        `preset "${answers.preset}" requires route${absent.length > 1 ? 's' : ''} ${absent.join(', ')} - the stamped template ships ${[...shipped].join(', ')}`,
      )
    }
  }
  const profileCheck = checkProfile({ profile: profileName, routes: templateRoutes, docsOnly: Boolean(site.docsOnly) })
  if (!profileCheck.ok) {
    // checkProfile's own message already names the known profiles.
    choiceErrors.push(
      ...profileCheck.problems.map((p) =>
        // the stamp always ships the docs half; say so instead of naming a
        // config field the caller has no flag for.
        p.includes('docs.enabled: false')
          ? `profile "${profileName}": ${p} (the stamped template ships the docs half - use landing, content, docs, or static)`
          : `profile "${profileName}": ${p}`,
      ),
    )
  }
  // A one-character name leaves `Terms | X` at 9 characters, under the
  // 10-character floor the shipped gate enforces with a zero-warning budget, so
  // the stamped tree fails its own `npm run build`. The home title carries the
  // tagline when the name is short (scaffold), but the per-page titles cannot.
  if (String(site.name).trim().length < 2) {
    choiceErrors.push(
      `name "${site.name}" is one character - the page titles ("Terms | ${site.name}") fall under the 10-character floor the shipped gate enforces; pass a name of at least 2 characters`,
    )
  }
  // The publisher set is a choice like the theme: an uncurated registry used to
  // fail AFTER every file was written, leaving a tree with no receipt, no sync,
  // and a doctor that fails - a refused create must leave nothing behind.
  let publishers = null
  if (site.publishers) {
    try {
      publishers = normalizePublishers(site.publishers.join(','))
    } catch (e) {
      choiceErrors.push(e.message)
    }
  } else if (rest.includes('--publishes')) {
    // `--publishes ''` is a flag that names nothing: stamping a private tree with
    // no lane is not what the caller asked for, it is what a typo looks like.
    choiceErrors.push('no publishers - pass at least one (npm, pypi, crates, docker), or drop --publishes to stamp without a lane')
  }
  // The declaration is what the lane is rendered from, so the stamp carries the
  // set it was made with - `[]` when the caller asked for no lane at all. It is
  // a copy: `site.publishers` is the raw answer, and the "npm is declared first"
  // line reads it to tell a caller's ordering from the renderer's.
  const stampSite = { ...site, publishers: publishers || [], themePack: themeName }
  // A publisher's job reads a file at cut time (pypi -> pyproject.toml, crates
  // -> Cargo.toml), and a qualified publisher ships its own job fragment. The
  // template stamps none of them, so declaring one produced a tree that refused
  // its own release-lane gate on the first check - or, for `pypi:native`, a raw
  // stack halfway through the stamp, with 97 files already written. Refuse
  // before a file is written, naming the file that has to exist first.
  if (publishers) {
    // The list of manifests lives with the renderer, which is what refuses a
    // declaration at write time too: a hand-kept copy here went stale the day
    // docker was added, and `--publishes docker` stamped a tree its own
    // release-lane gate refused (no Dockerfile, and nothing in the stamp writes
    // one).
    const shipsInStamp = (manifest) => existsSync(join(TEMPLATE, manifest)) || existsSync(join(ADOPTER, manifest))
    for (const { publisher, manifest } of missingManifests(root, publishers)) {
      if (shipsInStamp(manifest)) continue
      choiceErrors.push(
        `${publisher} is declared, but nothing in this stamp writes a ${manifest} - the ${publisher} job reads it at cut time, so the tree would fail its own release-lane gate. Write the ${manifest} first, then run \`coreforge publish declare\` to render the lane from site.config.js`,
      )
    }
    for (const entry of publishers) {
      const [pubId, pubDist] = String(entry).split(':')
      if (!pubDist) continue
      const fragment = join('lib', 'publish', 'lane', 'jobs', `${pubId}.${String(pubDist).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.adopter.yml`)
      if (!existsSync(join(root, fragment))) {
        choiceErrors.push(
          `${entry} builds its own artifacts, so it needs its own job fragment (${fragment}) - the shell cannot ship one. Write the fragment first, then run \`coreforge publish declare\``,
        )
      }
    }
  }
  if (choiceErrors.length) {
    console.error(`create: FAIL (the site choices do not resolve - ${choiceErrors.length} error(s)):`)
    for (const e of choiceErrors) console.error('  ' + e)
    return 1
  }
  // npm is the gate's home (the tag == version check lives in that job), so the
  // lane always declares it first. That widening is stated rather than silent:
  // `--publishes pypi` used to stamp npm publishing the caller never asked for.
  if (publishers && !site.publishers.some((p) => String(p).split(':')[0] === 'npm')) {
    console.log(
      `create: publishers - npm is declared first in every lane (the tag gate lives in that job); ${publishers
        .slice(1)
        .join(', ')} rides behind it`,
    )
  }

  // A docs-only site keeps exactly one file from web/: the apps-menu sheet the
  // docs include links. Everything else in web/ is the app surface it does not
  // ship.
  // A docs-only site has no web build, but the shared pages are content, not a
  // build surface: the docs half projects them, so they must land with the tree.
  // A release lane is a promise to cut; a tree with no publishers makes none, and
  // `publish declare` adds the lane when it does (the lane is a generated file,
  // so `update` never writes one back into a tree that opted out).
  const rels = templateFiles(TEMPLATE, ADOPTER)
    .filter((rel) => shipsWeb(rel, site.docsOnly))
    .filter((rel) => publishers || rel !== '.github/workflows/publish.yml')
  const created = []
  const skipped = []
  const stampFiles = {}
  for (const rel of rels) {
    const src = templateSource(rel, TEMPLATE, ADOPTER)
    const dest = join(root, rel)
    if (existsSync(dest)) { skipped.push(rel); continue }
    mkdirSync(dirname(dest), { recursive: true })
    const raw = readFileSync(src)
    const out = isBinary(rel) ? raw : Buffer.from(fill(raw.toString('utf8'), stampSite, rel))
    writeFileSync(dest, out)
    stampFiles[rel] = sha256(out)
    created.push(rel)
  }

  // The template ships `private: true` because a website is not an npm library,
  // and the lane refuses a private package at the cut (npm's EPRIVATE). A stamp
  // that asked for publishers asked to publish, so it gets a cut-ready manifest;
  // the default stamp keeps the flag (every stamp carries the lane) and is told
  // where the release runbook removes it, instead of discovering it at the cut.
  if (created.includes('package.json')) {
    const rootPkg = join(root, 'package.json')
    const pkg = JSON.parse(readFileSync(rootPkg, 'utf8'))
    const publishes = (Array.isArray(site.publishers) ? site.publishers : []).some(
      (p) => String(p).split(':')[0] === 'npm',
    )
    if (publishes && pkg.private === true) {
      pkg.private = false
      writeFileSync(rootPkg, JSON.stringify(pkg, null, 2) + '\n')
    }
  }

  // A tree that already exists can be commonjs at the root (its own tool half
  // is CJS - eyestruct's shape). `create` never clobbers that package.json, so
  // the identity file has to match the tree it lands in or nothing can load it
  // (coreforge#218). Only a config we wrote is ours to shape.
  if (created.includes('site.config.js')) {
    const rootPkg = join(root, 'package.json')
    if (existsSync(rootPkg) && /"type"\s*:\s*"commonjs"/.test(readFileSync(rootPkg, 'utf8'))) {
      const dest = join(root, 'site.config.js')
      const src = readFileSync(dest, 'utf8')
      if (src.includes('export default {')) {
        const cjs = src.replace('export default {', 'module.exports = {')
        writeFileSync(dest, cjs)
        stampFiles['site.config.js'] = sha256(Buffer.from(cjs))
      }
    }
  }

  // Vendor the chosen pack and kit into the site's own slot. A stamped site
  // owns its visual layer: a retune is a local edit, a rollback is a name
  // change, and `update` never touches it (the pack is not a shell file).
  const copyTree = (from, to, rel = '', out = []) => {
    for (const e of readdirSync(from, { withFileTypes: true })) {
      const src = join(from, e.name)
      const dst = join(to, e.name)
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) { copyTree(src, dst, r, out); continue }
      if (existsSync(dst)) continue
      mkdirSync(to, { recursive: true })
      copyFileSync(src, dst)
      out.push(r)
    }
    return out
  }
  const vendored = []
  if (pack.kind === 'pack') {
    const into = join(root, 'packs', 'public', themeName)
    const files = copyTree(pack.dir, into)
    vendored.push(`packs/public/${themeName}/ (${files.length} file(s))`)
  }
  // A pack may be both the theme and the layout kit; copying it twice into the
  // same directory would write every file again for no gain.
  if (kitDir && kitDir !== pack.dir) {
    const into = join(root, 'packs', 'public', layoutKit)
    const files = copyTree(kitDir, into)
    vendored.push(`packs/public/${layoutKit}/ (${files.length} file(s))`)
  }
  for (const v of vendored) console.log(`create: vendored ${v}`)

  // Placeholder residue: a token that survived the fill (the answer set missed
  // a form) would ship a broken site. Refuse at cause, named.
  const residue = []
  for (const rel of created) {
    if (isBinary(rel)) continue
    const m = readFileSync(join(root, rel), 'utf8').match(/__[A-Z][A-Z_]*__/)
    if (m) residue.push(`${rel}: unfilled placeholder ${m[0]}`)
  }
  if (publishers) {
    let applied
    try {
      applied = applyPublishers(root, publishers, site.refuseZero === true, (t) => fill(t, stampSite), site.cratesPackage || null)
    } catch (e) {
      // The renderer names the missing fragment or lane step; a raw stack here
      // used to land after every file was written.
      console.error(`create: FAIL (the lane could not be rendered - ${e.message})`)
      return 1
    }
    if (!applied) {
      console.error('create: FAIL (site.config.js has no release line to declare publishers in - the template moved)')
      return 1
    }
    console.log(`create: publishing to ${publishers.join(', ')} (site.config.js + the lane)`)
  }

  if (!publishers) {
    console.log(
      'create: no release lane (no publishers declared) - `coreforge publish declare --publishes npm,pypi,crates,docker` renders one when you want to cut',
    )
  }
  console.log(`create: wrote ${created.length} file(s) into ${root}/`)
  if (residue.length) {
    console.error('create: FAIL (placeholder residue - the answer set is incomplete)')
    for (const r of residue) console.error('  ' + r)
    return 1
  }

  // Generate the derived surfaces now, so a fresh stamp is doctor-clean rather
  // than failing on the stale-derived check. `sync` is idempotent and derives
  // only from site.config.js, so this is safe even when create skipped files.
  const synced = syncTree(root, false)
  if (synced !== 0) {
    console.error('create: FAIL (sync of the derived surfaces failed - see above)')
    return 1
  }

  // The receipt is the update base. A partial create (existing files skipped)
  // has no single base, so it does not write one; `update --adopt` can.
  if (skipped.length === 0) {
    // The template walk records what it wrote, but sync and `publish declare`
    // rewrite their own surfaces after it - so those rows name the bytes on
    // disk, the same value `update` records. Recording the pre-sync render made
    // the first update rewrite the receipt of a tree it called "up to date".
    for (const rel of Object.keys(stampFiles)) {
      if (ownership(rel) !== 'generated') continue
      const p = join(root, rel)
      if (existsSync(p)) stampFiles[rel] = hashFor(rel, readFileSync(p))
      else delete stampFiles[rel]
    }
    writeStamp(root, { coreforge: pkg.version, files: stampFiles })
  } else if (existsSync(join(root, '.coreforge', 'stamp.json'))) {
    // A re-create over a stamped tree: the receipt this run does not write is
    // already on disk, and `--adopt` would re-record it - so the block below
    // (which exists for a FIRST stamp into an existing repo) would be bad advice.
    console.log(`create: skipped ${skipped.length} existing file(s) (never clobber); the receipt is already in place - \`coreforge update --check\` is the next step`)
  } else {
    // A real repo already has files, so `create` skips them and writes no
    // receipt - and the next `update` then refuses a tree stamped minutes ago
    // (#302). The skip used to be one line mid-log; the base it leaves missing
    // is named here, where it bites, with the command that restores it.
    const named = skipped.slice(0, 8)
    const rest = skipped.length - named.length
    console.log(`create: NO RECEIPT (${skipped.length} existing file(s) were skipped - create never clobbers)`)
    console.log(`  skipped: ${named.join(', ')}${rest ? `, ... (${rest} more)` : ''}`)
    console.log('  the receipt records the bytes this shell wrote; with files skipped there is no single base, so none was written')
    console.log("  `update` needs that base to tell the shell's files from yours - record the tree as it stands now:")
    console.log('    coreforge update --adopt')
  }
  if (presetApplied.length) console.log(`preset: ${answers.preset} - ${presetApplied.join(', ')}`)
  // The two lanes and the site-owned seams are the first things a real new
  // project needs and the last things anything tells it (#302 items 2 and 5):
  // the landing went live while the docs page 404'd, and nothing named
  // `nav.js` as the place the landing's own links go.
  if (site.docsOnly) {
    console.log('create: where a page goes (docs lane)')
    console.log('  docs     docs/<name>.md (permalink, layout, title, description)   -> docs/ (Jekyll via docs-deploy.yml)')
    console.log('  shared   web/src/shared/<name>.md renders in the docs half; `coreforge sync` writes docs/<name>.md')
  } else {
    console.log('create: where a page goes (two lanes, two deploy targets)')
    console.log('  landing  web/src/pages/<Name>.jsx + a route in web/src/pages/routes.jsx  -> web/ (prestruct; any static host)')
    console.log('  docs     docs/<name>.md (permalink, layout, title, description)          -> docs/ (Jekyll via docs-deploy.yml)')
    console.log('  shared   web/src/shared/<name>.md renders on both; `coreforge sync` writes docs/<name>.md')
    console.log('create: the seams you own (update never rewrites them)')
    console.log('  web/src/pages/nav.js      the landing\'s own nav extras + drawer sections')
    console.log('  web/src/pages/routes.jsx  one { path, element } per page')
    console.log('  web/src/pages.css         site CSS, imported after the shell\'s')
  }
  console.log('create: next - npm install, then `coreforge doctor`; later, `coreforge update --check`')
  return 0
}

// --- doctor ----------------------------------------------------------------
async function doctor(root, opts = {}) {
  const findings = []
  if (!existsSync(join(root, 'site.config.js'))) {
    findings.push('no site.config.js - not a stamped site (run `coreforge create`)')
  } else {
    // `validate: true`, unlike `build`: the flag exists because a verb that
    // reads one field must not be refused for the others, and `doctor` reads
    // every one of them. Without it an invalid identity fell through to the
    // gate runner, which refused in `check`'s name and left doctor printing
    // advice the broken config makes impossible ("run `coreforge sync`") -
    // one refusal, named for the verb the reader typed (coreforge#482).
    const refusal = await siteRefusal(root, { validate: true })
    if (refusal) {
      printRefusal('doctor', refusal)
      return 1
    }
  }
  // Placeholder residue anywhere in the shipped tree (the FORGE-TODO law).
  const residueRe = /__(?!FUNCTION__|FILE__|LINE__|DIR__|CLASS__|METHOD__|NAMESPACE__|TRAIT__|COMPILER_HALT_OFFSET__)[A-Z][A-Z_]*__|FORGE-TODO|YOUR-NAME|YOURNAME/
  for (const rel of SURFACES) {
    const p = join(root, rel)
    if (!existsSync(p)) continue
    const m = readFileSync(p, 'utf8').match(residueRe)
    if (m) findings.push(`${rel}: placeholder residue "${m[0]}" - generated green is never shipped`)
  }
  const sc = spawnSync(process.execPath, [gate('sync.mjs'), '--root', root, '--check'], { encoding: 'utf8' })
  if (sc.status !== 0) findings.push('derived surfaces are stale - run `coreforge sync`')
  // The full battery, not the tier-1/2 slice: doctor is the verb that answers
  // "is this tree actually OK", and a docs-only stamp used to pass it while
  // failing its own `check --all` on a layout kit the profile never ships.
  const failed = await checkTree(root, { all: true, verb: 'doctor' })
  if (failed) findings.push(`${failed} gate(s) failed`)

  // A receipt that cannot be read is a finding: every UPDATE line below reads
  // it, and the bare parse used to throw a stack out of doctor instead.
  let stamp = null
  let stampError = ''
  try {
    stamp = readStamp(root)
  } catch (e) {
    stampError = e.message
    findings.push(`the stamp receipt is unreadable (${e.message})`)
  }
  // `docs.url` is a claim about where the docs are served, and every gate
  // reads it for consistency only - a host that answers nothing passes all of
  // them (backstruct#322: a stamped site shipped a 404 docs link with the
  // whole battery green). The probe is opt-in, because this family keeps the
  // network out of a battery by default, and it lives in doctor because doctor
  // is the verb that answers "is this tree actually OK".
  if (opts.resolve) {
    let probeUrl = ''
    try {
      const site = await loadSiteConfig(root)
      probeUrl = site && site.docs && site.docs.enabled !== false ? String(site.docs.url || '') : ''
      if (!probeUrl) {
        console.log('DOCS RESOLVE: skipped (the identity declares no docs.url)')
      } else {
        const res = await fetch(probeUrl, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(15000) })
        if (res.status >= 400) findings.push(`docs.url ${probeUrl} answered ${res.status} - the docs lane must serve this path`)
        else console.log(`DOCS RESOLVE: PASS (${res.status} ${probeUrl})`)
      }
    } catch (e) {
      const why = (e && e.cause && e.cause.code) || (e && e.message) || 'unknown'
      findings.push(`docs.url ${probeUrl || '(unreadable)'} did not resolve (${why})`)
    }
  }

  for (const msg of findings) console.log(`FAIL ${msg}`)
  if (!stamp && !stampError) console.log('UPDATE: no .coreforge/stamp.json - run `coreforge update --adopt` once')
  else if (stamp && stamp.coreforge !== pkg.version) console.log(`UPDATE: coreforge ${pkg.version} is installed, the site was stamped with ${stamp.coreforge} - run \`coreforge update\``)
  // The lane is rendered, and a pin bump re-renders it - so an `update` that
  // moved the pin leaves a lane the new renderer would not produce, and nothing
  // else in the battery compares the two. Say it here, where UPDATE is already
  // the line the reader is looking at.
  // A tree that declares no publishers ships no lane on purpose, and that is a
  // decision to report, not a render failure.
  let wantsLane = true
  try {
    wantsLane = declaresPublishers(root)
  } catch {
    // An unreadable declaration is the gates' finding to report, not this line's.
  }
  if (!wantsLane) {
    console.log('LANE: none (no publishers declared) - `coreforge publish declare --publishes npm` renders one')
  } else {
    try {
      const want = renderPublish.laneFor(root)
      if (want) {
        const laneFile = join(root, '.github', 'workflows', 'publish.yml')
        const have = existsSync(laneFile) ? readFileSync(laneFile, 'utf8').replace(/\r\n/g, '\n') : ''
        if (have !== want) {
          console.log('LANE: the publish lane is not the lane this coreforge renders - run `coreforge publish declare` (then `coreforge sync`)')
        }
      }
    } catch (e) {
      console.log(`LANE: could not render this tree's lane (${e.message})`)
    }
  }
  const updatesDir = join(root, '.coreforge', 'updates')
  if (existsSync(updatesDir)) {
    const ups = []
    const walkUpdates = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name)
        if (e.isDirectory()) walkUpdates(p)
        // The dir's own .gitignore is the self-ignore marker update writes, not
        // a staged conflict: naming it told the reader to merge or delete it,
        // and deleting it puts every staged file back in `git status`.
        else if (!(d === updatesDir && e.name === '.gitignore')) ups.push(relative(root, p))
      }
    }
    walkUpdates(updatesDir)
    if (ups.length) {
      const more = ups.length > 5 ? ` (+${ups.length - 5} more)` : ''
      console.log(`UPDATE: ${ups.length} conflict file(s) in .coreforge/updates - merge or delete them: ${ups.slice(0, 5).join(', ')}${more}`)
    }
  }
  console.log(`doctor: ${findings.length} fail(s) - ${findings.length ? 'FAIL' : 'PASS'}`)
  return findings.length ? 1 : 0
}

// --- dispatch --------------------------------------------------------------
let code = 0
if (cmd === 'check') code = (await checkTree(dir, { all: rest.includes('--all') })) ? 1 : 0
else if (cmd === 'sync') code = syncTree(dir, rest.includes('--check'))
else if (cmd === 'build') code = await buildTree(dir, rest)
else if (cmd === 'update') code = passthrough('update.mjs', rest, process.cwd())
else if (cmd === 'create') code = await create(dir)
else if (cmd === 'doctor') code = await doctor(dir, { resolve: rest.includes('--resolve') })
else if (cmd === 'verify-release') code = passthrough('verify-release.cjs', rest, process.cwd())
else if (cmd === 'release') code = await releaseVerb(rest)
else if (cmd === 'release-notes') code = passthrough('release-notes.cjs', rest, process.cwd())
else if (cmd === 'lint-packs') code = passthrough('lint-packs.cjs', rest, process.cwd())
else if (cmd === 'prose') code = passthrough('unwrap-prose.cjs', rest, process.cwd())
else if (cmd === 'blocks') code = passthrough('blocks.mjs', rest, process.cwd())
else { console.error(`coreforge: unknown verb "${cmd}"\n`); console.log(Help); code = 2 }
process.exit(code)
