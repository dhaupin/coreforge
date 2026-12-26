// tests/release-verify.test.cjs - the release-verify leg, run OFFLINE on
// every push (the standing receipt eyestruct carries,
// eyestruct@4e2b552 tests/release-verify.test.js). It exercises the SAME
// script the release ladder's verify job runs on the served tarball, so the
// contents assertions are proven every push instead of living only on
// release days (the walk-exit rule: the probe is permanent).
//
// Case 1 (positive): npm pack of THIS tree -> the pack ladder -> PASS. The
//   consumer-install half needs the registry; when offline the script
//   prints a NAMED skip - the leg asserts "no silent skip", not "always
//   network".
// Case 2 (negative, fully offline): a doctored tarball carrying a file
//   under a forbidden prefix (models/) is refused BY NAME, before any
//   install - a smuggled file can never ship as a mystery.
//
// The shell has no build step for the pack list (the tarball ships the
// source rig), and declares no main/exports/bin, so the consumer load probe
// is a NAMED skip here; the leg asserts "PASS or named SKIP", never a
// silent absence.
'use strict'

const test = require('node:test')
const assert = require('node:assert')
const { spawnSync, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const script = path.join(root, 'lib', 'verify-release.cjs')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

// This shell ships its rig on purpose (packs/ rides the tarball so
// `create --theme ledger` has a pack to vendor), so the ladder derives its
// prefix exemptions from `package.json`'s `files` rather than a hand-kept
// list. The family defaults still refuse source maps, .env*, and node_modules.
const allow = 'auto'

function packTree(dest) {
  // npm pack of the repo root: the same files npm publish will include.
  const r = spawnSync('npm', ['pack', '--pack-destination', dest], {
    cwd: root, encoding: 'utf8', timeout: 180000, env: packEnv(),
  })
  assert.equal(r.status, 0, `npm pack failed: ${r.stderr}`)
  const tgz = path.join(dest, `coreforge-${pkg.version}.tgz`)
  assert.ok(fs.existsSync(tgz), `npm pack produced nothing at ${tgz}`)
  return tgz
}

const { npmChildEnv: packEnv } = require('./npm-env.cjs')

test('the pack ladder verifies real npm pack output (contents + identity + consumer install)', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-verify-'))
  const tgz = packTree(work)
  const r = spawnSync('node', [script, '--pack', tgz, '--version', pkg.version, '--allow', allow], { cwd: root, encoding: 'utf8', timeout: 300000 })
  const out = `${r.stdout}\n${r.stderr}`
  assert.equal(r.status, 0, `pack ladder failed (${r.status}):\n${out}`)
  assert.ok(out.includes('PASS forbidden scan'), 'forbidden scan never ran')
  // `packs/` rides this tarball on purpose, so `--allow auto` must derive it
  // from `files` - the hand-kept list this replaced was the only place it was
  // ever written down, and it named five directories the tarball never carried.
  assert.match(out, /--allow auto: [^\n]*packs\//, `the derived allow list did not come from \`files\`:\n${out}`)
  assert.ok(out.includes('PASS served set == npm pack of this tree'), 'expected-set equality never asserted')
  assert.ok(out.includes('PASS identity: coreforge@'), 'identity line missing')
  // This shell declares no main/exports/bin, so the default load probe is a
  // NAMED skip; either a real consumer PASS or that named SKIP is fine, a
  // silent absence is not.
  if (!out.includes('PASS consumer probes')) {
    assert.ok(out.includes('SKIP consumer load probe') || out.includes('SKIP consumer install'), `no PASS and no named SKIP for the consumer probe:\n${out}`)
  }
  fs.rmSync(work, { recursive: true, force: true })
})

test('a relative --pack path reaches the consumer install (the path is resolved where it is read)', () => {
  // The consumer install runs in a temp dir. Handing it the path as typed made
  // `--pack out.tgz` an npm ENOENT for a tarball this script had just staged,
  // so the ladder could not pass from a checkout unless the path was spelled
  // absolute - a spelling nobody is told to use. The fixture declares a `main`
  // because that is what makes the install leg run at all: a tarball with no
  // entry point takes the named skip and never reaches the temp dir.
  const toy = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-verify-relative-'))
  fs.writeFileSync(path.join(toy, 'package.json'), JSON.stringify({ name: 'coreforge', version: pkg.version, main: 'index.js', files: ['index.js', 'package.json'] }, null, 2))
  fs.writeFileSync(path.join(toy, 'index.js'), 'module.exports = 1\n')
  const pack = spawnSync('npm', ['pack', '--pack-destination', toy], { cwd: toy, encoding: 'utf8', timeout: 120000, env: packEnv() })
  assert.equal(pack.status, 0, `toy npm pack failed: ${pack.stderr}`)
  const rel = `./coreforge-${pkg.version}.tgz`
  const r = spawnSync('node', [script, '--pack', rel, '--version', pkg.version, '--allow', allow], { cwd: toy, encoding: 'utf8', timeout: 300000 })
  const out = `${r.stdout}\n${r.stderr}`
  assert.equal(r.status, 0, `a relative --pack path failed (${r.status}):\n${out}`)
  assert.ok(out.includes('PASS consumer probes'), `the consumer install never ran on the staged tarball:\n${out}`)
  fs.rmSync(toy, { recursive: true, force: true })
})

test('a doctored tarball is refused BY NAME before any install', () => {
  const toy = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-verify-smuggle-'))
  fs.writeFileSync(path.join(toy, 'package.json'), JSON.stringify({ name: 'coreforge', version: pkg.version, files: ['package.json'] }, null, 2))
  const r = spawnSync('npm', ['pack', '--pack-destination', toy], { cwd: toy, encoding: 'utf8', timeout: 120000, env: packEnv() })
  assert.equal(r.status, 0, `toy npm pack failed: ${r.stderr}`)
  const ex = path.join(toy, 'extracted')
  fs.mkdirSync(ex, { recursive: true })
  assert.equal(spawnSync('tar', ['-xzf', path.join(toy, `coreforge-${pkg.version}.tgz`), '-C', ex], { encoding: 'utf8' }).status, 0)
  fs.mkdirSync(path.join(ex, 'package', 'models'), { recursive: true })
  fs.writeFileSync(path.join(ex, 'package', 'models', 'smuggled.bin'), 'must never ship\n')
  const doctored = path.join(toy, 'doctored.tgz')
  assert.equal(spawnSync('tar', ['-czf', doctored, '-C', path.join(ex, 'package'), '.'], { encoding: 'utf8' }).status, 0)
  const rv = spawnSync('node', [script, '--pack', doctored, '--version', pkg.version], { cwd: toy, encoding: 'utf8', timeout: 300000 })
  const out = `${rv.stdout}\n${rv.stderr}`
  assert.equal(rv.status, 1, `the smuggle was not refused (${rv.status}):\n${out}`)
  assert.ok(out.includes('models/smuggled.bin'), `the refusal does not name the smuggle:\n${out}`)
  fs.rmSync(toy, { recursive: true, force: true })
})

// ---- the two bugs the crashtest 1.2.0 live cut surfaced ----------------
// Both were real false negatives in the shared ladder (lib/verify-release.cjs
// + the release job) and are pinned here so a regression fails the battery
// instead of the next release.

test('the release target check accepts a branch-name target_commitish (the 1.2.0 cut bug)', () => {
  // GitHub records `target_commitish` as the default branch NAME (`main`),
  // not a SHA, when a release is cut from an already-pushed tag. Only a
  // 40-hex target is a commit claim; a branch name is not drift.
  const r = spawnSync('node', ['-e', `
    const m = require(${JSON.stringify(script)});
    const ok = [
      m.releaseTargetMatches('main', 'a'.repeat(40)),
      m.releaseTargetMatches('staging', 'a'.repeat(40)),
      m.releaseTargetMatches('', 'a'.repeat(40)),
      m.releaseTargetMatches('a'.repeat(40), 'a'.repeat(40)),
    ];
    const bad = [ m.releaseTargetMatches('b'.repeat(40), 'a'.repeat(40)) ];
    if (!ok.every(Boolean)) { console.error('a branch-name/absent target was rejected'); process.exit(1); }
    if (bad.some(Boolean)) { console.error('a disagreeing 40-hex target was accepted'); process.exit(1); }
    process.stdout.write('ok');
  `], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, `releaseTargetMatches misjudged a target: ${r.stderr}`);
  assert.ok(r.stdout.includes('ok'), 'releaseTargetMatches never ran');
});

test('the registry visibility check waits out propagation lag (the 1.2.0 cut bug)', () => {
  // The read replica lagged the publish: the first read saw the old latest.
  // registryHasVersion requires BOTH dist-tags.latest == version AND the
  // version entry - a fresh publish is not visible until both hold.
  const r = spawnSync('node', ['-e', `
    const m = require(${JSON.stringify(script)});
    const v = '1.2.0';
    const lagging = { 'dist-tags': { latest: '1.1.0' }, versions: { '1.1.0': {} } };
    const settled = { 'dist-tags': { latest: v }, versions: { [v]: {}, '1.1.0': {} } };
    const partial = { 'dist-tags': { latest: v }, versions: { '1.1.0': {} } };
    if (m.registryHasVersion(lagging, v)) { console.error('lagging registry judged visible'); process.exit(1); }
    if (m.registryHasVersion(partial, v)) { console.error('version entry absent but judged visible'); process.exit(1); }
    if (!m.registryHasVersion(settled, v)) { console.error('settled registry judged invisible'); process.exit(1); }
    process.stdout.write('ok');
  `], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, `registryHasVersion misjudged visibility: ${r.stderr}`);
  assert.ok(r.stdout.includes('ok'), 'registryHasVersion never ran');
});

test('the tarball fetch waits out CDN lag and names the miss (the v1.2.0 cut bug)', async () => {
  // The v1.2.0 cut read the packument (version + integrity) while the
  // tarball CDN still answered 404; the ladder SKIPped the download and
  // "nothing verified" red-flagged a release that was already on the wire.
  // The fetch now polls its own bounded window and a persistent miss names
  // the remedy instead of reporting an unreachable registry.
  const http = require('node:http')
  const { fetchServedTarball } = require(script)
  const body = Buffer.from('served-tarball-bytes')
  let hits = 0
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/never')) { res.statusCode = 404; return res.end('no') }
    hits += 1
    if (hits <= 2) { res.statusCode = 404; return res.end('not yet') }
    res.statusCode = 200
    res.end(body)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const got = await fetchServedTarball(`${base}/pkg/-/pkg-1.0.0.tgz`, 5, 5)
    assert.ok(got.equals(body), 'the retried fetch returned the wrong bytes')
    assert.equal(hits, 3, `expected two 404s then a 200, saw ${hits} request(s)`)
    await assert.rejects(() => fetchServedTarball(`${base}/never/-/pkg-1.0.0.tgz`, 1, 5), /HTTP 404 after 1 poll/, 'a single attempt must not retry')
  } finally {
    server.close()
  }
})

