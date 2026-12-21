'use strict'
// verify-release - the post-publish trust ladder (the gap the 1.0.0 cut
// personally proved: publish CAN go green while the registry result is
// wrong, because nothing asserted the tarball between proof-of-publish
// and proof-of-work). This script is the reusable core; publish.yml's
// verify job runs it two ways on every cut:
//
//   --npm                 registry ladder: dist-tags.latest == this tree's
//                         package version, the published sha512 matches the
//                         metadata integrity, provenance attestations are
//                         present, then the FULL pack ladder below on the
//                         tarball that is actually served.
//   --gh --tag v1.2.3     release ladder: the GH release object exists for
//                         the tag, its target commit == `git rev-parse
//                         TAG^{commit}`, and the source tarball's file
//                         list diffs clean against `git archive` of that
//                         commit (zero drift).
//   --asset <name>        with --gh: assert the release carries an asset
//                         named <name> whose sha512 equals the registry's
//                         own integrity metadata for this version - the GH
//                         release and the npm artifact are the SAME bytes,
//                         so a consumer gets one artifact either way. Opt-in
//                         (a repo that attaches no tarball passes no flag
//                         and sees zero behavior change); a repo whose
//                         release carries the tarball passes it and makes
//                         the identity a hard requirement.
//
// The battery leg (tests/release-verify.test.js) runs the same script over
// `npm pack` output - THE PACK LADDER EVERY PUSH, offline-first:
//
//   verify-release --pack <tgz>            (the contents ladder, below)
//
// The pack ladder (audience: the runtime tar, not the source tar):
//   1. LIST: tar -tzf; every entry minus its package/ prefix.
//   2. FORBIDDEN scan: the family-default prefixes (below) plus any
//      --forbidden additions - source maps and .env* never ship. Named
//      refusal.
//   3. EXPECTED SET: a REAL `npm pack` of the caller's tree, listed by the
//      same tarList as the served tarball, is the same-algorithm authority
//      for what publish would include - the served set must equal it EXACTLY
//      (no stragglers, no omissions). We do NOT parse `--dry-run --json`:
//      some npm builds answer it with empty stdout, which would read as a
//      capability failure on a clean tree.
//   4. IDENTITY: package/package.json name + version == expected version.
//   5. CONSUMER INSTALL: a scratch tree `npm install <tgz>`, then the
//      pack's own require probe (name@version), any --probe extras the
//      caller states, and the installed bin answering --version as a
//      child process. Honest SKIP (named) when the registry is
//      unreachable - the verify job and CI always have network; a laptop,
//      sometimes not, and the skip is printed rather than swallowed.
//
// Exit contract (tooling, not the frozen reason surface): 0 verified,
// 1 verification failure (named), 2 capability gap (tar/npm/git/gh absent).
//
// GENERIC CORE (the family lane, 2026-10-28): nothing in the script is
// repo-specific - name, version, bin path, and registry package are read
// from the checkout's package.json, so a adopting repo drops the file in
// with ZERO edits and states only its own rules as flags:
//
//   --exports k1,k2,k3    pin the tarball's exports map keys exactly
//                         (pass the keys your package freezes, derived
//                         from source by the caller, never hand-copied)
//   --probe "<js expr>"   an extra consumer probe run against the
//                         INSTALLED package (repeatable; eyestruct uses
//                         the adapter-contract assertion, others may
//                         pin their own marker constants)
//   --forbidden p1/,p2/   forbidden path prefixes ADDED to the family
//                         defaults (the defaults already name the tree
//                         dirs that simply should not ride a tarball:
//                         labs/ docs/ web/ packs/ tests/ scripts/
//                         models/ examples/ .github/ node_modules/)
//   --allow p1/,p2/       prefixes DE-ASSERTED from the forbidden scan
//                         (the suffix and dotfile rules still apply)
//   --allow auto          the same, derived from the caller's own
//                         `package.json` files: every entry that names a
//                         directory is a prefix. `files` is the authority
//                         npm publishes from, so a list derived from it
//                         cannot rot against the tarball the way a
//                         hand-kept one does (this shell's named five
//                         directories it has never shipped).
//
// What each repo passes lives in ITS OWN workflow/battery invocation - the
// script stays identical across the family, so a fix here is one copy.

const { spawnSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')

// The ladder judges the CALLER's tree, never the script's location:
// process.cwd() is the checkout in the battery and the verify job, and a
// foreign repo runs this same file from its own root against its own
// tarball with zero edits (the generic-core rule, walk WL-7: a
// script-relative REPO_ROOT quietly pinned the whole ladder to one repo).
const REPO_ROOT = process.cwd()
// The family-default forbidden list: tree dirs that simply should not ride
// a runtime tarball on ANY of the family repos (private state, dev rigs,
// CI wiring, node_modules). An adopting repo extends with --forbidden,
// never edits this file.
const FORBIDDEN_PREFIXES = [
  'labs/', 'web/', 'docs/', 'models/', 'packs/', 'tests/',
  'examples/', 'scripts/', 'node_modules/', '.github/',
]
const FORBIDDEN_SUFFIXES = ['.map', '.env', '.log', '.tgz']

function say(line) { process.stdout.write(line + '\n') }
function die(code, line) {
  process.stderr.write(`[verify-release] FAIL: ${line}\n`)
  process.exit(code)
}
function fail(line) { die(1, line) }
function cap(line) { die(2, line) }

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

// The dist-tag a version belongs under. A prerelease (1.2.0-alpha.1) published
// without --tag lands on `latest`, which serves an alpha to every plain
// `npm install`; the lane therefore publishes a prerelease under `next`, and
// this ladder must read the same tag it wrote. `latest` stays the answer for
// every release version.
function distTagFor(version) {
  return /-/.test(String(version)) ? 'next' : 'latest'
}

// A version is "visible" when its own dist-tag names it AND the version entry
// exists - the two things the registry must agree on. A fresh publish is
// served before the packument indexes it, so a single read right after
// publish races the propagation and reads a false negative.
function registryHasVersion(meta, version) {
  return Boolean(
    meta && meta['dist-tags'] && meta['dist-tags'][distTagFor(version)] === version &&
    meta.versions && meta.versions[version]
  )
}

// GitHub records target_commitish as the DEFAULT BRANCH NAME when a release
// is cut from an already-pushed tag, not the commit SHA. Only a 40-hex value
// is a commit claim; a branch name carries no commit identity, and the tag
// itself (git rev-parse below) is the source of truth.
function releaseTargetMatches(target, commit) {
  const t = String(target || '')
  return !/^[0-9a-f]{40}$/i.test(t) || t === commit
}

function sh(cmd, args, opts) {
  // A real `npm publish` never carries npm_config_dry_run, but `npm publish
  // --dry-run` (the phone lane's rehearsal) exports npm_config_dry_run=true
  // into the lifecycle env; a nested `npm pack` then writes no tarball and a
  // nested `npm install` installs nothing, so the ladder fails for a reason
  // that has nothing to do with the tree. Strip it so the ladder's own
  // expected-set `npm pack` and consumer `npm install` still run for real.
  const env = { ...process.env }
  delete env.npm_config_dry_run
  return spawnSync(cmd, args, { encoding: 'utf8', env, ...opts })
}

function readCheckout() {
  const file = path.join(REPO_ROOT, 'package.json')
  if (!fs.existsSync(file)) fail(`no package.json at ${file} - run this in the release checkout (or pass --root <dir>)`)
  let pkg
  try {
    pkg = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    fail(`${file} is not valid JSON: ${e.message}`)
  }
  if (!pkg.name || !pkg.version) fail(`${file} carries no name/version`)
  return pkg
}

// --- the pack ladder ----------------------------------------------------

function tarList(file) {
  const r = sh('tar', ['-tzf', file])
  if (r.status !== 0) cap(`tar failed to list ${file}: ${r.stderr.trim()}`)
  return r.stdout.trim().split('\n').filter(Boolean).map((n) => n.replace(/^\.{1,2}\//, '')).map((n) => n.replace(/^package\//, '').replace(/^package$/, ''))
}

// `--allow auto` reads the tree's own declaration of what ships instead of a
// list a human keeps in step with it. An entry that names a directory becomes
// a prefix; an entry that names a file exempts nothing. The tree on disk
// decides which is which (a trailing slash decides it for a fixture with no
// tree behind it), because that is what npm packs. A wildcard or negation is
// refused rather than approximated: `files: ["*"]` would otherwise exempt the
// whole tarball from the prefix rule, which is the opposite of what --allow
// means.
const FILES_WILDCARD = /[*?!]/
function allowPrefixesFromFiles(files, root) {
  const prefixes = []
  const problems = []
  if (!Array.isArray(files) || files.length === 0) {
    return {
      prefixes,
      problems: [
        '--allow auto needs a `files` list in package.json to derive from; declare what ships, or pass --allow p1/,p2/',
      ],
    }
  }
  const namesDir = (raw, trimmed) => {
    if (raw.endsWith('/')) return true
    if (!root) return !trimmed.split('/').pop().includes('.')
    try {
      return fs.statSync(path.join(root, trimmed)).isDirectory()
    } catch {
      return false
    }
  }
  // `files` is a glob list, and npm publishes from it - so `docs/**/*.md` is a
  // declaration a tree may legitimately make. Its static head (`docs/`) is the
  // prefix that matters, and taking it is what lets a lane read the list a
  // tarball was actually packed from. A glob whose first segment is wildcarded
  // (`**/*.md`) names the whole tree and is still refused.
  const globPrefix = (entry) => {
    const parts = entry.split('/')
    const at = parts.findIndex((part) => FILES_WILDCARD.test(part))
    if (at < 0) return null
    const head = parts.slice(0, at).filter(Boolean)
    return head.length ? `${head.join('/')}/` : null
  }
  for (const entry of files) {
    const raw = String(entry).trim()
    const trimmed = raw.replace(/\/+$/, '')
    if (!trimmed || trimmed === '.' || trimmed.startsWith('!')) {
      problems.push(
        `--allow auto cannot read the \`files\` entry ${JSON.stringify(raw)}: a negation or the whole tree is not a prefix; pass --allow p1/,p2/`,
      )
      continue
    }
    if (FILES_WILDCARD.test(trimmed)) {
      const prefix = globPrefix(trimmed)
      if (prefix) {
        prefixes.push(prefix)
        continue
      }
      problems.push(
        `--allow auto cannot read the \`files\` entry ${JSON.stringify(raw)}: the wildcard is in its first segment, so it names the whole tree; pass --allow p1/,p2/`,
      )
      continue
    }
    if (namesDir(raw, trimmed)) prefixes.push(`${trimmed}/`)
  }
  return { prefixes, problems }
}

function forbidden(scan, extraPrefixes, allowed) {
  const prefixes = [...FORBIDDEN_PREFIXES, ...extraPrefixes]
  // --allowed (alias --allow) names exemptions from the PREFIX rule only.
  // A file under an allowed prefix still trips the suffix and dotfile rules,
  // so `--allow packs/` cannot clear a smuggled .env or .map. Exemption only
  // - you can never re-assert something the scan itself forbids, and a repo
  // that passes no flag sees zero behavior change.
  const exempt = (name) => (allowed || []).some((p) => name === p || name.startsWith(p))
  const hits = []
  for (const name of scan) {
    for (const p of prefixes) {
      if (name.startsWith(p) && !exempt(name)) hits.push(`${name} (forbidden path prefix ${p})`)
    }
    for (const s of FORBIDDEN_SUFFIXES) {
      if (name.endsWith(s)) hits.push(`${name} (forbidden suffix ${s})`)
    }
    // Tarball names arrive already package/-stripped. Flag a dot BASENAME
    // (a real dotfile), not a dot directory: `.github/` and `.well-known/`
    // are structural copy sources, while `.env` and `.npmrc` are secrets.
    // `.gitkeep` is the one conventional placeholder the shell ships.
    const base = name.split('/').pop()
    if (base.startsWith('.') && base !== '.gitkeep') hits.push(`${name} (dotfile)`)
  }
  // Exact duplicates collapse: one file, one named hit (joined below).
  return hits
}

function packLadder(tgz, expectedVersion, cfg) {
  say(`[verify-release] pack ladder: ${tgz}`)

  // 2. forbidden scan before anything else - a file that must not ship is
  // refused BY NAME, fast (the doctored-tar battery case relies on this).
  const names = tarList(tgz)
  if (!names.length) fail('the tarball lists zero files')
  const bad = forbidden(names, cfg.extraForbidden, cfg.allowed)
  if (bad.length) fail(`FORBIDDEN contents in the tarball: ${bad.join('; ')}`)
  say(`[verify-release] PASS forbidden scan (${names.length} entries, 0 forbidden)`)

  // 3. expected set from the same tree, same algorithm: a REAL `npm pack` of
  // the checkout into a scratch dir, then the same tarList the served tarball
  // went through. We do NOT ask `npm pack --dry-run --json`: some npm builds
  // (the phone's) return empty stdout for it even with --loglevel=error, so
  // the parse would fail and read as a capability failure on a clean tree. A
  // real pack writes a real tarball, and its file list IS the truth the
  // served set is judged against.
  const expectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-expect-'))
  let expected = null
  try {
    const packRun = sh('npm', ['pack', '--pack-destination', expectDir], { cwd: REPO_ROOT })
    if (packRun.status !== 0) cap(`npm pack of the checkout failed: ${packRun.stderr.trim()}`)
    const built = fs.readdirSync(expectDir).filter((f) => f.endsWith('.tgz'))
    if (!built.length) cap('npm pack produced no tarball for the expected-set probe')
    expected = tarList(path.join(expectDir, built[0]))
  } finally {
    fs.rmSync(expectDir, { recursive: true, force: true })
  }
  const gotSet = [...names].sort()
  const want = [...new Set([...expected, 'package.json'])].sort()
  const missing = want.filter((n) => !gotSet.includes(n))
  const extra = gotSet.filter((n) => !want.includes(n))
  if (missing.length || extra.length) {
    // Same discipline the gh ladder learned live: bare array interpolation
    // swallows an empty-string finding ('[' + [''] + ']' prints as []).
    // Name the tree that was packed: the lane runs at the tag, so the pack IS
    // the release commit - a hand-run on a tree that has moved since is a
    // different commit, and the message must not blame the release for it.
    const head = (() => {
      try {
        return require('node:child_process')
          .execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
          .trim()
      } catch {
        return null
      }
    })()
    const treeVersion = (() => {
      try {
        return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version
      } catch {
        return null
      }
    })()
    const at = head ? ` (packed HEAD ${head}${treeVersion ? `, tree version ${treeVersion}` : ''})` : ''
    const drift = treeVersion && treeVersion !== expectedVersion
      ? ` - the tree is at ${treeVersion}, not ${expectedVersion}: a post-release tree drifts by design, run this at the tag`
      : ''
    fail(`served set != pack set of this tree${at} - missing: ${JSON.stringify(missing.slice(0, 10))} extra: ${JSON.stringify(extra.slice(0, 10))}${drift}`)
  }
  say(`[verify-release] PASS served set == npm pack of this tree (${want.length} files)`)

  // 4. identity.
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-'))
  const ex = sh('tar', ['-xzf', tgz, '-C', dest])
  if (ex.status !== 0) cap(`tar failed to extract ${tgz}: ${ex.stderr.trim()}`)
  const pkg = JSON.parse(fs.readFileSync(path.join(dest, 'package', 'package.json'), 'utf8'))
  if (pkg.name !== cfg.name) fail(`tarball package name is ${pkg.name}, expected ${cfg.name}`)
  if (pkg.version !== expectedVersion) fail(`tarball version ${pkg.version} != expected ${expectedVersion}`)
  if (cfg.exports) {
    const exportKeys = Object.keys(pkg.exports || {})
    if (exportKeys.join(',') !== cfg.exports) {
      fail(`tarball exports map drifted: ${JSON.stringify(exportKeys)} - expected ${JSON.stringify(cfg.exports.split(','))}`)
    }
    say(`[verify-release] PASS exports map held (${cfg.exports})`)
  }
  say(`[verify-release] PASS identity: ${pkg.name}@${pkg.version}`)

  // 5. consumer install. Network-honest: a named SKIP beats a silent one.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-consumer-'))
  fs.writeFileSync(path.join(home, 'package.json'), JSON.stringify({ name: 'verify-release', version: '0.0.0', private: true }, null, 2))
  const inst = sh('npm', ['install', '--no-fund', '--no-audit', '--ignore-scripts', tgz], { cwd: home, timeout: 180000 })
  const stderr = `${inst.stderr || ''}`
  if (inst.status !== 0) {
    if (/ENOTFOUND|ECONNREFUSED|EAI_AGAIN|ETIMEDOUT|network/i.test(stderr)) {
      say('[verify-release] SKIP consumer install (registry unreachable - named, not swallowed; the verify job always has network)')
    } else {
      fail(`consumer install failed: ${stderr.trim().slice(-400)}`)
    }
    return
  }
  // The probing is derived from the INSTALLED package.json - the bin path
  // and require name are the tarball's own truth, never a hardcoded one.
  // The default probe is LOAD-ONLY on purpose: package mains do not all
  // export .version (the toy foreign-repo case proved the class), and the
  // version truth is already compared from the tarball's package.json in
  // step 4. Repos with a stricter surface pass it as --probe (eyestruct:
  // its adapter-contract marker).
  const installedPkg = JSON.parse(fs.readFileSync(path.join(home, 'node_modules', cfg.name, 'package.json'), 'utf8'))
  // A package with no main/exports legitimately has no root module to load
  // (a factory that ships tool files + templates only, or a bin-only CLI).
  // Requiring its own name then raises MODULE_NOT_FOUND for a shape, not a
  // defect, so the default load probe is SKIPPED by name and the repo states
  // its real surface as --probe. A `bin` is NOT a loadable root - it is
  // probed by the separate `bin --version` leg below - so it does not count
  // as an entry here. Named, never silent.
  // A subpath-only `exports` map (`./presets`, `./lib/*`) is not a loadable
  // root: `require('name')` resolves to nothing, so a probe of it fails the
  // ladder on a package that never claimed a root surface.
  const hasEntry = Boolean(
    installedPkg.main ||
      (typeof installedPkg.exports === 'string' ? installedPkg.exports : installedPkg.exports && '.' in installedPkg.exports),
  )
  const defaultProbe = `require(${JSON.stringify(cfg.name)})`
  const probes = hasEntry ? [defaultProbe, ...cfg.probes] : [...cfg.probes]
  if (!hasEntry && !cfg.probes.length) {
    say(`[verify-release] SKIP consumer load probe (${cfg.name} declares no main and no '.' export - nothing to load; pass --probe if it has a surface)`)
  }
  for (let i = 0; i < probes.length; i++) {
    const probe = spawnSync('node', ['-e', probes[i]], { cwd: home, encoding: 'utf8' })
    if (probe.status !== 0) {
      fail(`consumer probe (${i === 0 ? 'version' : 'index ' + i}) failed on the installed tarball (exit ${probe.status}): ${probes[i]}`)
    }
  }
  say(`[verify-release] PASS consumer probes (${probes.length})`)
  let binProbe = { status: 0, stdout: '' }
  const binName = installedPkg.bin ? (typeof installedPkg.bin === 'string' ? cfg.name : Object.keys(installedPkg.bin)[0]) : null
  if (binName && cfg.binProbe === false) {
    say(`[verify-release] SKIP installed bin ${binName} --version (--no-bin-probe: this CLI does not answer a version)`)
  }
  if (binName && cfg.binProbe !== false) {
    const binPath = typeof installedPkg.bin === 'string' ? path.join(home, 'node_modules', cfg.name, installedPkg.bin) : path.join(home, 'node_modules', cfg.name, installedPkg.bin[binName])
    binProbe = spawnSync('node', [binPath, '--version'], { cwd: home, encoding: 'utf8' })
    if (binProbe.status !== 0 || binProbe.stdout.trim() !== expectedVersion) {
      fail(`installed bin ${binName} --version answered "${(binProbe.stdout || '').trim()}" (wanted ${expectedVersion}) - a bin must answer --version with the package version; pass --no-bin-probe if this CLI has no version output`)
    }
    say(`[verify-release] PASS installed bin ${binName} --version -> ${binProbe.stdout.trim()}`)
  }
  fs.rmSync(dest, { recursive: true, force: true })
  fs.rmSync(home, { recursive: true, force: true })
}

// --- the registry ladder -------------------------------------------------

// Protocol-aware so the propagation retry can be exercised against a local
// lagging server (the test seam); https in production.
// crates.io refuses any request whose User-Agent it will not accept, and node's
// default is one it refuses: every read came back 403, the poll read that as
// "not served yet" for six minutes, and the ladder then reported a version that
// WAS served as missing. Every registry read names this client.
const UA = `coreforge-verify/${require('../package.json').version} (+https://github.com/dhaupin/coreforge)`
const REGISTRY_HEADERS = { 'User-Agent': UA, Accept: 'application/json' }

// A refusal is not a propagation lag: retrying it reports the wrong cause.
const refused = (e) => Boolean(e && (e.status === 401 || e.status === 403))

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http://') ? require('http') : require('https')
    mod.get(url, { headers: REGISTRY_HEADERS }, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        const err = new Error(`HTTP ${res.statusCode}`)
        err.status = res.statusCode
        return reject(err)
      }
      let d = ''
      res.on('data', (c) => { d += c })
      res.on('end', () => { try { resolve(JSON.parse(d)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}


// A registry read that needs the response HEADERS as well as the body: the
// Docker distribution API answers a manifest with `Docker-Content-Digest`, and
// that header is the whole proof (the body is the manifest, which two tags can
// share).
function httpGetHeaders(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http://') ? require('http') : require('https')
    mod.get(url, { headers }, (res) => {
      let d = ''
      res.on('data', (c) => { d += c })
      res.on('end', () => {
        if (res.statusCode !== 200) {
          const err = new Error(`HTTP ${res.statusCode}`)
          err.status = res.statusCode
          return reject(err)
        }
        resolve({ headers: res.headers, body: d })
      })
    }).on('error', reject)
  })
}

// A fresh publish is served before the index that answers this URL catches up
// (PyPI's JSON API and crates.io both lag), so the legs poll on the same knobs
// the npm ladder uses instead of calling the first miss a failure.
async function pollJson(url, label) {
  const attempts = registryPollAttempts()
  const delay = registryPollDelayMs()
  let last
  for (let i = 0; i < attempts; i++) {
    try {
      return await httpGetJson(url)
    } catch (e) {
      last = e
      if (refused(e)) {
        fail(`${label} ladder: ${url} answered ${e.message} - the registry is refusing this client, not lagging; retrying would report the wrong cause`)
      }
      if (i < attempts - 1) {
        say(`[verify-release] ${label} not served yet (${e.message}); retry ${i + 1}/${attempts - 1} in ${delay / 1000}s`)
        await sleep(delay)
      }
    }
  }
  cap(`${label} ladder: ${url} did not answer (${last ? last.message : 'no attempt made'}) after ${attempts} poll(s) - the version is not served`)
}

function pypiBase() {
  return (process.env.VERIFY_RELEASE_PYPI || 'https://pypi.org').replace(/\/$/, '')
}
function cratesBase() {
  return (process.env.VERIFY_RELEASE_CRATES || 'https://crates.io').replace(/\/$/, '')
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

// --pypi <dist-dir>: every artifact this build produced must be served, with
// the digest the registry publishes, and the served file set must be the local
// one - an sdist that never made it, or a wheel from an older build, is a
// broken version even when the name and version look right.
async function pypiLadder(name, version, distDir) {
  if (!name) cap('--pypi needs --name <package>')
  if (!fs.existsSync(distDir)) cap(`--pypi: ${distDir} does not exist`)
  const local = fs.readdirSync(distDir).filter((f) => /\.(whl|tar\.gz)$/.test(f)).sort()
  if (!local.length) cap(`--pypi: no wheel or sdist in ${distDir}`)
  const url = `${pypiBase()}/pypi/${name}/${version}/json`
  say(`[verify-release] pypi ladder: ${url}`)
  const doc = await pollJson(url, 'pypi')
  const served = new Map((doc.urls || []).map((u) => [u.filename, u.digests && u.digests.sha256]))
  const missing = local.filter((f) => !served.has(f))
  if (missing.length) fail(`pypi ladder: served version has no ${missing.join(', ')}`)
  for (const file of local) {
    const want = served.get(file)
    if (!want) fail(`pypi ladder: ${file} is served with no sha256 digest`)
    const got = sha256File(require('node:path').join(distDir, file))
    if (got !== want) fail(`pypi ladder: ${file} sha256 ${got} != served ${want}`)
    say(`[verify-release] pypi ladder: ${file} sha256 matches`)
  }
  const extra = [...served.keys()].filter((f) => !local.includes(f))
  if (extra.length) fail(`pypi ladder: served version carries ${extra.join(', ')} that this build did not produce`)
  say(`[verify-release] pypi ladder: ${local.length} file(s) served and identical`)
}

// --crates <file>: the .crate checksum the registry records must equal the one
// this build produced. crates.io indexes immutably, so a mismatch means the
// publish did not carry these bytes.
async function cratesLadder(name, version, crateFile) {
  if (!name) cap('--crates needs --name <crate>')
  if (!fs.existsSync(crateFile)) cap(`--crates: ${crateFile} does not exist`)
  const url = `${cratesBase()}/api/v1/crates/${name}/${version}`
  say(`[verify-release] crates ladder: ${url}`)
  const doc = await pollJson(url, 'crates')
  const want = doc && doc.version && doc.version.checksum
  if (!want) fail(`crates ladder: ${name}@${version} is served with no checksum`)
  const got = sha256File(crateFile)
  if (got !== want) fail(`crates ladder: ${crateFile} sha256 ${got} != served ${want}`)
  say(`[verify-release] crates ladder: ${crateFile} sha256 matches`)
}

// --docker <owner/name> --version <tag> [--digest sha256:...]: the registry
// serves this manifest digest for the tag. Two requests, because the Docker
// distribution API authenticates a pull with a short-lived bearer token minted
// per repository - the anonymous path a public image still has to walk.
//
// The digest, not the tag, is the identity: a tag is a mutable pointer, and a
// cut that pushes `:1.2.3` and then finds `:1.2.3` serving something else has
// not shipped what it built. So the push records the digest it minted and this
// leg compares that value against the one the registry serves now.
function dockerBase() {
  return (process.env.VERIFY_RELEASE_DOCKER || 'https://registry-1.docker.io').replace(/\/$/, '')
}
function dockerAuthBase() {
  return (process.env.VERIFY_RELEASE_DOCKER_AUTH || 'https://auth.docker.io').replace(/\/$/, '')
}

const MANIFEST_ACCEPT = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ')

async function dockerLadder(image, tag, expectedDigest) {
  if (!image) cap('--docker needs an image name (owner/name)')
  if (!tag) cap('--docker needs --version <tag> (the image tag to judge)')
  if (expectedDigest && !/^sha256:[0-9a-f]{64}$/.test(expectedDigest)) {
    cap(`--digest must be sha256:<64 hex>, got ${expectedDigest}`)
  }
  const repo = String(image).replace(/^(docker\.io|index\.docker\.io|registry-1\.docker\.io)\//, '')
  say(`[verify-release] docker ladder: ${repo}:${tag}`)
  const attempts = registryPollAttempts()
  const delay = registryPollDelayMs()
  let last
  for (let i = 0; i < attempts; i++) {
    try {
      const scope = `repository:${repo}:pull`
      const auth = await httpGetJson(`${dockerAuthBase()}/token?service=registry.docker.io&scope=${encodeURIComponent(scope)}`)
      const token = auth && auth.token
      if (!token) fail('docker ladder: the auth service answered without a token - the image is private, or the repository does not exist')
      const res = await httpGetHeaders(`${dockerBase()}/v2/${repo}/manifests/${tag}`, {
        ...REGISTRY_HEADERS,
        Accept: MANIFEST_ACCEPT,
        Authorization: `Bearer ${token}`,
      })
      // A registry that omits the header still serves bytes; the digest of
      // those bytes is the same value the header would carry.
      const served =
        String(res.headers['docker-content-digest'] || '').trim() ||
        `sha256:${crypto.createHash('sha256').update(res.body).digest('hex')}`
      if (expectedDigest && served !== expectedDigest) {
        fail(
          `docker ladder: ${repo}:${tag} is served as ${served}, but this cut pushed ${expectedDigest} - ` +
            'the tag was repointed, or the push did not land',
        )
      }
      say(`[verify-release] docker ladder: ${repo}:${tag} is served as ${served}${expectedDigest ? ' (the digest this cut pushed)' : ''}`)
      return served
    } catch (e) {
      last = e
      if (refused(e)) {
        // Docker Hub answers 401 for a repository that does not exist as well
        // as for a private one, so "refusing this client" would name the wrong
        // cause: the image is not readable under this name.
        fail(
          `docker ladder: ${repo}:${tag} answered ${e.message} - the repository does not exist, is private, ` +
            'or the name is wrong (Docker Hub answers 401 for all three); this is not a propagation lag',
        )
      }
      if (i < attempts - 1) {
        say(`[verify-release] docker not served yet (${e.message}); retry ${i + 1}/${attempts - 1} in ${delay / 1000}s`)
        await sleep(delay)
      }
    }
  }
  cap(`docker ladder: ${repo}:${tag} did not answer (${last ? last.message : 'no attempt made'}) after ${attempts} poll(s) - the tag is not served`)
}

function registryBase() {
  return (process.env.VERIFY_RELEASE_REGISTRY || 'https://registry.npmjs.org').replace(/\/$/, '')
}

// Poll knobs, overridable so the propagation-retry seam is testable fast.
// The budget covers npm's publish processing, not just CDN propagation: the
// v1.10.0 cut indexed ~11 minutes after `npm publish` reported success, so a
// 6-minute window failed a release that had landed.
function registryPollAttempts() {
  const n = Number(process.env.VERIFY_RELEASE_ATTEMPTS)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 150
}
function registryPollDelayMs() {
  const n = Number(process.env.VERIFY_RELEASE_DELAY_MS)
  return Number.isFinite(n) && n >= 0 ? n : 6000
}
// The tarball CDN lags the packument by its own window (the v1.2.0 cut:
// metadata served, tarball 404 for ~7 minutes), so its poll is bounded
// separately and shorter - a persistent miss names the remedy instead of
// burning the whole packument budget again.
function registryTarballAttempts() {
  const n = Number(process.env.VERIFY_RELEASE_TARBALL_ATTEMPTS)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 80
}

function httpsBuffer(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http://') ? require('http') : require('https')
    mod.get(url, { headers: REGISTRY_HEADERS }, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        const err = new Error(`HTTP ${res.statusCode}`)
        err.status = res.statusCode
        return reject(err)
      }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
    }).on('error', reject)
  })
}

async function fetchServedTarball(url, attempts, delayMs) {
  let lastErr
  for (let i = 0; i < attempts; i++) {
    try { return await httpsBuffer(url) } catch (e) {
      lastErr = e
      if (refused(e)) throw e
      if (i < attempts - 1) {
        say(`[verify-release] tarball not served yet (${e.message}); retry ${i + 1}/${attempts - 1} in ${delayMs / 1000}s`)
        await sleep(delayMs)
      }
    }
  }
  throw new Error(`${lastErr ? lastErr.message : 'no attempt made'} after ${attempts} poll(s)`)
}

// Why the npm ladder was skipped, in the words the verdict repeats: a 404 and a
// network failure are different findings and only one of them is worth a retry.
let npmSkipReason = ''

async function npmLadder(expectedVersion, cfg) {
  const regUrl = `${registryBase()}/${cfg.name}`
  say(`[verify-release] npm ladder: ${regUrl}`)
  // A fresh publish is served before the registry's packument indexes it --
  // npm's own "may take a few minutes to become available". Poll through
  // that window instead of red-flagging a cut that DID land: the first
  // v1.2.0 verify run read latest 1.1.0 seconds after `+ prestruct@1.2.0`
  // and failed a release that was already correct on the wire.
  const attempts = registryPollAttempts()
  const delayMs = registryPollDelayMs()
  let meta = null
  for (let i = 0; i < attempts; i++) {
    try {
      meta = await httpGetJson(regUrl)
    } catch (e) {
      // A 404 is an answer, not an outage: the registry served a response and
      // said the name does not exist. "Unreachable" points the reader at the
      // network, which is the one cause a re-run cannot fix.
      npmSkipReason =
        e.status === 404
          ? `the registry does not serve ${cfg.name} at all (HTTP 404) - nothing was published under this name`
          : `registry unreachable (${e.message})`
      say(`[verify-release] SKIP npm ladder (${npmSkipReason})`)
      return false
    }
    if (registryHasVersion(meta, expectedVersion)) break
    meta = null
    if (i < attempts - 1) {
      say(
        `[verify-release] registry has not settled on ${expectedVersion} yet (propagation); retry ${i + 1}/${attempts - 1} in ${delayMs / 1000}s ` +
          '- VERIFY_RELEASE_ATTEMPTS / VERIFY_RELEASE_DELAY_MS shorten this wait',
      )
      await sleep(delayMs)
    }
  }
  if (!meta) fail(`registry never indexed ${expectedVersion} after ${attempts} polls over ${(attempts - 1) * delayMs / 1000}s - the cut did not land`)
  const wantTag = distTagFor(expectedVersion)
  const latest = meta['dist-tags'] && meta['dist-tags'][wantTag]
  if (latest !== expectedVersion) fail(`registry ${wantTag} is ${latest}, expected ${expectedVersion} - either the cut did not land or a hand-moved dist-tag sits on a different version`)
  const ver = meta.versions[expectedVersion]
  if (!ver) fail(`registry serves no ${expectedVersion} at all`)
  const att = (ver.dist && (ver.dist.attestations || ver.dist.provenance)) || null
  if (!att) fail(`published ${expectedVersion} carries no provenance attestations - the OIDC trust chain did not stamp this cut`)
  say(`[verify-release] PASS registry ${wantTag} == ${expectedVersion}, provenance attestations present`)

  const tarball = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-registry-')), 'served.tgz')
  let buf
  try {
    buf = await fetchServedTarball(ver.dist.tarball, registryTarballAttempts(), delayMs)
  } catch (e) {
    fail(`the registry never served the ${expectedVersion} tarball: ${e.message}. The packument is indexed but the tarball CDN lags - re-run the verify job; no re-publish is needed`)
  }
  fs.writeFileSync(tarball, buf)
  const got = crypto.createHash('sha512').update(buf).digest('base64')
  const wantIntegrity = (ver.dist.integrity || '').replace(/^sha512-/, '')
  if (!wantIntegrity || got !== wantIntegrity) {
    fail(`served tarball integrity ${got ? got.slice(0, 12) + '...' : '(empty)'} != registry metadata ${wantIntegrity ? wantIntegrity.slice(0, 12) + '...' : '(empty)'}`)
  }
  say('[verify-release] PASS served tarball sha512 == registry integrity metadata')
  packLadder(tarball, expectedVersion, cfg)
  return true
}

// --- the release ladder --------------------------------------------------

// The release object is created and then populated; the API can answer 404 for
// a few seconds after `gh release create` returns. Poll the way the npm leg
// polls, or a correct cut reds on a race the cut cannot lose.
function ghApiRetry(repo, tag, attempts = 10, waitMs = 6000) {
  let last = null
  for (let i = 0; i < attempts; i++) {
    last = sh('gh', ['api', `repos/${repo}/releases/tags/${tag}`])
    if (last.status === 0) return last
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs)
  }
  return last
}

// The release commit's archive and GitHub's source tarball are two listings of
// the same tree, made from different roots: `git archive` in a subdirectory
// lists that subdirectory's paths, while GitHub's tarball always carries the
// repository root plus a `owner-repo-sha/` segment. Comparing them without
// narrowing the second to the same prefix reports a package's own `src/` as
// missing and the whole repo as extra - a red on a correct cut.
function sourceSetDiff(archNames, ghEntries, prefix) {
  const top = prefix ? prefix.replace(/\/+$/, '') : ''
  const ghNames = new Set(
    ghEntries
      .map((n) => n.replace(/^[^/]+\//, ''))
      .filter(Boolean)
      .filter((n) => !top || n === top || n.startsWith(`${top}/`))
      .map((n) => (top ? n.slice(top.length + 1) : n))
      .filter(Boolean),
  )
  const archSet = new Set(archNames.filter(Boolean))
  return {
    missing: [...archSet].filter((n) => !ghNames.has(n)),
    extra: [...ghNames].filter((n) => !archSet.has(n)),
    count: archSet.size,
  }
}

function ghLadder(tag, cfg, version, assetName) {
  const repo = process.env.GITHUB_REPOSITORY
  if (!repo) cap('--gh needs GITHUB_REPOSITORY (it runs inside publish.yml)')
  if (sh('gh', ['--version']).status !== 0) cap('gh CLI not available for the release ladder')
  say(`[verify-release] gh ladder: ${repo} @ ${tag}`)

  const rel = ghApiRetry(repo, tag)
  if (rel.status !== 0) {
    // The API hides drafts from a read-only token, so a 404 is ambiguous: the
    // release may exist and be unpublished. Name the difference - a draft is a
    // release the tag pushed and the lane did not ship.
    const draft = sh('gh', ['release', 'view', tag, '--json', 'isDraft', '--jq', '.isDraft'])
    if (draft.status === 0 && draft.stdout.trim() === 'true') {
      fail(`gh ladder: release ${tag} exists but is a DRAFT - publish it (gh release edit ${tag} --draft=false) or re-run the lane`)
    }
    fail(`gh ladder: no release object for ${tag} - the tag pushed, the release did not: ${rel.stderr.trim().slice(0, 300)}`)
  }
  let obj
  try { obj = JSON.parse(rel.stdout) } catch { cap(`gh api returned non-JSON: ${rel.stdout.slice(0, 200)}`) }
  const revParse = sh('git', ['rev-parse', `${tag}^{commit}`])
  if (revParse.status !== 0) cap(`git rev-parse ${tag} failed: ${revParse.stderr.trim()}`)
  const commit = revParse.stdout.trim()
  if (String(obj.tag_name || '') !== tag) fail(`release object is tagged ${obj.tag_name}, expected ${tag}`)
  // GitHub records target_commitish as the DEFAULT BRANCH NAME for a release
  // cut from an existing tag (the publish lane's `gh release create vX` shape),
  // not the tag's commit -- so a branch name is the normal, correct value, and
  // comparing it to the SHA fails every tag-based release (v1.2.0's first
  // verify run: "release v1.2.0 pinpoints main, but the tag resolves to
  // d84d13a"). Only a full SHA here is a commit claim worth checking; a ref
  // name is the creation hint, and the tag itself is the identity.
  const target = String(obj.target_commitish || '')
  if (!releaseTargetMatches(target, commit)) fail(`release ${tag} pinpoints ${target}, but the tag resolves to ${commit} - the release object and the tag disagree`)
  const isSha = /^[0-9a-f]{40}$/i.test(target)
  say(`[verify-release] PASS release object exists for ${tag} (target ${isSha ? commit.slice(0, 12) : `${target} -> tag commit ${commit.slice(0, 12)}`})`)

  // GitHub marks the newest non-prerelease as the repository's "Latest", so an
  // alpha published as a normal release advertises itself as the stable one.
  // The flag is derived from the version, exactly like the npm dist-tag.
  const wantPre = /-/.test(String(version))
  if (Boolean(obj.prerelease) !== wantPre) {
    fail(
      `release ${tag} is marked prerelease=${Boolean(obj.prerelease)}, expected ${wantPre} - ` +
        (wantPre ? 'a prerelease cut must not become the repository Latest release' : 'a release cut must not hide behind the prerelease flag'),
    )
  }
  say(`[verify-release] PASS release ${tag} prerelease=${wantPre} (matches the version)`)

  // Source tarball == git archive of the release commit.
  const arch = spawnSync('git', ['archive', '--format=tar.gz', commit], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })
  if (arch.status !== 0) cap(`git archive ${commit} failed`)
  const src = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-gh-')), 'src.tgz')
  fs.writeFileSync(src, arch.stdout)
  const archList = tarList(src) // named 'release-commit.tar' style: prefix casers
  const tarFile = path.join(path.dirname(src), 'ghsrc.tgz')
  const dl = spawnSync('gh', ['api', `repos/${repo}/tarball/${tag}`, '-H', 'Accept: application/vnd.github+json'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })
  if (dl.status !== 0) cap(`gh api tarball download failed`)
  fs.writeFileSync(tarFile, dl.stdout)
  // The GH source tar carries ONE entry git archive never does: its root
  // directory ('owner-repo-sha/'). It is a directory, not a file - a
  // prefix-strip turns it into the empty string, which must be DROPPED,
  // never compared (a name that lost its identity to normalization is
  // not drift; one that kept a wrong identity is). Same rule both sides:
  // strip the top segment, drop what became empty.
  const ghEntries = sh('tar', ['-tzf', tarFile]).stdout.trim().split('\n').filter(Boolean)
  // Both sides are read relative to the archive root: `git archive` already
  // speaks in this directory's paths, so the repository-rooted tarball is
  // narrowed to the same subdirectory before the sets are compared.
  const prefixRes = sh('git', ['rev-parse', '--show-prefix'])
  const prefix = prefixRes.status === 0 ? prefixRes.stdout.trim() : ''
  const { missing, extra, count } = sourceSetDiff(archList, ghEntries, prefix)
  if (missing.length || extra.length) {
    // JSON.stringify on purpose: an empty string must stay visible - a
    // bare [${list}] interpolates [''] into [] and hides the finding.
    fail(`GH source tarball drifts from the release commit tree - missing: ${JSON.stringify(missing.slice(0, 10))} extra: ${JSON.stringify(extra.slice(0, 10))}`)
  }
  say(`[verify-release] PASS GH source tarball == git archive of ${commit.slice(0, 12)} (${count} files, zero drift)`)

  // The release asset, when the repo attaches one: its bytes must equal the
  // registry's own integrity metadata for this version, so the GH release
  // and the npm artifact are literally the same tarball - a consumer
  // downloads one artifact either way. The registry is the authority
  // (metadata the publish lane already asserted); a mismatch is drift.
  if (assetName) {
    const meta = sh('npm', ['view', `${cfg.name}@${version}`, 'dist.integrity', '--json'])
    if (meta.status !== 0) cap(`npm view ${cfg.name}@${version} dist.integrity failed: ${meta.stderr.trim()}`)
    let want
    try { want = JSON.parse(meta.stdout) } catch { cap(`npm view returned non-JSON: ${meta.stdout.slice(0, 200)}`) }
    want = String(want || '').replace(/^sha512-/, '')
    if (!want) fail(`the registry carries no integrity metadata for ${cfg.name}@${version} - cannot judge the release asset`)
    const assetApi = ghApiRetry(repo, tag)
    let assets = []
    try { assets = JSON.parse(assetApi.stdout).assets || [] } catch { cap('gh api returned non-JSON assets') }
    const asset = assets.find((x) => x.name === assetName)
    if (!asset) fail(`the release carries no asset named ${assetName} (found: ${JSON.stringify(assets.map((x) => x.name))})`)
    const dlAsset = spawnSync('gh', ['api', `repos/${repo}/releases/assets/${asset.id}`, '-H', 'Accept: application/octet-stream'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })
    if (dlAsset.status !== 0) cap(`gh api asset download failed for ${assetName}`)
    const got = crypto.createHash('sha512').update(dlAsset.stdout).digest('base64')
    if (got !== want) fail(`release asset ${assetName} sha512 ${got.slice(0, 12)}... != registry integrity ${want.slice(0, 12)}... - the GH release and the npm artifact are not the same bytes`)
    say(`[verify-release] PASS release asset ${assetName} sha512 == registry integrity (same bytes as npm)`)
  }

  fs.rmSync(path.dirname(src), { recursive: true, force: true })
}

// ------------------------------------------------------------------------- 

function main() {
  const a = process.argv.slice(2)
  const wantPack = a.includes('--pack')
  const wantNpm = a.includes('--npm')
  const wantGh = a.includes('--gh')
  const wantPypi = a.includes('--pypi')
  const wantCrates = a.includes('--crates')
  const wantDocker = a.includes('--docker')
  const nameIdx = a.indexOf('--name')
  const pkgName = nameIdx !== -1 ? a[nameIdx + 1] : null
  if (!wantPack && !wantNpm && !wantGh && !wantPypi && !wantCrates && !wantDocker) {
    say('usage: verify-release [--pack <tgz>] [--npm] [--pypi <dist-dir>] [--crates <file>] [--docker <owner/name> --version <tag> [--digest sha256:...]] [--name <pkg>] [--gh --tag vX.Y.Z] [--asset <name>] [--version X.Y.Z] [--exports k1,k2,...] [--probe "<js>"] [--forbidden p1/,p2/] [--allowed p1/,p2/|auto]')
    process.exit(2)
  }
  // Config: everything repo-specific arrives as flags; the script itself is
  // one identical file across the family.
  const checkout = readCheckout()
  const cfg = { name: checkout.name, exports: null, probes: [], extraForbidden: [], allowed: [] }
  const exportsIdx = a.indexOf('--exports')
  if (exportsIdx !== -1) cfg.exports = a[exportsIdx + 1]
  const forbiddenIdx = a.indexOf('--forbidden')
  if (forbiddenIdx !== -1) {
    if (a[forbiddenIdx + 1]) cfg.extraForbidden = String(a[forbiddenIdx + 1]).split(',').filter(Boolean)
  }
  // --allowed (alias --allow): prefixes de-asserted from the forbidden scan
  // for this invocation. `auto` derives them from the caller's own `files`
  // field, so the list cannot drift from the tarball it describes.
  const allowedIdx = a.findIndex((v) => v === '--allowed' || v === '--allow')
  if (allowedIdx !== -1) {
    const value = a[allowedIdx + 1]
    if (value === 'auto') {
      const derived = allowPrefixesFromFiles(checkout.files, REPO_ROOT)
      if (derived.problems.length) cap(derived.problems.join('; '))
      cfg.allowed = derived.prefixes
      say(`[verify-release] --allow auto: ${derived.prefixes.length ? derived.prefixes.join(',') : '(none - nothing this package ships sits under a forbidden prefix)'}`)
    } else if (value) cfg.allowed = String(value).split(',').filter(Boolean)
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--probe') {
      if (!a[i + 1]) cap('--probe needs a js expression')
      cfg.probes.push(a[i + 1])
    }
  }
  // A value-taking flag consumes the NEXT token unconditionally, so
  // `--pypi --name mycelium-db` made `--name` the dist dir and answered
  // "`--pypi: --name does not exist`" - a flag read as a path. Refuse a
  // flag-looking (or absent) value by name instead.
  for (const f of ['--pack', '--pypi', '--crates', '--docker', '--digest', '--name', '--version', '--tag', '--asset', '--exports', '--probe', '--forbidden', '--allowed']) {
    const i = a.indexOf(f)
    if (i === -1) continue
    const v = a[i + 1]
    if (v === undefined || v.startsWith('--')) cap(`${f} expects a value, got ${v === undefined ? 'nothing' : v}`)
  }
  // `--no-bin-probe`: a CLI that does not answer `--version` is a shape, not a
  // defect (mycelium 0.3.0 shipped one). The probe is the only part of the
  // ladder that demands a surface the package may not have, so it is the one
  // part with an opt-out - named on the SKIP line, never silent.
  if (a.includes('--no-bin-probe')) cfg.binProbe = false
  const versionArgIdx = a.indexOf('--version')
  const version = versionArgIdx !== -1 ? a[versionArgIdx + 1] : checkout.version
  // The identity is the PACKAGE, not the directory the caller stands in: a
  // packages tree runs the release leg from the repository root (the source
  // tarball is rooted there), and the checkout's package.json is then the
  // monorepo's own - `npm view appstruct@1.0.0` on a cut of @creadev.org/api.
  // `--name` states the package, so the registry lookup follows it.
  if (pkgName) cfg.name = pkgName

  const tagIdx = a.indexOf('--tag')
  if (wantGh && (tagIdx === -1 || !a[tagIdx + 1])) cap('--gh needs --tag vX.Y.Z')
  const assetIdx = a.indexOf('--asset')
  const assetName = assetIdx !== -1 ? a[assetIdx + 1] : null
  if (assetIdx !== -1 && !assetName) cap('--asset needs an asset file name')
  if (assetName && !wantGh) cap('--asset is a --gh modifier; pass --gh --tag vX.Y.Z --asset <name>')

  ;(async () => {
    let packTarget = null
    if (wantPack) {
      const i = a.indexOf('--pack')
      packTarget = a[i + 1]
      if (!packTarget) cap('--pack needs a tarball path')
      // The consumer install runs in a temp dir, so a path typed relative to
      // the caller's checkout resolved there and missed: `--pack out.tgz` was
      // an npm ENOENT for a file this script had just staged. Resolve it once,
      // here, against the cwd the caller actually typed it in.
      packTarget = path.resolve(packTarget)
    }
    if (wantNpm) {
      const served = await npmLadder(version, cfg)
      if (served) packTarget = null // the registry ladder already ran the pack ladder on the SERVED tarball
      if (!served && !wantPack) {
        say(`[verify-release] ${npmSkipReason}; no --pack target given, nothing verified`)
        process.exit(1)
      }
    }
    if (wantPack && packTarget) packLadder(packTarget, version, cfg)
    if (wantPypi) await pypiLadder(pkgName, version, a[a.indexOf('--pypi') + 1])
    if (wantCrates) await cratesLadder(pkgName, version, a[a.indexOf('--crates') + 1])
    if (wantDocker) {
      const digestIdx = a.indexOf('--digest')
      await dockerLadder(a[a.indexOf('--docker') + 1], version, digestIdx !== -1 ? a[digestIdx + 1] : null)
    }
    if (wantGh) {
      const gitOk = sh('git', ['rev-parse', '--git-dir'])
      if (gitOk.status !== 0) cap('not a git worktree; the gh ladder needs the release commit')
      ghLadder(a[tagIdx + 1], cfg, version, assetName)
    }
    say('[verify-release] VERIFIED: everything it checked is checked.')
  })().catch((e) => cap(e.message))
}

// The pure helpers are exported for the battery (the family release-verify
// test pins releaseTargetMatches + registryHasVersion). main() runs only when
// the file is executed as the CLI, never on a require() from a test.
module.exports = { distTagFor, releaseTargetMatches, registryHasVersion, fetchServedTarball, sha256File, allowPrefixesFromFiles, sourceSetDiff }

if (require.main === module) main()
