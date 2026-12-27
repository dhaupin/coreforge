// The edges a docs-only adopter meets on the way in.
//
// Three shapes railyard found in practice, none of which the shell's own tree
// exercises: a CommonJS site.config.js (a repo with no "type": "module"), a
// stray web/public asset with no React shell behind it, and an identity field
// left out. The first two must work; the third must fail by name, not with a
// TypeError from inside the write loop.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const REPO = path.join(__dirname, '..')

function fixture(mutate) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coreforge-edges-'))
  for (const rel of ['bin', 'lib', 'packs', 'docs', 'web', 'templates', 'site.config.js', 'package.json']) {
    fs.cpSync(path.join(REPO, rel), path.join(tmp, rel), { recursive: true })
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(tmp, 'node_modules'))
  // The adopter's manifest shape, not the shell's: coreforge is ESM, and a
  // tree like railyard has no "type": "module", so its site.config.js is CJS.
  const pkgPath = path.join(tmp, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  delete pkg.type
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  if (mutate) mutate(tmp)
  return tmp
}

const run = (tmp, script, ...args) =>
  spawnSync(process.execPath, [path.join(tmp, script), ...args], { cwd: tmp, encoding: 'utf8' })

// railyard's shape: no "type": "module", so the identity is CommonJS and
// coreforge's `import()` hands back module.exports as the default.
const CJS_CONFIG = `module.exports = {
  name: 'railprobe',
  wordmark: { accent: 'rail', rest: 'probe' },
  description: 'A docs-only probe of the CommonJS identity shape.',
  url: 'https://railprobe.example.org',
  docsOnly: true,
  repo: 'https://github.com/example/railprobe',
  npm: 'https://www.npmjs.com/package/railprobe',
  author: 'example',
  maker: { label: 'Example', url: 'https://example.org' },
  org: { name: 'Example', url: 'https://example.org' },
  docs: {
    enabled: true,
    title: 'railprobe docs',
    url: 'https://docs.example.org/railprobe',
    host: 'https://docs.example.org',
    baseurl: '/railprobe',
  },
  theme: { themeKey: 'site-theme', schemeKey: 'site-paint-scheme', defaultMode: 'light', defaultScheme: 'petrol' },
  apps: [],
}
`