test('release-notes reads Keep-a-Changelog sections and refuses an absent version', () => {
  // The family changelog is Keep-a-Changelog: a `## [Unreleased]` block over
  // `## [version] - date` sections. The extractor that feeds the GH release
  // body must read that shape and refuse a version with no section by name.
  const notes = path.join(root, 'lib', 'release-notes.cjs')
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
  assert.ok(/^## \[Unreleased\]/m.test(changelog), 'CHANGELOG.md must carry a "## [Unreleased]" section')
  // An entry above the first "## " heading is unshipped (it lives outside every
  // section): the intro may hold prose, never a "### " subsection.
  const beforeUnreleased = changelog.slice(0, changelog.search(/^## \[Unreleased\]/m))
  assert.ok(!/^### /m.test(beforeUnreleased), 'no changelog subsection may sit above the "## [Unreleased]" heading')
  const missing = spawnSync('node', [notes, '9.9.9'], { cwd: root, encoding: 'utf8' })
  assert.equal(missing.status, 1, 'release-notes must refuse a version with no changelog section')
  assert.ok(missing.stderr.includes('no "## [9.9.9]" section'), `the refusal names the miss: ${missing.stderr}`)
  // A release body is cut from everything merged before the tag, so the
  // extractor refuses while `## [Unreleased]` still carries sections - the
  // v1.8.4 cut was staged with 22 of them, and the published body would have
  // omitted every one.
  const unrelIdx = changelog.search(/^## \[Unreleased\]/m)
  const unrelTail = changelog.slice(changelog.indexOf('\n', unrelIdx) + 1)
  const unrelStop = unrelTail.search(/^## /m)
  const unrelBody = (unrelStop === -1 ? unrelTail : unrelTail.slice(0, unrelStop)).trim()
  // The fragment mode's half of the same law: an entry living in changelog.d/
  // is not in the section the body is cut from, so the extractor refuses too.
  const fragDir = path.join(root, 'changelog.d')
  const openFragments = fs.existsSync(fragDir) ? fs.readdirSync(fragDir).filter((f) => f.endsWith('.md')) : []
  if (new RegExp(`^## \\[${pkg.version.replace(/\./g, '\\.')}\\]`, 'm').test(changelog)) {
    const r = spawnSync('node', [notes, pkg.version], { cwd: root, encoding: 'utf8' })
    if (unrelBody) {
      assert.equal(r.status, 1, `release-notes must refuse while Unreleased carries work: ${r.stdout}`)
      assert.match(r.stderr, /"## \[Unreleased\]" still carries \d+ section\(s\) newer than/)
      assert.equal(r.stdout.trim(), '', 'a refused run must not print a partial body')
    } else if (openFragments.length) {
      assert.equal(r.status, 1, `release-notes must refuse while changelog.d/ holds a fragment: ${r.stdout}`)
      assert.match(r.stderr, /changelog\.d\/ still holds \d+ open fragment\(s\)/)
      assert.equal(r.stdout.trim(), '', 'a refused run must not print a partial body')
    } else {
      assert.equal(r.status, 0, `release-notes refused the current version: ${r.stderr}`)
      assert.ok(r.stdout.trim().length > 0, 'release-notes produced an empty section')
    }

    // A flag read as a version blames the changelog for the caller's mistake.
    const flag = spawnSync('node', [notes, '--version', pkg.version], { cwd: root, encoding: 'utf8' })
    assert.equal(flag.status, 2, flag.stdout + flag.stderr)
    assert.match(flag.stderr, /unknown flag --version - usage: release-notes \[version\] \[--root <dir>\]/)

    // `--root` is the family's flag, and the version stays positional in
    // either order.
    const rooted = spawnSync('node', [notes, '--root', root, pkg.version], { cwd: os.tmpdir(), encoding: 'utf8' })
    const refused = unrelBody || openFragments.length > 0
    assert.equal(rooted.status, refused ? 1 : 0, rooted.stderr)
    if (!refused) assert.ok(rooted.stdout.trim().length > 0, 'release-notes --root produced an empty section')
  }
});

// Some npm builds (the phone's) answer `npm pack --dry-run --json` with an
// empty stdout - no JSON at all - and print a config warning besides. The
// ladder must not read that as a capability failure: it derives the expected
// set from a REAL `npm pack` (which the served-tarball forbidden scan already
// proved works on this build) instead of parsing the --json probe. This shim
// reproduces the phone and proves a broken --json probe cannot fail a clean
// tree.
test('the pack ladder survives a phone npm whose --dry-run --json probe is empty', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-verify-noisy-'))
  const tgz = packTree(work)
  const bin = path.join(work, 'bin')
  fs.mkdirSync(bin)
  const realNpm = spawnSync('which', ['npm'], { encoding: 'utf8' }).stdout.trim()
  const shim = path.join(bin, 'npm')
  fs.writeFileSync(shim, [
    '#!/bin/sh',
    'case " $* " in',
    '  *" --dry-run "*)',
    '    echo "npm warn Unknown project config \\"always-auth\\". This will stop working in the next major version of npm."',
    '    exit 0 ;;',
    'esac',
    `exec ${realNpm} "$@"`,
    '',
  ].join('\n'))
  fs.chmodSync(shim, 0o755)
  const r = spawnSync('node', [script, '--pack', tgz, '--version', pkg.version, '--allow', allow], {
    cwd: root,
    encoding: 'utf8',
    timeout: 300000,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  })
  const out = `${r.stdout}\n${r.stderr}`
  assert.ok(out.includes('PASS served set == npm pack of this tree'), `the empty --json probe broke the pack ladder:\n${out}`)
  assert.ok(!out.includes('npm pack --dry-run --json failed'), 'an empty --json probe must not be read as a pack failure')
  fs.rmSync(work, { recursive: true, force: true })
});

// `npm publish --dry-run` exports npm_config_dry_run=true, and an unguarded
// nested `npm pack` would then write no tarball and fail here for a reason
// that has nothing to do with the tree. packEnv() strips it; this proves the
// strip is load-bearing (pack still produces a tarball under that env).
test('the pack ladder is dry-run immune (npm_config_dry_run never suppresses the pack)', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-verify-dryrun-'))
  const prev = process.env.npm_config_dry_run
  process.env.npm_config_dry_run = 'true'
  try {
    const tgz = packTree(work)
    assert.ok(fs.existsSync(tgz), 'the pack still lands with npm_config_dry_run set in the parent env')
  } finally {
    if (prev === undefined) delete process.env.npm_config_dry_run
    else process.env.npm_config_dry_run = prev
    fs.rmSync(work, { recursive: true, force: true })
  }
});

test('the verify job waits for release (the ladder dependency that closes the cut race)', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/publish.yml'), 'utf8')
  // verify judges what the registry AND GitHub serve, so it must wait for
  // release to cut the object and attach the tarball. A bare `needs: publish`
  // let verify race release and red-flag a cut that landed (the packstruct
  // 1.1.0 first run: verify read the registry before it settled and the release
  // before the asset attached).
  const verifyJob = wf.slice(wf.indexOf('\n  verify:'))
  assert.match(verifyJob, /needs: \[publish, release\]/, 'verify must wait for release')
  assert.match(verifyJob, /verify-only/, 'verify still stands alone in verify-only mode')
})

test('--allow exempts the prefix hit only, never a suffix or dotfile hit', () => {
  const toy = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-verify-allow-'))
  fs.writeFileSync(path.join(toy, 'package.json'), JSON.stringify({ name: 'coreforge', version: pkg.version, files: ['package.json'] }, null, 2))
  const r = spawnSync('npm', ['pack', '--pack-destination', toy], { cwd: toy, encoding: 'utf8', timeout: 120000, env: packEnv() })
  assert.equal(r.status, 0, `toy npm pack failed: ${r.stderr}`)
  const ex = path.join(toy, 'extracted')
  fs.mkdirSync(ex, { recursive: true })
  assert.equal(spawnSync('tar', ['-xzf', path.join(toy, `coreforge-${pkg.version}.tgz`), '-C', ex], { encoding: 'utf8' }).status, 0)
  fs.mkdirSync(path.join(ex, 'package', 'packs', 'public'), { recursive: true })
  fs.writeFileSync(path.join(ex, 'package', 'packs', 'public', '.env'), 'SECRET=1\n')
  fs.writeFileSync(path.join(ex, 'package', 'packs', 'public', 'leak.js.map'), '{}\n')
  const doctored = path.join(toy, 'doctored.tgz')
  assert.equal(spawnSync('tar', ['-czf', doctored, '-C', path.join(ex, 'package'), '.'], { encoding: 'utf8' }).status, 0)
  const rv = spawnSync('node', [script, '--pack', doctored, '--version', pkg.version, '--allow', 'packs/'], { cwd: toy, encoding: 'utf8', timeout: 300000 })
  const out = `${rv.stdout}\n${rv.stderr}`
  assert.equal(rv.status, 1, `the allowed-prefix leak passed (${rv.status}):\n${out}`)
  assert.ok(out.includes('packs/public/.env (forbidden suffix .env)'), `missing the .env suffix hit:\n${out}`)
  assert.ok(out.includes('packs/public/leak.js.map (forbidden suffix .map)'), `missing the .map suffix hit:\n${out}`)
  assert.ok(!out.includes('(forbidden path prefix packs/)'), `the allowed prefix still fired:\n${out}`)
  fs.rmSync(toy, { recursive: true, force: true })
})

// ---- --allow auto: the list is derived, not remembered -------------------
// The shell's lane carried the exemptions as a literal in its `run:` block.
// A hand-run without it reported the shell's own packs/ as forbidden, and the
// literal itself had rotted to name five directories the tarball has never
// carried. `auto` reads `package.json` files instead - the same declaration
// npm publishes from - so the verdict cannot drift from the tarball.

test('--allow auto derives prefixes from the directory entries of `files`', () => {
  const { allowPrefixesFromFiles } = require(script)
  // The live tree: the five directories it ships, and none of the five files.
  assert.deepEqual(allowPrefixesFromFiles(pkg.files, root).prefixes, ['bin/', 'lib/', 'templates/', 'examples/', 'packs/'])
  // A trailing slash names a directory even with no tree behind it, and a
  // file entry exempts nothing.
  assert.deepEqual(allowPrefixesFromFiles(['packs/', 'README.md'], null).prefixes, ['packs/'])
})

test('--allow auto refuses a declaration it cannot read as a prefix', () => {
  const { allowPrefixesFromFiles } = require(script)
  // A wildcard would exempt the whole tarball from the prefix rule, which is
  // the opposite of what --allow means: refused by name, with the remedy.
  const wild = allowPrefixesFromFiles(['*', 'lib'])
  assert.deepEqual(wild.prefixes, ['lib/'])
  assert.match(wild.problems.join(' '), /"\*".*pass --allow p1\/,p2\//)
  // No `files` at all is a refusal too, never an empty allow list silently.
  const none = allowPrefixesFromFiles(undefined)
  assert.deepEqual(none.prefixes, [])
  assert.match(none.problems.join(' '), /needs a `files` list/)
})

test('--allow auto reads the static head of a glob, because `files` is a glob list', () => {
  const { allowPrefixesFromFiles } = require(script)
  // A package that ships only the markdown under docs/ declares exactly that,
  // and npm honours it - so the lane must read the prefix rather than refuse a
  // declaration the tarball was really packed from.
  const r = allowPrefixesFromFiles(['dist', 'docs/**/*.md', 'README.md'], null)
  assert.deepEqual(r.prefixes, ['dist/', 'docs/'])
  assert.deepEqual(r.problems, [])
  // A glob whose first segment is wildcarded still names the whole tree.
  const whole = allowPrefixesFromFiles(['**/*.md'], null)
  assert.deepEqual(whole.prefixes, [])
  assert.match(whole.problems.join(' '), /first segment/)
})

test('--allow auto is not a blanket pass: a dir `files` never declared still fails', () => {
  const toy = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-verify-auto-'))
  fs.writeFileSync(path.join(toy, 'package.json'), JSON.stringify({ name: 'coreforge', version: pkg.version, files: ['packs'] }, null, 2))
  fs.mkdirSync(path.join(toy, 'packs'), { recursive: true })
  fs.writeFileSync(path.join(toy, 'packs', 'pack.json'), '{}\n')
  const r = spawnSync('npm', ['pack', '--pack-destination', toy], { cwd: toy, encoding: 'utf8', timeout: 120000, env: packEnv() })
  assert.equal(r.status, 0, `toy npm pack failed: ${r.stderr}`)
  const ex = path.join(toy, 'extracted')
  fs.mkdirSync(ex, { recursive: true })
  assert.equal(spawnSync('tar', ['-xzf', path.join(toy, `coreforge-${pkg.version}.tgz`), '-C', ex], { encoding: 'utf8' }).status, 0)
  fs.mkdirSync(path.join(ex, 'package', 'models'), { recursive: true })
  fs.writeFileSync(path.join(ex, 'package', 'models', 'smuggled.bin'), 'must never ship\n')
  const doctored = path.join(toy, 'doctored.tgz')
  assert.equal(spawnSync('tar', ['-czf', doctored, '-C', path.join(ex, 'package'), '.'], { encoding: 'utf8' }).status, 0)
  const rv = spawnSync('node', [script, '--pack', doctored, '--version', pkg.version, '--allow', 'auto'], { cwd: toy, encoding: 'utf8', timeout: 300000 })
  const out = `${rv.stdout}\n${rv.stderr}`
  assert.equal(rv.status, 1, `the undeclared dir passed (${rv.status}):\n${out}`)
  assert.ok(out.includes('models/smuggled.bin (forbidden path prefix models/)'), `the refusal does not name the undeclared dir:\n${out}`)
  assert.ok(!out.includes('(forbidden path prefix packs/)'), `the declared dir was not exempted:\n${out}`)
  fs.rmSync(toy, { recursive: true, force: true })
})

test('a refused registry read fails at once, not after the poll (crates.io 403)', async () => {
  // crates.io refuses any User-Agent it will not accept. The ladder sent node's
  // default, every attempt came back 403, the poll read that as propagation lag
  // and after 60 attempts (six minutes) reported a SERVED version as missing.
  //
  // The child is spawned async on purpose: `spawnSync` blocks this process's
  // event loop, so the in-process server below could never answer it.
  const http = require('node:http')
  const fsx = require('node:fs')
  const osx = require('node:os')
  const pathx = require('node:path')
  const { spawn } = require('node:child_process')
  const crate = pathx.join(osx.tmpdir(), `coreforge-verify-403-${process.pid}.crate`)
  fsx.writeFileSync(crate, 'not really a crate')
  let hits = 0
  const server = http.createServer((req, res) => {
    hits += 1
    res.statusCode = 403
    res.end('no')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  try {
    const child = spawn(process.execPath, [script, '--crates', crate, '--name', 'demo', '--version', '1.0.0'], {
      cwd: root,
      env: { ...process.env, VERIFY_RELEASE_CRATES: `http://127.0.0.1:${server.address().port}`, VERIFY_RELEASE_ATTEMPTS: '5', VERIFY_RELEASE_DELAY_MS: '10' },
    })
    let out = ''
    child.stdout.on('data', (c) => { out += c })
    child.stderr.on('data', (c) => { out += c })
    const code = await new Promise((resolve) => child.on('close', resolve))
    assert.equal(code, 1, out)
    assert.match(out, /refusing this client/, 'a refusal must be named as a refusal')
    assert.equal(hits, 1, `a refusal must not be retried (saw ${hits} request(s))`)
  } finally {
    server.close()
    fsx.rmSync(crate, { force: true })
  }
})

test('a 404 for the package is an answer, not an outage', async () => {
  // The registry served a response and said the name does not exist. Calling
  // that "unreachable" sends the reader to the network, which is the one cause
  // a re-run cannot fix - and it hides the real finding: nothing was ever
  // published under this name.
  const http = require('node:http')
  const fsx = require('node:fs')
  const osx = require('node:os')
  const pathx = require('node:path')
  const { spawn } = require('node:child_process')
  const dir = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'coreforge-verify-404-'))
  fsx.writeFileSync(pathx.join(dir, 'package.json'), JSON.stringify({ name: 'no-such-pkg', version: '0.9.0', files: ['x'] }))
  const server = http.createServer((req, res) => {
    res.statusCode = 404
    res.end('{"error":"Not found"}')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  try {
    const child = spawn(process.execPath, [script, '--npm', '--version', '0.9.0', '--allow', 'auto'], {
      cwd: dir,
      env: { ...process.env, VERIFY_RELEASE_REGISTRY: `http://127.0.0.1:${server.address().port}`, VERIFY_RELEASE_ATTEMPTS: '1', VERIFY_RELEASE_DELAY_MS: '10' },
    })
    let out = ''
    child.stdout.on('data', (c) => { out += c })
    child.stderr.on('data', (c) => { out += c })
    const code = await new Promise((resolve) => child.on('close', resolve))
    assert.equal(code, 1, out)
    assert.match(out, /does not serve no-such-pkg at all \(HTTP 404\)/, 'the 404 must name the package')
    assert.doesNotMatch(out, /unreachable/, 'a 404 is an answer, not an outage')
  } finally {
    server.close()
    fsx.rmSync(dir, { recursive: true, force: true })
  }
})

test('a served set that drifts from the tree names the tree it packed', () => {
  // The lane runs at the tag, so the pack IS the release commit. A hand-run on
  // a tree that has moved (or a tree whose packaging rules changed since the
  // cut) is a different tree, and the refusal must say so instead of blaming
  // "the release commit".
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-drift-'))
  const tgz = packTree(work)
  const doctored = path.join(work, 'doctored.tgz')
  const extra = path.join(work, 'extra')
  fs.mkdirSync(extra, { recursive: true })
  fs.writeFileSync(path.join(extra, 'NOTES-EXTRA.md'), 'shipped but not packed\n')
  assert.equal(spawnSync('tar', ['-czf', doctored, '-C', extra, 'NOTES-EXTRA.md']).status, 0)
  assert.equal(spawnSync('tar', ['-xzf', tgz, '-C', extra]).status, 0)
  assert.equal(spawnSync('tar', ['-czf', doctored, '-C', extra, 'package', 'NOTES-EXTRA.md']).status, 0)

  const r = spawnSync('node', [script, '--pack', doctored, '--version', pkg.version, '--allow', allow], { cwd: root, encoding: 'utf8', timeout: 300000 })
  const out = `${r.stdout}\n${r.stderr}`
  assert.equal(r.status, 1, `a drifted set must fail:\n${out}`)
  // The HEAD label is a claim about a git tree; a zip-extracted tree (the phone
  // lane's own input) has none to claim, and the refusal must not invent one.
  const inGit = spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root }).status === 0
  assert.match(out, inGit
    ? /served set != pack set of this tree \(packed HEAD [0-9a-f]+, tree version [\d.]+\)/
    : /served set != pack set of this tree - missing:/, out)
  assert.match(out, /extra: \[[^\]]*"NOTES-EXTRA\.md"/, out)
  fs.rmSync(work, { recursive: true, force: true })
})

// scripts/ship-from-download.cjs stages a GitHub zip: no .git, so `git
// rev-parse HEAD` cannot answer. The drift refusal still has to name the
// difference - and it must not print a HEAD it does not have (found by running
// the phone lane against the current tree, #313).
test('a tree with no .git names the drift and claims no HEAD', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-nogit-'))
  const tree = path.join(work, 'tree')
  fs.mkdirSync(tree)
  // The fixture cannot use `git archive`: this test has to run in the tree the
  // lane stages, which has no .git. Copy the source tree minus the two dirs a
  // zip never carries.
  fs.cpSync(root, tree, {
    recursive: true,
    filter: (src) => !/[\\/](node_modules|\.git)$/.test(src),
  })
  const tgz = execFileSync('npm', ['pack', '--pack-destination', work, '--silent'], { cwd: tree, encoding: 'utf8' }).trim()
  const doctored = path.join(work, 'doctored.tgz')
  const extra = path.join(work, 'extra')
  fs.mkdirSync(extra, { recursive: true })
  fs.writeFileSync(path.join(extra, 'NOTES-EXTRA.md'), 'shipped but not packed\n')
  execFileSync('tar', ['-xzf', path.join(work, tgz.split('\n').pop()), '-C', extra])
  execFileSync('tar', ['-czf', doctored, '-C', extra, 'package', 'NOTES-EXTRA.md'])

  const r = spawnSync('node', [path.join(tree, 'lib/verify-release.cjs'), '--pack', doctored, '--version', pkg.version, '--allow', allow], { cwd: tree, encoding: 'utf8', timeout: 300000 })
  const out = `${r.stdout}\n${r.stderr}`
  assert.equal(r.status, 1, `a drifted set must fail:\n${out}`)
  assert.match(out, /served set != pack set of this tree - missing:/, out)
  assert.doesNotMatch(out, /packed HEAD/, out)
  assert.match(out, /extra: \[[^\]]*"NOTES-EXTRA\.md"/, out)
  fs.rmSync(work, { recursive: true, force: true })
})

test('a flag is never a value, and a bin that cannot answer --version says so', () => {
  // `--pypi --name x` used to make `--name` the dist directory and answer
  // "`--pypi: --name does not exist`" - the caller's mistake reported as a
  // missing path.
  const misparse = spawnSync('node', [script, '--pypi', '--name', 'x', '--version', '1.0.0'], { cwd: root, encoding: 'utf8' })
  assert.equal(misparse.status, 2, misparse.stdout + misparse.stderr)
  assert.match(misparse.stderr, /--pypi expects a value, got --name/)

  // The bin probe is the one ladder step that demands a surface a package may
  // not have (mycelium 0.3.0 shipped a CLI with no --version). The refusal
  // names the contract and the opt-out, and the opt-out is a NAMED skip.
  // The set comparison packs the CWD, so the fake tree is the cwd and its own
  // `npm pack` is the served tarball: the only difference is the bin.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-release-bin-'))
  fs.writeFileSync(path.join(work, 'package.json'), JSON.stringify({
    name: 'fake-cli', version: '1.0.0', files: ['cli.js'], bin: { 'fake-cli': 'cli.js' },
  }, null, 2))
  fs.writeFileSync(path.join(work, 'cli.js'), '#!/usr/bin/env node\nprocess.exit(2)\n')
  const packed = spawnSync('npm', ['pack', '--pack-destination', work], { cwd: work, encoding: 'utf8', timeout: 180000, env: packEnv() })
  assert.equal(packed.status, 0, packed.stderr)
  const tgz = path.join(work, 'fake-cli-1.0.0.tgz')
  assert.ok(fs.existsSync(tgz), packed.stdout)

  const refused = spawnSync('node', [script, '--pack', tgz, '--name', 'fake-cli', '--version', '1.0.0', '--allow', 'auto'], { cwd: work, encoding: 'utf8', timeout: 300000 })
  const refusedOut = `${refused.stdout}\n${refused.stderr}`
  assert.equal(refused.status, 1, refusedOut)
  assert.match(refusedOut, /installed bin fake-cli --version answered "[^"]*" \(wanted 1\.0\.0\) - a bin must answer --version with the package version; pass --no-bin-probe/, refusedOut)

  const skipped = spawnSync('node', [script, '--pack', tgz, '--name', 'fake-cli', '--version', '1.0.0', '--allow', 'auto', '--no-bin-probe'], { cwd: work, encoding: 'utf8', timeout: 300000 })
  const skippedOut = `${skipped.stdout}\n${skipped.stderr}`
  assert.equal(skipped.status, 0, skippedOut)
  assert.match(skippedOut, /SKIP installed bin fake-cli --version \(--no-bin-probe/, skippedOut)
  fs.rmSync(work, { recursive: true, force: true })
})
test('the docker ladder compares the digest the registry serves to the one the cut pushed', async () => {
  // Docker Hub has no OIDC and no tarball: the identity of an image is its
  // manifest digest, and a tag is a mutable pointer. The ladder reads the
  // digest the registry serves now (token, then manifest header) and refuses a
  // value that is not the one the push minted - a repointed tag is a cut that
  // shipped something else.
  const http = require('node:http')
  const DIGEST = `sha256:${'a'.repeat(64)}`
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/token')) {
      res.statusCode = 200
      res.setHeader('content-type', 'application/json')
      return res.end(JSON.stringify({ token: 'test-token' }))
    }
    if (req.url === '/v2/owner/img/manifests/1.2.3') {
      if (req.headers.authorization !== 'Bearer test-token') {
        res.statusCode = 401
        return res.end('no')
      }
      res.statusCode = 200
      res.setHeader('docker-content-digest', DIGEST)
      res.setHeader('content-type', 'application/vnd.oci.image.index.v1+json')
      return res.end('{}')
    }
    res.statusCode = 404
    res.end('no')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  // spawn, not spawnSync: the server answering the child lives in THIS process,
  // and a synchronous wait would block the event loop that has to serve it.
  const run = (args) =>
    new Promise((resolve) => {
      const child = require('node:child_process').spawn(process.execPath, [script, ...args], {
        cwd: root,
        env: {
          ...process.env,
          VERIFY_RELEASE_DOCKER: base,
          VERIFY_RELEASE_DOCKER_AUTH: base,
          VERIFY_RELEASE_ATTEMPTS: '1',
          VERIFY_RELEASE_DELAY_MS: '0',
        },
      })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (d) => { stdout += d })
      child.stderr.on('data', (d) => { stderr += d })
      child.on('close', (status) => resolve({ status, stdout, stderr }))
    })
  try {
    const ok = await run(['--docker', 'owner/img', '--version', '1.2.3', '--digest', DIGEST])
    assert.equal(ok.status, 0, ok.stdout + ok.stderr)
    assert.match(ok.stdout, new RegExp(`is served as ${DIGEST} \\(the digest this cut pushed\\)`))

    const repointed = await run(['--docker', 'owner/img', '--version', '1.2.3', '--digest', `sha256:${'b'.repeat(64)}`])
    assert.equal(repointed.status, 1, repointed.stdout)
    assert.match(repointed.stderr, /the tag was repointed, or the push did not land/)

    const unserved = await run(['--docker', 'owner/img', '--version', '9.9.9', '--digest', DIGEST])
    assert.notEqual(unserved.status, 0, unserved.stdout)
    assert.match(unserved.stderr, /the tag is not served/)
  } finally {
    server.close()
  }
})

// A rehearsal has to reach the same verdict as the real thing. `npm publish
// --dry-run` exports npm_config_dry_run=true into every lifecycle child, so a
// nested `npm pack` under prepublishOnly printed the tarball name and wrote no
// file - and the test that asserted it existed failed ONLY in the rehearsal.
// Found by running scripts/ship-from-download.cjs against the v1.9.0 release
// tree (#313): the lane staged, installed, and then died in the tree's own
// gate for a reason that had nothing to do with the tree.
test('a nested npm pack ignores an inherited npm_config_dry_run', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-pack-dryrun-'))
  try {
    fs.writeFileSync(path.join(work, 'package.json'), JSON.stringify({ name: 'dryrun-probe', version: '1.0.0', files: ['cli.js'] }))
    fs.writeFileSync(path.join(work, 'cli.js'), '#!/usr/bin/env node\n')
    const dry = { npm_config_dry_run: 'true' }

    const rehearse = spawnSync('npm', ['pack', '--pack-destination', work], { cwd: work, encoding: 'utf8', timeout: 180000, env: { ...process.env, ...dry } })
    assert.equal(rehearse.status, 0, rehearse.stderr)
    assert.equal(fs.existsSync(path.join(work, 'dryrun-probe-1.0.0.tgz')), false,
      'the raw env is a rehearsal: this is the shape the helper exists to prevent')

    const real = spawnSync('npm', ['pack', '--pack-destination', work], { cwd: work, encoding: 'utf8', timeout: 180000, env: packEnv(dry) })
    assert.equal(real.status, 0, real.stderr)
    assert.ok(fs.existsSync(path.join(work, 'dryrun-probe-1.0.0.tgz')), 'npmPackEnv makes the nested pack write the tarball')
  } finally {
    fs.rmSync(work, { recursive: true, force: true })
  }
})

// ---- the source tarball is read from the same root as the archive ---------
// `git archive` in a subdirectory lists that subdirectory's paths; GitHub's
// source tarball always carries the repository root. Comparing them raw
// reported a package's own src/ as missing and the whole repo as extra, and
// reddened a cut whose tarball was correct.

test('the GH source listing is narrowed to the archive root before the sets are compared', () => {
  const { sourceSetDiff } = require(script)
  const arch = ['src/', 'src/index.ts', 'package.json']
  const gh = [
    'appstruct-abc/',
    'appstruct-abc/lib/',
    'appstruct-abc/lib/api/',
    'appstruct-abc/lib/api/src/',
    'appstruct-abc/lib/api/src/index.ts',
    'appstruct-abc/lib/api/package.json',
    'appstruct-abc/.github/',
    'appstruct-abc/.github/workflows/publish.yml',
  ]
  assert.deepEqual(sourceSetDiff(arch, gh, 'lib/api/'), { missing: [], extra: [], count: 3 })
  // At the repository root the whole tarball is the tree, as before.
  assert.deepEqual(sourceSetDiff(['a.ts'], ['r-x/', 'r-x/a.ts'], ''), { missing: [], extra: [], count: 1 })
})

test('a real drift under the archive root is still reported, by name', () => {
  const { sourceSetDiff } = require(script)
  const arch = ['src/index.ts']
  const gh = ['r-x/', 'r-x/lib/api/src/index.ts', 'r-x/lib/api/src/extra.ts']
  const diff = sourceSetDiff(arch, gh, 'lib/api/')
  assert.deepEqual(diff.extra, ['src/extra.ts'])
})

// ---- the release leg names the package, not the directory ----------------
// A packages tree runs the release leg from the repository root (the source
// tarball is rooted there), so the checkout's package.json is the monorepo's
// own. The asset check then asked the registry for `appstruct@1.0.0` on a cut
// of @creadev.org/api and reddened with a 404. `--name` states the package.
test('--gh takes the package identity from --name, not from the cwd', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-verify-gh-name-'))
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: work, encoding: 'utf8' })
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`)
    return r.stdout.trim()
  }
  fs.writeFileSync(path.join(work, 'package.json'), JSON.stringify({ name: 'appstruct', version: '1.0.0' }))
  fs.writeFileSync(path.join(work, 'index.ts'), 'export const x = 1\n')
  git('init', '-q')
  git('config', 'user.email', 't@example.com')
  git('config', 'user.name', 't')
  git('add', '-A')
  git('commit', '-qm', 'tree')
  const tag = '@creadev.org/api@0.3.4'
  git('tag', '-a', tag, '-m', 'cut')
  const sha = git('rev-parse', 'HEAD')

  // The GH source tarball, in the shape GitHub serves it: one root segment.
  const ghTgz = path.join(work, 'gh.tgz')
  const arch = spawnSync('git', ['archive', '--format=tar.gz', `--prefix=appstruct-${sha.slice(0, 7)}/`, 'HEAD'], { cwd: work })
  assert.equal(arch.status, 0)
  fs.writeFileSync(ghTgz, arch.stdout)
  const releaseJson = path.join(work, 'release.json')
  fs.writeFileSync(releaseJson, JSON.stringify({
    tag_name: tag, target_commitish: 'main', prerelease: false, assets: [],
  }))

  const bin = path.join(work, 'bin')
  fs.mkdirSync(bin)
  const ghShim = path.join(bin, 'gh')
  fs.writeFileSync(ghShim, [
    '#!/bin/sh',
    'case "$1 $2" in',
    '  "--version "*) echo "gh version 2.0.0"; exit 0 ;;',
    `  "api "*) case "$2" in`,
    `    *releases/tags/*) cat ${releaseJson} ;;`,
    `    *tarball/*) cat ${ghTgz} ;;`,
    '    *) echo "unexpected gh api $2" >&2; exit 1 ;;',
    '  esac ;;',
    'esac',
    '',
  ].join('\n'))
  fs.chmodSync(ghShim, 0o755)
  const calls = path.join(work, 'npm-calls.txt')
  const npmShim = path.join(bin, 'npm')
  fs.writeFileSync(npmShim, `#!/bin/sh\necho "$@" >> ${calls}\nexit 1\n`)
  fs.chmodSync(npmShim, 0o755)

  const r = spawnSync('node', [script, '--gh', '--tag', tag, '--asset', 'creadev.org-api-0.3.4.tgz',
    '--name', '@creadev.org/api', '--version', '0.3.4'], {
    cwd: work,
    encoding: 'utf8',
    timeout: 120000,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r' },
  })
  const out = `${r.stdout}\n${r.stderr}`
  assert.ok(out.includes('PASS GH source tarball'), `the source comparison did not pass:\n${out}`)
  assert.ok(fs.existsSync(calls), `the registry was never asked for an integrity:\n${out}`)
  const asked = fs.readFileSync(calls, 'utf8')
  assert.match(asked, /view @creadev\.org\/api@0\.3\.4 dist\.integrity/, asked)
  assert.doesNotMatch(asked, /appstruct@1\.0\.0/, 'the checkout\'s own package.json named the package instead of --name')
  fs.rmSync(work, { recursive: true, force: true })
})