test('a CommonJS site.config.js is a first-class identity', () => {
  const tmp = fixture((dir) => fs.writeFileSync(path.join(dir, 'site.config.js'), CJS_CONFIG))
  try {
    const sync = run(tmp, 'lib/sync.mjs')
    assert.equal(sync.status, 0, sync.stderr)
    const cfg = fs.readFileSync(path.join(tmp, 'docs', '_config.yml'), 'utf8')
    assert.match(cfg, /^brand_accent: rail$/m)
    assert.match(cfg, /^brand_rest: probe$/m)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a docs-only tree with a public asset is not asked for a React icon shell', () => {
  const tmp = fixture((dir) => {
    fs.writeFileSync(path.join(dir, 'site.config.js'), CJS_CONFIG)
    fs.mkdirSync(path.join(dir, 'web', 'public'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'web', 'public', 'logo.png'), 'png')
    fs.writeFileSync(
      path.join(dir, 'docs', 'index.md'),
      '---\ntitle: Home\ndescription: The probe.\nlayout: default\npermalink: /\n---\n\n# Home\n',
    )
  })
  try {
    const doctor = run(tmp, 'bin/coreforge.mjs', 'doctor', '--root', tmp)
    assert.doesNotMatch(doctor.stdout + doctor.stderr, /icons FAILED/, 'no React shell, so no icon gate')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('a missing identity field fails by name, not with a TypeError', () => {
  const tmp = fixture((dir) => {
    fs.writeFileSync(
      path.join(dir, 'site.config.js'),
      CJS_CONFIG.replace(/\n  wordmark: \{[^}]*\},/, ''),
    )
  })
  try {
    const sync = run(tmp, 'lib/sync.mjs')
    assert.equal(sync.status, 1, 'a malformed identity refuses before writing')
    assert.match(sync.stderr, /wordmark\.accent is required/)
    assert.doesNotMatch(sync.stderr, /TypeError/, 'the render must never be the validator')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

// A syntax error in the identity is the tree's own bug. It used to reach the
// caller as `SyntaxError: Unexpected token '}'` with no path (or as a bare
// `node:internal/modules/run_main` stack from sync/update/build), which names
// neither the file nor the fix.
test('a site.config.js that does not parse is refused by name in every verb', () => {
  const dir = fixture((d) => fs.appendFileSync(path.join(d, 'site.config.js'), '\n},\n'))
  try {
    for (const args of [['check', '--all'], ['doctor'], ['sync', '--check'], ['update', '--check'], ['build']]) {
      const r = run(dir, 'bin/coreforge.mjs', ...args)
      const out = r.stdout + r.stderr
      assert.notEqual(r.status, 0, `${args[0]} must fail on an unparseable identity`)
      assert.match(out, /coreforge_bad_site_config: .*site\.config\.js does not parse/, `${args[0]} names the file: ${out.slice(0, 300)}`)
      // House rule 3: ONE shape, `verb: FAIL (code: message)`. The bare message
      // used to be what check printed while sync/update wrapped it, and the
      // reader could not tell a refusal from a log line.
      assert.match(out.split('\n')[0], new RegExp(`^${args[0]}: FAIL \\(coreforge_bad_site_config: `), `${args[0]} must open with its verb: ${out.slice(0, 300)}`)
      assert.doesNotMatch(out, /node:internal\/modules\/run_main/, `${args[0]} must not print a Node internals stack`)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// A config can parse and still export no identity. `mod.default ?? mod` used
// to hide an explicit null behind the module namespace, so build proceeded
// with an empty identity and sync/update failed elsewhere. Every top-level
// verb names the config shape instead.
test('an identity that exports null is refused by name, not a stack', () => {
  const dir = fixture((d) => fs.writeFileSync(path.join(d, 'site.config.js'), 'module.exports = null\n'))
  try {
    for (const args of [['sync'], ['check'], ['build'], ['update', '--check']]) {
      const r = run(dir, 'bin/coreforge.mjs', ...args)
      const out = r.stdout + r.stderr
      assert.notEqual(r.status, 0, `${args[0]} must fail on a null identity`)
      assert.match(out, /site\.config\.js|expected an object|identity object/, `${args[0]} names the config: ${out.slice(0, 300)}`)
      assert.doesNotMatch(out, /node:internal\/modules\/run_main/, `${args[0]} must not print a Node internals stack`)
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// The web bundle imports the SYNCED view, so an identity edited without `sync`
// builds the old site. It used to warn and build it: sixty lines of vite later,
// the last line was PASS and the old name shipped. `check` and `doctor` fail on
// this probe, so `build` refuses too; `--allow-stale` is the explicit way out.
// Every leg stops at a failing prebuild: the probe is the subject here, not the
// engine, and the fixture's copied web tree is not a build environment.
test('build refuses a stale identity, and --allow-stale is the way to build it', () => {
  const stale = (d) => {
    const cfg = path.join(d, 'site.config.js')
    fs.writeFileSync(
      cfg,
      fs.readFileSync(cfg, 'utf8').replace(/tagline: '[^']*'/, "tagline: 'edited without sync'"),
    )
  }
  const dir = fixture((d) => {
    stale(d)
    const cfg = path.join(d, 'site.config.js')
    fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace('prebuild: [],', "prebuild: ['false'],"))
  })
  try {
    const refused = run(dir, 'bin/coreforge.mjs', 'build')
    assert.equal(refused.status, 1, refused.stdout + refused.stderr)
    assert.match(
      refused.stderr,
      /build: FAIL \(the synced identity is stale \(web\/src\/site\.config\.js does not match site\.config\.js/,
    )
    assert.match(refused.stderr, /run `coreforge sync`, or pass --allow-stale to build it anyway/)
    assert.doesNotMatch(refused.stderr, /build: FAIL \(false\)/, 'a refused build runs no leg at all')

    const forced = run(dir, 'bin/coreforge.mjs', 'build', '--allow-stale')
    assert.match(forced.stderr, /build: WARN the synced identity is stale/)
    assert.match(forced.stderr, /continuing because --allow-stale/)
    assert.match(forced.stderr, /build: FAIL \(false\)/, 'the forced build proceeded to its first leg')

    assert.equal(run(dir, 'bin/coreforge.mjs', 'sync').status, 0)
    const fresh = run(dir, 'bin/coreforge.mjs', 'build')
    assert.doesNotMatch(fresh.stderr, /the synced identity is stale/, 'a synced tree is not refused')
    assert.match(fresh.stderr, /build: FAIL \(false\)/, 'the synced build reached its first leg')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('build refuses a stale theme projection, not only a stale identity', () => {
  const dir = fixture((d) => {
    const cfg = path.join(d, 'site.config.js')
    const theme = path.join(d, 'web', 'src', 'themes', 'active.css')
    const oldTheme = fs.readFileSync(theme, 'utf8')
    fs.writeFileSync(
      cfg,
      fs.readFileSync(cfg, 'utf8')
        .replace(/pack: '[^']*'/, "pack: 'coreforge-ledger'")
        .replace('prebuild: [],', "prebuild: ['false'],"),
    )
    // Sync the identity (so only the theme is stale), then put the old theme
    // back. This is the shape of a config edited for its palette only.
    assert.equal(run(d, 'bin/coreforge.mjs', 'sync').status, 0)
    fs.writeFileSync(theme, oldTheme)
  })
  try {
    const refused = run(dir, 'bin/coreforge.mjs', 'build')
    assert.equal(refused.status, 1, refused.stdout + refused.stderr)
    assert.match(refused.stderr, /the synced theme is stale \(web\/src\/themes\/active\.css does not match site\.config\.js/)
    assert.match(refused.stderr, /pass --allow-stale/)
    assert.doesNotMatch(refused.stderr, /build: FAIL \(false\)/, 'a refused build runs no leg at all')

    const forced = run(dir, 'bin/coreforge.mjs', 'build', '--allow-stale')
    assert.match(forced.stderr, /build: WARN the synced theme is stale/)
    assert.match(forced.stderr, /build: FAIL \(false\)/, 'the forced build proceeded to its first leg')

    assert.equal(run(dir, 'bin/coreforge.mjs', 'sync').status, 0)
    const fresh = run(dir, 'bin/coreforge.mjs', 'build')
    assert.doesNotMatch(fresh.stderr, /the synced theme is stale/, 'a synced theme is not refused')
    assert.match(fresh.stderr, /build: FAIL \(false\)/, 'the synced build reached its first leg')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
